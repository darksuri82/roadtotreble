import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Columns2,
  Crosshair,
  Eye,
  Swords,
  UserCog,
  Users,
  Wand2,
} from 'lucide-react';
import { memo, useMemo, useRef, useState } from 'react';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { getClubManager } from '../../data/aiManagers';
import { FORMATIONS, FORMATION_LIST, formatFormationShort } from '../../data/formations';
import {
  evaluateManagerTeamEffect,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import {
  buildAiPlayerTacticsConfig,
  buildOpponentRoleScoutReport,
  evaluateFocalPointStreakRead,
  resolveAiAceMark,
  TURNING_POINT_MIN_DELTA,
  type AiPlayerTacticsPlan,
} from '../../engine/aiPlayerTacticsEngine';
import { findOpponentAceStarter } from '../../engine/bigMatchSpotlightEngine';
import {
  applySlotSynergiesToStarters,
  calculateTeamRatings,
} from '../../engine/chemistryEngine';
import {
  evaluatePlayerRoleMatchups,
  type SetPieceKind,
} from '../../engine/playerRoleTacticsEngine';
import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import { buildAiTeamStyleTweaks } from '../../engine/teamStyleEngine';
import {
  COUNTER_SEVERITY_FULL,
  COUNTER_SEVERITY_START,
  estimateCounterSwitchChance,
  evaluateTacticalExposure,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
} from '../../engine/tacticalAdaptationEngine';
import {
  evaluateTeamTacticalProfile,
  evaluateUnifiedTacticalMatchup,
} from '../../engine/unifiedTacticsEngine';
import type {
  BigMatchSpotlightInfo,
  ChemistryResult,
  FormationId,
  ManagerTraitId,
  StaffCoachId,
  TacticalHistoryEntry,
} from '../../types/game';
import type { Club, TacticId } from '../../types/league';
import type { Player, SubPosition } from '../../types/player';
import {
  isDefensiveFocalMode,
  MAX_INDIVIDUAL_ROLES,
  type FocalPointMode,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type RoleFamiliarityMap,
  type SubstitutionPolicy,
  type TeamStyleAxisId,
  type TeamStyleTweaks,
} from '../../types/tactics';
import { squadCardNames } from '../../utils/playerShortName';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { InjuryCoverLine } from '../common/InjuryCoverLine';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { StaffCoachBadge } from '../common/StaffCoachBadge';
import { TacticsGuideModal } from '../common/TacticsGuideModal';
import { UnifiedTacticsStrip } from '../common/UnifiedTacticsStrip';
import { PlayerTacticsPanel } from '../tactics/PlayerTacticsPanel';
import { resolveManagerCommandProfile } from '../../engine/managerCommandEngine';
import { TeamStyleFingerprint, TeamStylePanel } from '../tactics/TeamStylePanel';
import {
  buildMatchupFacingDetail,
  getGradeBadgeClasses,
  ROLE_CHIP_SHORT_LABELS,
} from '../tactics/playerTacticsUiMeta';
import { OpponentRoleScoutPanel } from './OpponentRoleScoutPanel';
import {
  OpponentPitchView,
  type OpponentPlayerInspectContext,
} from './OpponentPitchView';

interface MatchDayTacticsRoomProps {
  opponent: Club;
  /** The match-day squad: the first eleven start the match (`resolveOpponentMatchdayRoster` in solo). */
  opponentRoster: Player[];
  opponentSubtitle?: string;
  /** v13.1.0 solo only: rivalry and old pupils, under the opponent's name */
  opponentHistory?: React.ReactNode;
  opponentManagerOverride?: {
    name: string;
    ovr: number;
    traitId: ManagerTraitId;
    /** v12.88 a human opponent: no manager OVR badge and no counter-switch odds (the engine only counters for club-run sides) */
    isHuman?: boolean;
  };
  isHome: boolean;
  /** v12.65: neutral ground (1v1 arena) — shows NEUTRAL instead of HOME / AWAY */
  neutralVenue?: boolean;
  headerBadge: string;
  headerAccent?: 'league' | 'cup' | 'ucl';
  /** v14.0 the tournament says it outright; everyone else is read off the badge */
  bigKnockout?: boolean;
  activeTactic: TacticId;
  defaultTactic: TacticId;
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId | null;
  onSelectTactic: (tactic: TacticId) => void;
  onChangeFormation: (formation: FormationId) => void;
  onSwapSquad: (from: SlotRef, to: SlotRef) => void;
  onAutoOptimize?: () => void;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
  onClickOpponentPlayerName?: (
    playerId: string,
    context?: OpponentPlayerInspectContext,
  ) => void;
  locked?: boolean;
  blindOpponentStatus?: 'editing' | 'locked' | null;
  firstLegBanner?: {
    stageLabel: string;
    homeName: string;
    awayName: string;
    homeLeg1Goals: number;
    awayLeg1Goals: number;
    isUserHomeLeg2: boolean;
    /** v12.72.0: 원정 다득점 규정 (스토리 2021-22 이전 UCL) */
    awayGoalsRule?: boolean;
  } | null;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  staffCoachId?: StaffCoachId | null;
  missionHighlightPlayerIds?: Set<string>;
  /** Optional explicit player conditions (used in MP H2H when isolated from solo GameContext) */
  conditionByPlayerId?: import('../../types/condition').PlayerConditionMap;
  /** When true (e.g. multiplayer), isolate inner PitchBoard from single-player GameContext */
  isolateFromGameContext?: boolean;
  /**
   * v14.1 an isolated room against a side the game runs (the tournament) gets that side's role plan; its
   * style and my own familiarity are then read as in solo
   */
  opponentRolePlan?: AiPlayerTacticsPlan;
  /** v15.4 every match here is watched, so the sub policy is left out */
  hidesSubPolicy?: boolean;
  /** Optional v12.13.0 Player-Centric Tactics config & setters (solo league/cup/UCL) */
  playerTactics?: PlayerTacticsConfig | null;
  /** Optional v12.14.0 tactical role familiarity map (0..100%) */
  roleFamiliarity?: RoleFamiliarityMap | null;
  focusedPlayerIds?: readonly string[];
  onSetPlayerIndividualRole?: (playerId: string, roleId: PlayerRoleId | null) => void;
  onSetFocalPoint?: (focalPoint: { playerId: string; mode: FocalPointMode } | null) => void;
  onSetSetPieceTaker?: (kind: SetPieceKind, playerId: string | null) => void;
  onSetSubstitutionPolicy?: (patch: Partial<SubstitutionPolicy>) => void;
  onResetPlayerTactics?: () => void;
  /** v12.15.0 / v12.22.0 Big-match spotlight banner (solo career/dynasty only) */
  spotlight?: BigMatchSpotlightInfo | null;
  /** v12.60.0 team style (세부 전술) control (solo league/cup/UCL only; none = row hidden) */
  teamStyleControl?: {
    tweaks?: TeamStyleTweaks | null;
    onSetAxis: (axis: TeamStyleAxisId, level: number, tactic?: TacticId) => void;
    onReset: () => void;
  } | null;
  /**
   * v12.77 a human opponent's known team style (multiplayer). Isolated views without it show only our
   * own style, never a guessed club accent for a friend.
   */
  opponentTeamStyle?: TeamStyleTweaks | null;
  children?: React.ReactNode; // Sticky Kickoff / Skip action buttons slot
  /** v12.91 a small switch that belongs to the tactic itself (the coach's variation): right end of the 전술 row */
  tacticHeaderAction?: React.ReactNode;
}

type PitchTabMode = 'split' | 'opponent' | 'our_squad';

function StatComparePill({
  code,
  label,
  ourVal,
  oppVal,
}: {
  /** ATT / MID / DEF, shown only where there is room for it */
  code: string;
  label: string;
  ourVal: number;
  oppVal: number;
}) {
  const diff = ourVal - oppVal;
  return (
    <div className="flex items-center justify-between gap-1 rounded-md border border-line px-2 sm:gap-1.5 sm:px-2.5 py-1.5 text-xs tabular-nums">
      <span
        className={`font-display font-bold ${
          diff > 0
            ? 'text-emerald-300'
            : diff < 0
              ? 'text-slate-300'
              : 'text-white'
        }`}
      >
        {ourVal}
      </span>
      <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
        <span className="hidden sm:inline">{code} </span>
        {label}
      </span>
      <span
        className={`font-display font-bold ${
          diff < 0
            ? 'text-rose-300'
            : diff > 0
              ? 'text-slate-400'
              : 'text-white'
        }`}
      >
        {oppVal}
      </span>
    </div>
  );
}

function MatchDayTacticsRoomView({
  opponent,
  opponentRoster,
  opponentSubtitle,
  opponentHistory,
  opponentManagerOverride,
  isHome,
  neutralVenue = false,
  headerBadge,
  headerAccent = 'league',
  bigKnockout,
  activeTactic,
  formation,
  starters,
  bench,
  chemistry,
  managerTraitId,
  onSelectTactic,
  onChangeFormation,
  onSwapSquad,
  onAutoOptimize,
  onInspectPlayer,
  onClickOpponentPlayerName,
  locked = false,
  blindOpponentStatus = null,
  firstLegBanner = null,
  tacticalHistory,
  staffCoachId = null,
  missionHighlightPlayerIds,
  conditionByPlayerId,
  isolateFromGameContext = false,
  opponentRolePlan,
  hidesSubPolicy = false,
  playerTactics = null,
  roleFamiliarity = null,
  focusedPlayerIds,
  onSetPlayerIndividualRole,
  onSetFocalPoint,
  onSetSetPieceTaker,
  onSetSubstitutionPolicy,
  onResetPlayerTactics,
  spotlight = null,
  teamStyleControl = null,
  opponentTeamStyle: opponentTeamStyleProp,
  children,
  tacticHeaderAction,
}: MatchDayTacticsRoomProps) {
  const hidesPlans = isolateFromGameContext && !opponentRolePlan;
  const [teamStyleOpen, setTeamStyleOpen] = useState(false);
  const [pitchTab, setPitchTab] = useState<PitchTabMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'our_squad'
      : 'split',
  );
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [playerTacticsOpen, setPlayerTacticsOpen] = useState(false);
  const [rolePickerPlayerId, setRolePickerPlayerId] = useState<string | null>(
    null,
  );
  // v12.43.0: [내 팀 전술 · 매치업] ↔ [상대 선수별 역할]
  const [matchupTab, setMatchupTab] = useState<'mine' | 'opp'>('mine');
  const pitchSectionRef = useRef<HTMLDivElement | null>(null);

  // v12.77 an isolated (multiplayer) room shows roles too when its owner hands in its own config and setters
  const hasPlayerTacticsControls = Boolean(
    playerTactics &&
      onSetPlayerIndividualRole &&
      onSetFocalPoint &&
      onSetSetPieceTaker &&
      onSetSubstitutionPolicy &&
      onResetPlayerTactics,
  );
  const effectivePlayerTactics =
    isolateFromGameContext && !hasPlayerTacticsControls ? null : playerTactics;

  const pitchTabOrder = useMemo<readonly PitchTabMode[]>(
    () => ['split', 'opponent', 'our_squad'],
    [],
  );

  const pitchSwipeHandlers = useTabSwipeAndKeys({
    tabs: pitchTabOrder,
    activeTab: pitchTab,
    onChangeTab: setPitchTab,
    enabled: !guideOpen && !rolePickerPlayerId,
    containerRef: pitchSectionRef,
  });

  const filledStarters = useMemo(
    () => starters.filter((p): p is Player => p !== null),
    [starters],
  );

  const oppManager = useMemo(
    () => opponentManagerOverride ?? getClubManager(opponent),
    [opponentManagerOverride, opponent],
  );
  const oppIsHuman = Boolean(opponentManagerOverride?.isHuman);
  // v12.60.0 the opposing club's style accent (the same cached offsets the match engine reads)
  const opponentTeamStyle = !teamStyleControl
    ? null
    : hidesPlans
      ? (opponentTeamStyleProp ?? null)
      : buildAiTeamStyleTweaks({
          clubId: opponent.id,
          tactic: opponent.defaultTactic,
          manager: getClubManager(opponent),
          roster: opponentRoster.slice(0, 11),
        });
  const showOpponentStyleFingerprint =
    !blindOpponentStatus && (!hidesPlans || opponentTeamStyleProp !== undefined);
  // v12.91 the ace named on the banner is one of the eleven shown below it
  const oppAce = useMemo(() => findOpponentAceStarter(opponentRoster), [opponentRoster]);

  const ourRatings = useMemo(
    () =>
      calculateTeamRatings(
        formation,
        filledStarters,
        chemistry.total,
        managerTraitId,
        chemistry.slotSynergies,
        activeTactic,
        staffCoachId,
      ),
    [
      formation,
      filledStarters,
      chemistry,
      managerTraitId,
      activeTactic,
      staffCoachId,
    ],
  );

  const tacticalExposure = useMemo(() => {
    if (!tacticalHistory || tacticalHistory.length === 0) return null;
    return evaluateTacticalExposure({
      history: tacticalHistory,
      formation,
      tactic: activeTactic,
      staffCoachId,
      managerTraitId,
    });
  }, [tacticalHistory, formation, activeTactic, staffCoachId, managerTraitId]);

  const liveManagerEffect = useMemo(() => {
    if (!managerTraitId) return null;
    const isBigKnockout =
      bigKnockout ??
      ((headerAccent === 'cup' && /(준결승|결승)/.test(headerBadge)) ||
        (headerAccent === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(headerBadge)));
    const oppAvgOvr = (opponent.att + opponent.mid + opponent.def) / 3;
    const baseUserAvgOvr =
      ((ourRatings.effectiveAtt - (ourRatings.managerAttBonus ?? 0)) +
        (ourRatings.effectiveMid - (ourRatings.managerMidBonus ?? 0)) +
        (ourRatings.effectiveDef - (ourRatings.managerDefBonus ?? 0))) /
      3;
    return evaluateManagerTeamEffect({
      traitId: managerTraitId,
      starters: filledStarters,
      tactic: activeTactic,
      userAvgOvr: baseUserAvgOvr,
      oppAvgOvr,
      isBigKnockout,
    });
  }, [
    managerTraitId,
    headerAccent,
    bigKnockout,
    headerBadge,
    opponent.att,
    opponent.mid,
    opponent.def,
    ourRatings,
    filledStarters,
    activeTactic,
  ]);

  const oppManagerEffect = useMemo(() => {
    const isBigKnockout =
      bigKnockout ??
      ((headerAccent === 'cup' && /(준결승|결승)/.test(headerBadge)) ||
        (headerAccent === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(headerBadge)));
    const oppAvgOvr = (opponent.att + opponent.mid + opponent.def) / 3;
    const baseUserAvgOvr =
      ((ourRatings.effectiveAtt - (ourRatings.managerAttBonus ?? 0)) +
        (ourRatings.effectiveMid - (ourRatings.managerMidBonus ?? 0)) +
        (ourRatings.effectiveDef - (ourRatings.managerDefBonus ?? 0))) /
      3;
    return evaluateManagerTeamEffect({
      traitId: oppManager.traitId,
      starters: opponentRoster.slice(0, 11),
      tactic: opponent.defaultTactic,
      userAvgOvr: oppAvgOvr,
      oppAvgOvr: baseUserAvgOvr,
      isBigKnockout,
    });
  }, [
    oppManager.traitId,
    opponentRoster,
    opponent.defaultTactic,
    opponent.att,
    opponent.mid,
    opponent.def,
    ourRatings,
    headerAccent,
    bigKnockout,
    headerBadge,
  ]);

  const displayAtt = Math.round(
    (ourRatings.effectiveAtt + (liveManagerEffect?.situationalAttDelta ?? 0)) * 10,
  ) / 10;
  const displayMid = Math.round(
    (ourRatings.effectiveMid + (liveManagerEffect?.situationalMidDelta ?? 0)) * 10,
  ) / 10;
  const displayDef = Math.round(
    (ourRatings.effectiveDef + (liveManagerEffect?.situationalDefDelta ?? 0)) * 10,
  ) / 10;
  const managerPreferredTactic = managerTraitId
    ? MANAGER_TRAITS[managerTraitId]?.synergyTactic
    : undefined;

  const synergyStarters = useMemo(() => {
    if (filledStarters.length === 0) return starters;
    const lifted = applySlotSynergiesToStarters(
      filledStarters,
      chemistry.slotSynergies,
      staffCoachId,
    );
    let idx = 0;
    return starters.map((p) => (p ? (lifted[idx++] ?? p) : null));
  }, [starters, filledStarters, chemistry.slotSynergies, staffCoachId]);

  const effectiveRoleFamiliarity = hidesPlans ? null : roleFamiliarity;

  // v12.41.0: the opposing manager's own role plan (the same deterministic plan the match fields)
  const oppRolePlan = useMemo(() => {
    if (blindOpponentStatus || hidesPlans) return null;
    if (opponentRolePlan) return opponentRolePlan;
    const xi = opponentRoster.slice(0, 11);
    if (xi.length < 11) return null;
    return buildAiPlayerTacticsConfig({
      starters: xi,
      formation: opponent.formation,
      tactic: opponent.defaultTactic,
      managerOvr: oppManager.ovr,
      managerTraitId: oppManager.traitId ?? null,
    });
  }, [
    blindOpponentStatus,
    hidesPlans,
    opponentRolePlan,
    opponentRoster,
    opponent.formation,
    opponent.defaultTactic,
    oppManager,
  ]);

  // v12.43.0: per-player scout of the opposing plan (hidden in blind / isolated views)
  const oppRoleScout = useMemo(() => {
    if (!oppRolePlan || blindOpponentStatus || hidesPlans) return null;
    return buildOpponentRoleScoutReport({
      plan: oppRolePlan,
      oppStarters: opponentRoster.slice(0, 11),
      oppFormation: opponent.formation,
      oppTactic: opponent.defaultTactic,
      oppManagerTraitId: oppManager.traitId ?? null,
      myStarters: starters,
      myFormation: formation,
      myPlayerTactics: effectivePlayerTactics,
      myManagerTraitId: managerTraitId ?? null,
    });
  }, [
    oppRolePlan,
    blindOpponentStatus,
    hidesPlans,
    opponentRoster,
    opponent.formation,
    opponent.defaultTactic,
    oppManager,
    starters,
    formation,
    effectivePlayerTactics,
    managerTraitId,
  ]);
  const showOppScoutTab = matchupTab === 'opp' && oppRoleScout !== null;

  const focalStreakRead = useMemo(() => {
    if (!oppRolePlan || !effectivePlayerTactics?.focalPoint) return null;
    return evaluateFocalPointStreakRead({
      history: tacticalHistory,
      focalPlayerId: effectivePlayerTactics.focalPoint.playerId,
      opponentManagerOvr: oppManager.ovr,
    });
  }, [oppRolePlan, effectivePlayerTactics, tacticalHistory, oppManager]);

  const oppAceMark = useMemo(() => {
    if (!oppRolePlan || !effectivePlayerTactics) return null;
    return resolveAiAceMark({
      managerOvr: oppManager.ovr,
      userPlayerTactics: effectivePlayerTactics,
      userStarters: filledStarters,
    });
  }, [oppRolePlan, effectivePlayerTactics, filledStarters, oppManager]);

  const oppPlanInput = useMemo(
    () =>
      oppRolePlan
        ? {
            playerTactics: oppRolePlan.config,
            roleFamiliarity: oppRolePlan.roleFamiliarity,
            roleImpactScale: oppRolePlan.roleImpactScale,
          }
        : {},
    [oppRolePlan],
  );
  const focalReadCutPct = focalStreakRead?.cutPct ?? 0;

  const commandTactical = resolveManagerCommandProfile({ traitId: managerTraitId, staffCoachId }).tactical;
  const unifiedMatchup = useMemo(
    () =>
      evaluateUnifiedTacticalMatchup(
        {
          starters: synergyStarters,
          formation,
          tactic: activeTactic,
          managerTraitId,
          managerOvr: 86,
          playerTactics: effectivePlayerTactics,
          roleFamiliarity: effectiveRoleFamiliarity,
          focalReadCutPct,
          commandTactical,
        },
        {
          starters: opponentRoster.slice(0, 11),
          formation: opponent.formation,
          tactic: opponent.defaultTactic,
          managerTraitId: oppManager.traitId,
          managerOvr: oppManager.ovr,
          ...oppPlanInput,
        },
      ),
    [
      synergyStarters,
      formation,
      activeTactic,
      managerTraitId,
      effectivePlayerTactics,
      effectiveRoleFamiliarity,
      focalReadCutPct,
      commandTactical,
      opponentRoster,
      opponent.formation,
      opponent.defaultTactic,
      oppManager,
      oppPlanInput,
    ],
  );

  const directRoleMatchup = useMemo(() => {
    if (blindOpponentStatus || !effectivePlayerTactics) return null;
    return evaluatePlayerRoleMatchups(
      {
        starters: synergyStarters,
        formation,
        tactic: activeTactic,
        managerTraitId,
        managerOvr: 86,
        playerTactics: effectivePlayerTactics,
        roleFamiliarity: effectiveRoleFamiliarity,
        focalReadCutPct,
        commandTactical,
      },
      {
        starters: opponentRoster.slice(0, 11),
        formation: opponent.formation,
        tactic: opponent.defaultTactic,
        managerTraitId: oppManager.traitId,
        managerOvr: oppManager.ovr,
        ...oppPlanInput,
      },
    );
  }, [
    blindOpponentStatus,
    effectivePlayerTactics,
    effectiveRoleFamiliarity,
    focalReadCutPct,
    oppPlanInput,
    synergyStarters,
    formation,
    activeTactic,
    managerTraitId,
    commandTactical,
    opponentRoster,
    opponent.formation,
    opponent.defaultTactic,
    oppManager,
  ]);

  const tacticFits = useMemo(() => {
    const map: Record<TacticId, number> = {
      possession: 75,
      gegenpressing: 75,
      counter: 75,
      wingplay: 75,
      balanced: 75,
    };
    for (const t of TACTIC_LIST) {
      map[t.id] = evaluateTeamTacticalProfile({
        starters: synergyStarters,
        formation,
        tactic: t.id,
        managerTraitId,
        managerOvr: 86,
        playerTactics: effectivePlayerTactics,
      }).tacticalFit;
    }
    return map;
  }, [synergyStarters, formation, managerTraitId, effectivePlayerTactics]);

  const tacticCompareRows = useMemo(() => {
    if (blindOpponentStatus) return [];
    const oppStarters = opponentRoster.slice(0, 11);
    return TACTIC_LIST.map((t) => {
      const m = evaluateUnifiedTacticalMatchup(
        {
          starters: synergyStarters,
          formation,
          tactic: t.id,
          managerTraitId,
          managerOvr: 86,
          playerTactics: effectivePlayerTactics,
        },
        {
          starters: oppStarters,
          formation: opponent.formation,
          tactic: opponent.defaultTactic,
          managerTraitId: oppManager.traitId,
          managerOvr: oppManager.ovr,
          ...oppPlanInput,
        },
      );
      const upCount = m.zones.filter((z) => z.status === 'up').length;
      const downCount = m.zones.filter((z) => z.status === 'down').length;
      return {
        id: t.id,
        name: t.shortName,
        fit: m.myProfile.tacticalFit,
        upCount,
        downCount,
        net: m.netOvrEquivalent,
        isPreferred: managerPreferredTactic === t.id,
      };
    }).sort((a, b) => b.net - a.net || b.fit - a.fit);
  }, [
    blindOpponentStatus,
    opponentRoster,
    synergyStarters,
    formation,
    managerTraitId,
    effectivePlayerTactics,
    opponent.formation,
    opponent.defaultTactic,
    oppManager,
    oppPlanInput,
    managerPreferredTactic,
  ]);

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (locked) return;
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
    onSwapSquad(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  const borderCls =
    headerAccent === 'cup'
      ? 'border-amber-500/45 bg-panel'
      : headerAccent === 'ucl'
        ? 'border-sky-500/30 bg-ucl'
        : 'border-line bg-panel';

  return (
    <div className={`rounded-lg border p-2.5 sm:p-4 space-y-2.5 sm:space-y-3 ${borderCls}`}>
      {/* 1) Top Match Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`text-xs font-extrabold truncate ${
              headerAccent === 'cup' ? 'text-amber-300' : headerAccent === 'ucl' ? 'text-sky-300' : 'text-emerald-300'
            }`}
          >
            {headerBadge}
          </span>
          <span className={`hud-chip whitespace-nowrap ${neutralVenue ? 'border-line-strong bg-raised text-slate-300' : isHome ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' : 'border-sky-400/30 bg-sky-500/15 text-sky-300'}`}>
            {neutralVenue ? '중립' : isHome ? '홈' : '원정'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span
            id="tactics-room-line-ovr"
            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line bg-canvas px-2 py-1 text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap"
          >
            A <strong className="text-white">{displayAtt}</strong> / M{' '}
            <strong className="text-white">{displayMid}</strong> / D{' '}
            <strong className="text-white">{displayDef}</strong>
          </span>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md border-sky-400/35 px-2.5 py-1 text-[11px] text-sky-200 hover:bg-sky-500/10 shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            전술 도감
          </button>
        </div>
      </div>

      <InjuryCoverLine
        formation={formation}
        starters={starters}
        bench={bench}
        managerTraitId={managerTraitId}
        conditionMap={conditionByPlayerId}
      />

      {/* v12.15.0 / v12.22.0: Compact Big-Match Spotlight Banner + MVP Duel Card (Solo only, zero intrusive popups) */}
      {!isolateFromGameContext && spotlight && (() => {
        const toneCls =
          spotlight.tag === 'revenge'
            ? 'border-rose-400/45 bg-rose-950/20'
            : spotlight.tag === 'six_pointer'
              ? 'border-amber-400/45 bg-amber-950/20'
              : spotlight.tag === 'mvp_duel'
                ? 'border-violet-400/45 bg-violet-950/25'
                : spotlight.tag === 'unbeaten_clash'
                  ? 'border-emerald-400/45 bg-emerald-950/20'
                  : 'border-sky-400/45 bg-sky-950/25';
        const badgeCls =
          spotlight.tag === 'revenge'
            ? 'border-rose-400/50 bg-rose-500/18 text-rose-200'
            : spotlight.tag === 'six_pointer'
              ? 'border-amber-400/50 bg-amber-500/18 text-amber-200'
              : spotlight.tag === 'mvp_duel'
                ? 'border-violet-400/50 bg-violet-500/18 text-violet-100'
                : spotlight.tag === 'unbeaten_clash'
                  ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-200'
                  : 'border-sky-400/50 bg-sky-500/18 text-sky-200';
        return (
          <div className={`rounded-lg border px-3 py-2.5 space-y-2 ${toneCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-black whitespace-nowrap shrink-0 ${badgeCls}`}
                >
                  <span>{spotlight.icon}</span>
                  <span>{spotlight.badgeLabel}</span>
                </span>
                {spotlight.mandatoryLive2D && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-black text-amber-200 whitespace-nowrap shrink-0">
                    2D 직접 지휘
                  </span>
                )}
                <span className="text-xs font-extrabold text-white break-keep">
                  {spotlight.headline}
                </span>
              </div>
              {oppAce && (
                <span className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-bold text-slate-300 tabular-nums whitespace-nowrap shrink-0">
                  상대 에이스 <strong className="text-amber-300">{oppAce.playerName}</strong> ({oppAce.position} · {oppAce.ovr})
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 leading-snug break-keep">
              {spotlight.subtext}
            </p>

            {spotlight.tag === 'mvp_duel' && spotlight.mvpDuel && (
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-md bg-canvas px-2.5 py-2 text-[11px] tabular-nums">
                <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                  <span className="rounded border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-black text-emerald-200 whitespace-nowrap shrink-0">
                    MVP {spotlight.mvpDuel.userPlayer.mvpRank}위
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-extrabold text-white">
                      {spotlight.mvpDuel.userPlayer.playerName}{' '}
                      <span className="text-[11px] font-bold text-slate-400">
                        ({spotlight.mvpDuel.userPlayer.position})
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                      {spotlight.mvpDuel.userPlayer.goals}골 {spotlight.mvpDuel.userPlayer.assists}도움 · ★{spotlight.mvpDuel.userPlayer.avgRating.toFixed(2)}
                    </div>
                  </div>
                </div>
                <span className="hidden sm:inline-block font-display text-[11px] font-black text-violet-300 px-1">
                  VS
                </span>
                <div className="flex items-center justify-between sm:justify-end gap-2 min-w-0 border-t border-line/60 pt-1.5 sm:border-t-0 sm:pt-0">
                  <div className="min-w-0 sm:text-right">
                    <div className="truncate font-extrabold text-white">
                      {spotlight.mvpDuel.opponentPlayer.playerName}{' '}
                      <span className="text-[11px] font-bold text-slate-400">
                        ({spotlight.mvpDuel.opponentPlayer.position})
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                      {spotlight.mvpDuel.opponentPlayer.goals}골 {spotlight.mvpDuel.opponentPlayer.assists}도움 · ★{spotlight.mvpDuel.opponentPlayer.avgRating.toFixed(2)}
                    </div>
                  </div>
                  <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-black text-amber-200 whitespace-nowrap shrink-0">
                    MVP {spotlight.mvpDuel.opponentPlayer.mvpRank}위
                  </span>
                </div>
              </div>
            )}

            <div className="pt-1 border-t border-line/70 text-[11px] font-semibold text-amber-200/90 break-keep">
              건너뛸 수 없는 경기 · 템포와 전담 마크를 직접 지시합니다
            </div>
          </div>
        );
      })()}

      {/* Prominent UCL 2nd-Leg 1st-Leg Score & Required Goals Banner */}
      {firstLegBanner && (() => {
        const userLeg1 = firstLegBanner.isUserHomeLeg2
          ? firstLegBanner.homeLeg1Goals
          : firstLegBanner.awayLeg1Goals;
        const oppLeg1 = firstLegBanner.isUserHomeLeg2
          ? firstLegBanner.awayLeg1Goals
          : firstLegBanner.homeLeg1Goals;
        const diff = userLeg1 - oppLeg1;
        const statusCls =
          diff > 0
            ? 'border-emerald-500/45 bg-emerald-950/30'
            : diff < 0
              ? 'border-rose-500/45 bg-rose-950/30'
              : 'border-amber-400/45 bg-amber-950/25';
        // v12.72.0: 2차전 홈팀의 1차전 골은 전부 원정골이다.
        const userAwayGoals = firstLegBanner.isUserHomeLeg2 ? userLeg1 : 0;
        const oppAwayGoals = firstLegBanner.isUserHomeLeg2 ? 0 : oppLeg1;
        // The gap itself is on the chip; the line says what today's result has to be.
        // Same rule as resolveTwoLegLeader: level on aggregate = away goals (old UCL seasons), else extra time.
        const gap = Math.abs(diff);
        const levelText = firstLegBanner.awayGoalsRule ? '원정골을 따집니다' : '연장으로 갑니다';
        const neededText =
          diff === 0
            ? firstLegBanner.awayGoalsRule
              ? `이기면 진출, 비기면 원정골로 가립니다 (지금 내 팀 ${userAwayGoals} · 상대 ${oppAwayGoals})`
              : '이겨야 진출합니다. 비기면 연장으로 갑니다'
            : diff === 1
              ? `비기기만 해도 진출합니다. 1골 차로 지면 ${levelText}`
              : diff > 1
                ? `${gap - 1}골 차로 져도 진출합니다. ${gap}골 차로 지면 ${levelText}`
                : `${gap + 1}골 차로 이겨야 진출합니다. ${gap}골 차로 이기면 ${levelText}`;

        return (
          <div
            className={`rounded-lg border px-3 py-2.5 ${statusCls}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-200 whitespace-nowrap">
                  1차전 결과
                </span>
                <div className="flex min-w-0 flex-wrap items-center gap-2 font-display text-base sm:text-lg font-black tabular-nums">
                  <span className={firstLegBanner.isUserHomeLeg2 ? 'text-emerald-300' : 'text-slate-400'}>
                    {firstLegBanner.homeName}
                  </span>
                  <span className="rounded-md border border-amber-400/50 bg-panel px-2.5 py-0.5 text-amber-300 text-lg sm:text-xl whitespace-nowrap">
                    {firstLegBanner.homeLeg1Goals} - {firstLegBanner.awayLeg1Goals}
                  </span>
                  <span className={!firstLegBanner.isUserHomeLeg2 ? 'text-emerald-300' : 'text-slate-400'}>
                    {firstLegBanner.awayName}
                  </span>
                </div>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap border ${
                  diff > 0
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                    : diff < 0
                      ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                {diff > 0 ? `${gap}골 앞섬` : diff < 0 ? `${gap}골 뒤짐` : '동점'}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-slate-300 break-keep">
              {neededText}
            </p>
          </div>
        );
      })()}

      {/* 2) Streamlined Head-to-Head Comparison Bar (Our Team vs Opponent) */}
      <div className="rounded-lg bg-canvas p-2.5 sm:p-3 space-y-2.5">
        {/* phone: two rows of one shape (side | formation · tactic | manager), left-aligned; wider: side by side */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-3 sm:gap-y-2">
          {/* Our Team Summary */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="hud-chip border-emerald-500/30 bg-emerald-500/15 text-emerald-300 whitespace-nowrap">
              내 팀
            </span>
            <span className="font-display text-xs font-bold text-white whitespace-nowrap">
              {formatFormationShort(formation)}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-xs font-bold text-emerald-300 whitespace-nowrap">
              {TACTICS[activeTactic].shortName}
            </span>
          </div>

          <span className="hidden font-display text-xs font-black text-slate-500 sm:inline">
            VS
          </span>

          {/* Opponent Summary */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 sm:block sm:text-right">
              <div className="flex min-w-0 items-center gap-1.5 sm:justify-end">
                <span className="truncate text-sm font-extrabold text-white">
                  {opponent.name}
                </span>
                {opponentSubtitle && (
                  <span className="hidden sm:inline text-[11px] text-slate-400 whitespace-nowrap">
                    ({opponentSubtitle})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:justify-end">
                {blindOpponentStatus ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                      blindOpponentStatus === 'locked'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        blindOpponentStatus === 'locked'
                          ? 'bg-emerald-400'
                          : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                    {blindOpponentStatus === 'locked'
                      ? '전술 확정 · 공개 대기'
                      : '전술 고르는 중'}
                  </span>
                ) : (
                  <>
                    <span className="font-display font-bold text-sky-300 whitespace-nowrap">
                      {formatFormationShort(opponent.formation)}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-bold text-amber-300 whitespace-nowrap">
                      {TACTICS[opponent.defaultTactic].shortName}
                    </span>
                  </>
                )}
                <span className="text-slate-600">·</span>
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 whitespace-nowrap"
                  title={
                    oppIsHuman
                      ? `${oppManager.name} (${MANAGER_TRAITS[oppManager.traitId]?.name ?? ''})`
                      : `${oppManager.name} (감독 OVR ${oppManager.ovr} · ${MANAGER_TRAITS[oppManager.traitId]?.name ?? ''})`
                  }
                >
                  {oppManager.name}
                  {!oppIsHuman && (
                  <span
                    className={`rounded border px-1 py-px text-[11px] font-black tabular-nums ${
                      oppManager.ovr >= 90
                        ? 'border-amber-400/30 bg-amber-400/15 text-amber-300'
                        : oppManager.ovr >= 84
                          ? 'border-sky-400/30 bg-sky-400/15 text-sky-300'
                          : 'border-line bg-slate-400/7 text-slate-400'
                    }`}
                  >
                    감독 OVR {oppManager.ovr}
                  </span>
                  )}
                </span>
              </div>
            </div>
            <JerseySvg
              primaryColor={opponent.primaryColor}
              secondaryColor={opponent.secondaryColor}
              pattern={opponent.pattern}
              label={opponent.shortName}
              size={38}
              className="max-sm:order-first max-sm:h-7 max-sm:w-7"
            />
          </div>
        </div>

        {opponentHistory}

        {/* Dual Stat Comparison Bar (OUR vs OPP) */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <StatComparePill
            code="ATT"
            label="공격"
            ourVal={Math.round(displayAtt)}
            oppVal={opponent.att}
          />
          <StatComparePill
            code="MID"
            label="중원"
            ourVal={Math.round(displayMid)}
            oppVal={opponent.mid}
          />
          <StatComparePill
            code="DEF"
            label="수비"
            ourVal={Math.round(displayDef)}
            oppVal={opponent.def}
          />
        </div>

        {/* Concise Dual Manager Ability Strip (My Manager vs Opponent Manager) */}
        {(liveManagerEffect || oppManagerEffect) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
            <div
              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-md border border-line px-2.5 py-1.5 min-w-0"
              title={
                managerTraitId
                  ? `${MANAGER_TRAITS[managerTraitId]?.name}: ${MANAGER_TRAITS[managerTraitId]?.effectSummary}`
                  : undefined
              }
            >
              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                <span className="text-[11px] font-bold text-emerald-400/90 whitespace-nowrap">
                  내 감독
                </span>
                <span className={`font-bold truncate ${managerTraitId ? 'text-slate-100' : 'text-slate-500'}`}>
                  {managerTraitId ? MANAGER_TRAITS[managerTraitId]?.name : '특성 없음'}
                </span>
                {liveManagerEffect && liveManagerEffect.targetCount > 0 && (
                  <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
                    ★{Math.min(liveManagerEffect.matchedCount, liveManagerEffect.targetCount)}/{liveManagerEffect.targetCount}
                  </span>
                )}
              </div>
              {liveManagerEffect?.compactSummary && (
                <span className="break-keep font-semibold text-emerald-300/90 tabular-nums">
                  {liveManagerEffect.compactSummary}
                </span>
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-md border border-line px-2.5 py-1.5 min-w-0"
              title={`${oppManager.name} (${oppIsHuman ? '' : `OVR ${oppManager.ovr} · `}${MANAGER_TRAITS[oppManager.traitId]?.name ?? ''}): ${MANAGER_TRAITS[oppManager.traitId]?.effectSummary ?? ''}`}
            >
              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                  상대 감독
                </span>
                <span className="font-bold text-slate-100 truncate">
                  {MANAGER_TRAITS[oppManager.traitId]?.name ?? '-'}
                </span>
                {!blindOpponentStatus && oppManagerEffect.targetCount > 0 && (
                  <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
                    ★{Math.min(oppManagerEffect.matchedCount, oppManagerEffect.targetCount)}/{oppManagerEffect.targetCount}
                  </span>
                )}
              </div>
              <span className="break-keep font-semibold text-amber-200/90 tabular-nums">
                {blindOpponentStatus
                  ? '전술 비공개'
                  : oppManagerEffect.compactSummary}
              </span>
            </div>
          </div>
        )}

        {/* Minimal 1-Line Unified Tactical Zone Summary Strip + Interactive ? Help */}
        {blindOpponentStatus ? (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-line px-2.5 py-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-sky-200 tabular-nums whitespace-nowrap">
              내 전술 완성도{' '}
              <strong className="text-emerald-300">{tacticFits[activeTactic]}%</strong>
            </span>
            <span className="text-[11px] font-semibold text-slate-400">
              양쪽이 확정하면 상성 공개
            </span>
          </div>
        ) : (
          <UnifiedTacticsStrip matchup={unifiedMatchup} />
        )}

        {/* Compact Opposing-Manager Pre-Match Tactical Exposure & Hired Staff Coach Strip */}
        {(tacticalExposure || staffCoachId) && !blindOpponentStatus && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-line px-2.5 py-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {tacticalExposure && (() => {
                  const score = tacticalExposure.exposureScore;
                  const isDanger = score >= EXPOSURE_DANGER_THRESHOLD;
                  const isWarn = score >= EXPOSURE_WARNING_THRESHOLD;
                  const tone = isDanger
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                    : isWarn
                      ? 'border-amber-400/40 bg-amber-500/12 text-amber-200'
                      : 'border-line bg-slate-400/7 text-slate-300';
                  const statusLabel = isDanger
                    ? '파훼 경계'
                    : isWarn
                      ? '주의'
                      : '낮음';
                  const aiLevelLabel =
                    oppManager.ovr >= 88
                      ? '수 읽기 매우 빠름'
                      : oppManager.ovr >= 85
                        ? '수 읽기 빠름'
                        : oppManager.ovr >= 80
                          ? '수 읽기 보통'
                          : '수 읽기 느림';
                  return (
                    <>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-bold tabular-nums whitespace-nowrap ${tone}`}
                      >
                        <Eye className="w-3 h-3" />
                        전술 노출도 {score}/100 · {statusLabel}
                      </span>
                      {!oppIsHuman && (
                        <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                          {oppManager.name} (감독 OVR {oppManager.ovr}) {aiLevelLabel}
                        </span>
                      )}
                      <InfoHelpButton
                        title="전술 노출도"
                        align="left"
                        size="xs"
                        guideTab="tactics"
                        guideSection="guide-tactics-exposure"
                        items={[
                          '같은 포메이션과 전술을 되풀이할수록 상대가 읽습니다. 8경기 연속이면 거의 다 읽힙니다.',
                          `${COUNTER_SEVERITY_START}부터 상대가 맞춰 나오고 ${COUNTER_SEVERITY_FULL}쯤이면 가장 셉니다. ${EXPOSURE_WARNING_THRESHOLD}부터 주의, ${EXPOSURE_DANGER_THRESHOLD}부터 파훼 경계입니다.`,
                          '상대 감독 OVR이 높을수록 더 잘 읽고, 예고와 다른 전술도 꺼냅니다.',
                          '한 경기만 바꿔도 크게 내려갑니다. 원래대로 돌아가면 다시 오릅니다.',
                        ]}
                      />
                    </>
                  );
                })()}
              </div>
              {staffCoachId && (
                <StaffCoachBadge
                  coachId={staffCoachId}
                  activeTactic={activeTactic}
                  compact
                />
              )}
            </div>

            {tacticalExposure &&
              !oppIsHuman &&
              tacticalExposure.exposureScore >= EXPOSURE_WARNING_THRESHOLD && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-[11px] ${
                    tacticalExposure.exposureScore >= EXPOSURE_DANGER_THRESHOLD
                      ? 'border-rose-500/45 bg-rose-950/35 text-rose-200'
                      : 'border-amber-500/35 bg-amber-950/25 text-amber-200'
                  }`}
                >
                  <span className="font-bold break-keep">
                    {oppManager.name}, 예고한 {TACTICS[opponent.defaultTactic].shortName} 대신 다른 전술을 꺼낼 확률 약{' '}
                    {Math.round(
                      estimateCounterSwitchChance({
                        exposureScore: tacticalExposure.exposureScore,
                        aiManagerOvr: oppManager.ovr,
                        consecutiveExactStreak: tacticalExposure.consecutiveExactStreak,
                      }) * 100,
                    )}
                    %
                  </span>
                  <span className="text-[11px] font-semibold opacity-85 whitespace-nowrap">
                    바꾸면 내려갑니다
                  </span>
                </div>
              )}
          </div>
        )}
      </div>

      {/* 3) Always-Visible Compact Tactic & Formation Bar */}
      <div className="rounded-lg bg-canvas p-2.5 sm:p-3 space-y-2.5">
        {/* Tactic 5-Button Selector (Shows Lineup Tactical Fit %, no forced RPS numbers) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
              <span className="hud-title">전술</span>
              {!blindOpponentStatus && tacticCompareRows.length > 0 && (
                <InfoHelpButton
                  title="이 상대에게 맞는 전술"
                  label="비교"
                  align="left"
                  size="xs"
                  guideTab="tactics"
                  guideSection="guide-tactics-5zone"
                  popoverWidthClass="w-[min(22rem,calc(100vw-1.5rem))]"
                >
                  <div className="space-y-1 text-[11px] tabular-nums">
                    {tacticCompareRows.map((row, idx) => {
                      const isCur = row.id === activeTactic;
                      return (
                        <div
                          key={row.id}
                          className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1 ${
                            isCur
                              ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                              : idx === 0
                                ? 'border-line-strong'
                                : 'border-line'
                          }`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-bold text-white whitespace-nowrap">
                              {row.isPreferred && (
                                <span className="text-amber-300 mr-0.5">★</span>
                              )}
                              {row.name}
                            </span>
                            {idx === 0 && (
                              <span className="hud-chip border-emerald-500/30 bg-emerald-500/15 text-emerald-300 whitespace-nowrap text-[11px]">
                                추천
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-400">
                              완성 <strong className="text-slate-200">{row.fit}%</strong>
                            </span>
                            <span className="whitespace-nowrap">
                              <strong className="text-emerald-300">▲{row.upCount}</strong>
                              <span className="text-slate-600 mx-0.5">/</span>
                              <strong className="text-rose-300">▼{row.downCount}</strong>
                            </span>
                            {!locked && !isCur ? (
                              <button
                                type="button"
                                onClick={() => onSelectTactic(row.id)}
                                className="btn-ghost whitespace-nowrap min-h-8 rounded px-2 py-1 text-[11px] text-emerald-300 hover:border-emerald-400/60"
                              >
                                적용
                              </button>
                            ) : (
                              <span className={`text-[11px] font-bold whitespace-nowrap ${isCur ? 'text-emerald-300' : 'text-slate-500'}`}>
                                {isCur ? '선택됨' : '-'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </InfoHelpButton>
              )}
              {locked && (
                <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300 whitespace-nowrap text-[11px]">
                  확정됨
                </span>
              )}
            </span>
            <span className="flex min-w-0 items-center gap-2">
              {/* the chosen button right below says the same, so on phones the switch takes this place */}
              <span
                className={`min-w-0 truncate text-[11px] font-bold text-slate-400 tabular-nums ${tacticHeaderAction ? 'max-sm:hidden' : ''}`}
              >
                {TACTICS[activeTactic].shortName} · {tacticFits[activeTactic]}%
              </span>
              {tacticHeaderAction}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {TACTIC_LIST.map((t) => {
              const active = activeTactic === t.id;
              const fitPct = tacticFits[t.id];
              const isMgrPreferred = managerPreferredTactic === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (!locked) onSelectTactic(t.id);
                  }}
                  title={`${t.shortName} (라인업 완성도 ${fitPct}%${isMgrPreferred ? ' · 감독 추천 전술' : ''})`}
                  className={`relative min-w-0 min-h-9 rounded-md py-1.5 px-1 text-center transition-colors duration-150 ${
                    locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                  } ${
                    active
                      ? 'bg-emerald-500/10 text-white border border-emerald-400/60 font-extrabold'
                      : isMgrPreferred
                        ? 'bg-panel text-slate-200 border border-line-strong hover:bg-hover font-bold'
                        : 'bg-panel text-slate-300 border border-line hover:border-line-strong hover:text-white font-bold'
                  }`}
                >
                  {isMgrPreferred && (
                    <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 text-[10px] leading-none text-amber-300">★</span>
                  )}
                  <div className="truncate text-[11px] leading-tight">
                    {t.shortName}
                  </div>
                  <div
                    className={`mt-0.5 truncate text-[11px] font-bold tabular-nums ${
                      active
                        ? 'text-emerald-300'
                        : fitPct >= 84
                          ? 'text-emerald-400'
                          : fitPct >= 74
                            ? 'text-slate-400'
                            : 'text-rose-400'
                    }`}
                  >
                    {fitPct}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* v12.60.0 team style: our colour vs theirs, editable inline */}
        {teamStyleControl && (
          <div className="pt-2 border-t border-line space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="hud-title hud-title--sky">팀 스타일</span>
              <button
                id="matchday-team-style-toggle"
                type="button"
                onClick={() => setTeamStyleOpen((v) => !v)}
                aria-expanded={teamStyleOpen}
                className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md px-3 py-1 text-[11px]"
              >
                {teamStyleOpen ? '닫기' : '조정'}
              </button>
            </div>
            <div className={`grid gap-2 ${showOpponentStyleFingerprint ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <TeamStyleFingerprint
                caption="내 팀"
                tactic={activeTactic}
                tweaks={teamStyleControl.tweaks}
              />
              {showOpponentStyleFingerprint && (
                <TeamStyleFingerprint
                  caption={opponent.shortName}
                  tactic={opponent.defaultTactic}
                  tweaks={opponentTeamStyle}
                />
              )}
            </div>
            {teamStyleOpen && (
              <TeamStylePanel
                tactic={activeTactic}
                tweaks={teamStyleControl.tweaks}
                starters={starters}
                locked={locked}
                onSetAxis={(axis, level) => teamStyleControl.onSetAxis(axis, level, activeTactic)}
                onReset={teamStyleControl.onReset}
              />
            )}
          </div>
        )}

        {/* Formation 9-Button Selector + Quick Optimize */}
        <div className="pt-2 border-t border-line space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="hud-title hud-title--sky">
              포메이션
            </span>
            {onAutoOptimize && (
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  if (locked) return;
                  setSelectedSlot(null);
                  onAutoOptimize();
                }}
                className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md px-3 py-1 text-[11px] hover:border-emerald-400/50 hover:text-emerald-200"
              >
                <Wand2 className="w-3 h-3 text-emerald-400" />
                빠른 선발
              </button>
            )}
          </div>
          <div className="grid grid-cols-[repeat(5,auto)] gap-1">
            {FORMATION_LIST.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={locked}
                title={`${f.name} · ${f.shortTag}`}
                onClick={() => {
                  if (locked) return;
                  setSelectedSlot(null);
                  onChangeFormation(f.id);
                }}
                className={`min-h-9 rounded-md py-1.5 px-0.5 text-[11px] font-bold tabular-nums tracking-tight transition-colors duration-150 whitespace-nowrap ${
                  locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                } ${
                  formation === f.id
                    ? 'bg-sky-500/12 text-sky-100 border border-sky-400/55 font-extrabold'
                    : 'bg-panel text-slate-300 border border-line hover:border-line-strong hover:text-white'
                }`}
              >
                {formatFormationShort(f.id)}
              </button>
            ))}
          </div>
        </div>

        {/* Always-Visible Primary Match Action Controls (Kickoff / Skip) */}
        {children && (
          <div className="pt-2.5 border-t border-line">
            {children}
          </div>
        )}
      </div>

      {/* 3.5) Player-Centric Tactics & Live Direct Opponent Matchup Briefing */}
      {hasPlayerTacticsControls && effectivePlayerTactics && (
        <div className="rounded-lg bg-canvas p-2.5 sm:p-3 space-y-2.5 break-keep">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <UserCog className="w-3.5 h-3.5 shrink-0 text-sky-300" />
              <span className="text-xs font-extrabold text-white whitespace-nowrap">
                선수 전술 · 대면 매치업
              </span>
              {/* the two tabs below carry these when the opposing plan is known */}
              {!oppRoleScout && (
                <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200 tabular-nums whitespace-nowrap">
                  역할 {effectivePlayerTactics.individualRoles.length}/{MAX_INDIVIDUAL_ROLES}
                </span>
              )}
              {!oppRoleScout && effectivePlayerTactics.focalPoint && (
                <span
                  className={`hud-chip whitespace-nowrap ${
                    isDefensiveFocalMode(effectivePlayerTactics.focalPoint.mode)
                      ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                      : 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                  }`}
                >
                  {isDefensiveFocalMode(effectivePlayerTactics.focalPoint.mode) ? '수비 중심축' : '중심축'}
                </span>
              )}
              {directRoleMatchup && directRoleMatchup.playerMatchups.length > 0 && (() => {
                const adv = directRoleMatchup.playerMatchups.filter(
                  (m) => m.verdict === 'advantage',
                ).length;
                const risk = directRoleMatchup.playerMatchups.filter(
                  (m) => m.verdict === 'risk',
                ).length;
                return (
                  <>
                    {adv > 0 && (
                      <span className="hud-chip border-emerald-500/40 bg-emerald-500/12 text-emerald-200 tabular-nums whitespace-nowrap">
                        우위 {adv}
                      </span>
                    )}
                    {risk > 0 && (
                      <span className="hud-chip border-rose-500/45 bg-rose-500/15 text-rose-200 tabular-nums whitespace-nowrap">
                        경계 {risk}
                      </span>
                    )}
                  </>
                );
              })()}
            </div>

            <button
              type="button"
              onClick={() => {
                if (showOppScoutTab) {
                  setMatchupTab('mine');
                  setPlayerTacticsOpen(true);
                  return;
                }
                setPlayerTacticsOpen((prev) => !prev);
              }}
              className="btn-ghost min-h-9 gap-1 px-2.5 py-1 text-[11px] border-sky-400/35 text-sky-200 hover:bg-sky-500/10 whitespace-nowrap"
            >
              <span>{playerTacticsOpen && !showOppScoutTab ? '접기' : '역할·키커·교체 설정'}</span>
              {playerTacticsOpen && !showOppScoutTab ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* v12.43.0: [내 팀 전술 · 매치업] ↔ [상대 선수별 역할] */}
          {oppRoleScout && (
            <div className="grid grid-cols-2 gap-0.5 rounded-md border border-line bg-panel p-0.5">
              <button
                type="button"
                onClick={() => setMatchupTab('mine')}
                className={`min-h-9 rounded px-1.5 py-1 text-left sm:text-center text-[11px] font-bold leading-tight transition-colors duration-150 cursor-pointer ${
                  !showOppScoutTab ? 'bg-hover text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="block sm:inline">내 팀 전술 · 매치업</span>
                <span className="block sm:inline sm:ml-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                  역할 {effectivePlayerTactics.individualRoles.length}/{MAX_INDIVIDUAL_ROLES}
                  {effectivePlayerTactics.focalPoint ? ' · 중심축' : ''}
                </span>
              </button>
              <button
                id="match-preview-opp-roles-tab-btn"
                type="button"
                onClick={() => setMatchupTab('opp')}
                className={`min-h-9 rounded px-1.5 py-1 text-left sm:text-center text-[11px] font-bold leading-tight transition-colors duration-150 cursor-pointer ${
                  showOppScoutTab ? 'bg-hover text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="block sm:inline">상대 선수별 역할</span>
                <span className="block sm:inline sm:ml-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                  역할 {oppRoleScout.items.filter((i) => i.kind === 'role').length}
                  {oppRoleScout.items.some((i) => i.kind === 'focal') ? ' · 중심축' : ''}
                  {oppRoleScout.exposedCount > 0 && (
                    <span className="ml-1 text-amber-300">⚠{oppRoleScout.exposedCount}</span>
                  )}
                </span>
              </button>
            </div>
          )}

          {showOppScoutTab && oppRoleScout ? (
            <OpponentRoleScoutPanel
              report={oppRoleScout}
              locked={locked}
              onCounterSetup={(playerId) => {
                setMatchupTab('mine');
                setPlayerTacticsOpen(true);
                if (playerId) setRolePickerPlayerId(playerId);
              }}
            />
          ) : (
          <>
          {/* v12.14.0: Compact Tactic × Formation × Role Triple Resonance / Dissonance Strip */}
          {!playerTacticsOpen &&
            !blindOpponentStatus &&
            directRoleMatchup &&
            directRoleMatchup.tripleFit.items.length > 0 && (
              <div
                className={`flex flex-wrap items-center justify-between gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-bold break-keep ${
                  directRoleMatchup.tripleFit.tone === 'dissonance'
                    ? 'border-rose-500/45 bg-rose-950/30 text-rose-200'
                    : directRoleMatchup.tripleFit.tone === 'resonance'
                      ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-200'
                      : 'border-line bg-panel text-slate-300'
                }`}
              >
                <span className="min-w-0 truncate">
                  {directRoleMatchup.tripleFit.summaryLine}
                </span>
                <div className="flex items-center gap-1 tabular-nums shrink-0">
                  <span className="rounded bg-canvas px-1.5 py-px text-[11px] text-slate-300 whitespace-nowrap">
                    호흡 {directRoleMatchup.tripleFit.avgFamiliarityPct}%
                  </span>
                  {directRoleMatchup.tripleFit.xgDelta !== 0 && (
                    <span className="rounded border border-current/35 px-1.5 py-px font-mono text-[11px] whitespace-nowrap">
                      {directRoleMatchup.tripleFit.xgDelta > 0
                        ? `+${directRoleMatchup.tripleFit.xgDelta.toFixed(2)} xG`
                        : `${directRoleMatchup.tripleFit.xgDelta.toFixed(2)} xG`}
                    </span>
                  )}
                </div>
              </div>
            )}

          {/* v12.41.0: opposing manager's expected roles, counter risks, focal read, ace mark */}
          {!blindOpponentStatus && oppRolePlan && (() => {
            const oppById = new Map(opponentRoster.map((p) => [p.id, p] as const));
            const myCardName = squadCardNames([...starters, ...bench].map((p) => p?.name));
            const oppCardName = squadCardNames(opponentRoster.slice(0, 11).map((p) => p.name));
            const oppRoles = oppRolePlan.config.individualRoles;
            const oppFocal = oppRolePlan.config.focalPoint;
            const counters = (directRoleMatchup?.playerMatchups ?? []).filter(
              (m) =>
                m.counterRoleId &&
                m.roleId &&
                m.counterDelta !== undefined &&
                Math.abs(m.counterDelta) >= TURNING_POINT_MIN_DELTA,
            );
            if (oppRoles.length === 0 && !oppFocal && counters.length === 0 && !focalStreakRead?.active && !oppAceMark) {
              return null;
            }
            return (
              <div className="space-y-1 rounded-md border border-line bg-panel px-2.5 py-1.5 text-[11px] break-keep">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-extrabold text-slate-300 whitespace-nowrap">
                    상대 예상 역할
                  </span>
                  {oppRoles.map((r) => {
                    const p = oppById.get(r.playerId);
                    return (
                      <span
                        key={`${r.playerId}-${r.roleId}`}
                        className="rounded border border-line bg-canvas px-1.5 py-px font-bold text-slate-200 whitespace-nowrap"
                      >
                        {p ? oppCardName(p.name) : '?'} {ROLE_CHIP_SHORT_LABELS[r.roleId]}
                      </span>
                    );
                  })}
                  {oppFocal && (
                    <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-px font-bold text-amber-200 whitespace-nowrap">
                      중심축 {oppCardName(oppById.get(oppFocal.playerId)?.name ?? '?')}
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                    호흡 {oppRolePlan.proficiencyPct}%
                  </span>
                  <InfoHelpButton
                    title="상대 감독 선수 전술"
                    align="left"
                    size="xs"
                    guideTab="tactics"
                    guideSection="guide-tactics-player-roles"
                    items={[
                      '상대 감독도 선수마다 역할을 줍니다. 감독 OVR이 높을수록 호흡(82~98%)과 역할 수가 늘어납니다.',
                      '역할끼리 맞물리면 여기에 상성 우위나 주의로 뜨고, 경기 뒤 리포트에 남습니다.',
                      '같은 선수를 4경기 연속 중심축으로 쓰면 감독 OVR 82 이상인 팀이 읽어 효과가 35~65% 줄어듭니다.',
                      '감독 OVR 83 이상인 팀은 내 팀 공격 중심축에 전담 마크를 붙입니다. 그만큼 그쪽 수비가 헐거워져 두 번째 공격수에게 기회가 갑니다.',
                      '수비 중심축에는 마크가 붙지 않습니다. 대신 노련한 감독은 반대편으로 공격합니다.',
                    ]}
                  />
                </div>
                {counters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {counters.map((m) => {
                      const hit = (m.counterDelta ?? 0) > 0;
                      return (
                        <span
                          key={`${m.playerId}-${m.counterRoleId}`}
                          className={`rounded border px-1.5 py-px font-bold whitespace-nowrap ${
                            hit
                              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100'
                              : 'border-rose-500/45 bg-rose-500/12 text-rose-100'
                          }`}
                        >
                          {hit ? '상성 우위' : '상성 주의'} {myCardName(m.playerName)}{' '}
                          {m.roleId ? ROLE_CHIP_SHORT_LABELS[m.roleId] : ''} vs{' '}
                          {oppCardName(m.counterOppPlayerName ?? '?')}{' '}
                          {m.counterRoleId ? ROLE_CHIP_SHORT_LABELS[m.counterRoleId] : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
                {focalStreakRead?.active && focalStreakRead.warning && (
                  <div className="flex items-center gap-1 font-bold text-amber-200">
                    <Eye className="w-3 h-3 shrink-0" />
                    <span className="min-w-0">{focalStreakRead.warning}</span>
                  </div>
                )}
                {oppAceMark && (
                  <div className="flex items-center gap-1 font-bold text-rose-200">
                    <Crosshair className="w-3 h-3 shrink-0" />
                    <span className="min-w-0">
                      {myCardName(oppAceMark.targetName)} 전담 마크 예상 · xG -{oppAceMark.xgPenalty.toFixed(2)}
                      {oppAceMark.secondOptionName
                        ? ` · ${myCardName(oppAceMark.secondOptionName)} 득점 기회 ↑`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Compact Always-Visible Direct Matchup Cards when collapsed and roles/focal are active */}
          {!playerTacticsOpen &&
            !blindOpponentStatus &&
            directRoleMatchup &&
            directRoleMatchup.playerMatchups.length > 0 && (() => {
              const myForm = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
              const hasCover = effectivePlayerTactics.individualRoles.some(
                (r) =>
                  r.roleId === 'ball_winner_anchor' ||
                  r.roleId === 'covering_stopper',
              );
              return (
                <div className="space-y-1.5">
                  {directRoleMatchup.playerMatchups.map((item) => {
                    const slotIdx = starters.findIndex(
                      (p) => p?.id === item.playerId,
                    );
                    const myPlayer = slotIdx >= 0 ? starters[slotIdx] : null;
                    if (!myPlayer) return null;
                    const slotCfg = myForm.slots[slotIdx];
                    const facing = buildMatchupFacingDetail({
                      item,
                      myPlayer,
                      mySlotSub: slotCfg?.subPosition ?? 'CM',
                      mySlotX: slotCfg?.x ?? 50,
                      oppStarters: opponentRoster,
                      oppFormation: opponent.formation,
                      oppTactic: opponent.defaultTactic,
                      oppManagerOvr: oppManager.ovr,
                      hasCoverRole: hasCover,
                    });
                    const dotCls =
                      item.verdict === 'advantage'
                        ? 'bg-emerald-400'
                        : item.verdict === 'risk'
                          ? 'bg-rose-400'
                          : 'bg-amber-400';
                    const rowBorder =
                      item.verdict === 'advantage'
                        ? 'border-emerald-500/30 bg-emerald-950/15'
                        : item.verdict === 'risk'
                          ? 'border-rose-500/35 bg-rose-950/20'
                          : 'border-line bg-panel';

                    return (
                      <div
                        key={`room-mu-${item.kind}-${item.playerId}`}
                        className={`rounded-md border px-2.5 py-2 text-[11px] space-y-1 ${rowBorder}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span
                              className={`inline-block h-2 w-2 rounded-full shrink-0 ${dotCls}`}
                            />
                            <span className="font-extrabold text-white">
                              {item.label} {item.playerName}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                              ({facing.myStatSummary})
                            </span>
                            <span
                              className={`rounded border px-1 py-px text-[11px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(item.suitability.grade)}`}
                            >
                              {item.suitability.grade}
                            </span>
                            <span className="text-slate-500 font-bold">vs</span>
                            <span className="text-slate-300 font-semibold">
                              {facing.oppFacingSummary}
                            </span>
                          </div>

                          {!locked && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlayerTacticsOpen(true);
                                  if (item.kind === 'role') {
                                    setRolePickerPlayerId(item.playerId);
                                  }
                                }}
                                className="min-h-8 rounded border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer whitespace-nowrap"
                              >
                                변경
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.kind === 'role') {
                                    onSetPlayerIndividualRole?.(item.playerId, null);
                                  } else {
                                    onSetFocalPoint?.(null);
                                  }
                                }}
                                className="min-h-8 rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-bold text-slate-400 hover:text-rose-200 hover:border-rose-400/45 cursor-pointer whitespace-nowrap"
                              >
                                해제
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="text-slate-300 leading-snug">
                          → {item.comment}
                          {facing.actionHint ? (
                            <span className="ml-1.5 font-bold text-amber-300/95">
                              ({facing.actionHint})
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}

                  {directRoleMatchup.synergyReport.warnings.map((w) => (
                    <div
                      key={`room-warn-${w.id}`}
                      className="flex items-start gap-1.5 rounded-md border border-rose-500/40 bg-rose-950/25 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 w-3 h-3 shrink-0" />
                      <span>{w.detail}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

          {!playerTacticsOpen &&
            (!directRoleMatchup || directRoleMatchup.playerMatchups.length === 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                  지정한 역할·중심축 없음
                </span>
              </div>
            )}

          {/* Full 4-Section Player Tactics Panel when expanded */}
          {playerTacticsOpen && (
            <PlayerTacticsPanel
              playerTactics={effectivePlayerTactics}
              starters={starters}
              pitchBench={bench}
              formation={formation}
              activeTactic={activeTactic}
              managerTraitId={managerTraitId}
              roleFamiliarity={effectiveRoleFamiliarity}
              hidesGrowth={isolateFromGameContext || Boolean(opponentRolePlan)}
              hidesSubPolicy={hidesSubPolicy}
              locked={locked}
              nextOpponent={
                blindOpponentStatus
                  ? null
                  : {
                      opponent,
                      opponentRoster,
                      opponentManagerOverride: oppManager,
                      isHome,
                    }
              }
              defaultSection={
                !blindOpponentStatus &&
                (effectivePlayerTactics.individualRoles.length > 0 ||
                  effectivePlayerTactics.focalPoint !== null)
                  ? 'matchup'
                  : 'roles'
              }
              externalPickerPlayerId={rolePickerPlayerId}
              onClearExternalPicker={() => setRolePickerPlayerId(null)}
              focusedPlayerIds={focusedPlayerIds}
              onSetPlayerIndividualRole={onSetPlayerIndividualRole!}
              onSetFocalPoint={onSetFocalPoint!}
              onSetSetPieceTaker={onSetSetPieceTaker!}
              onSetSubstitutionPolicy={onSetSubstitutionPolicy!}
              onResetPlayerTactics={onResetPlayerTactics!}
            />
          )}
          </>
          )}
        </div>
      )}

      {/* 4) Formation Pitch Visualizer (Opponent Pitch vs Our Lineup Editor) */}
      <div
        ref={pitchSectionRef}
        {...pitchSwipeHandlers}
        className="rounded-lg bg-canvas p-2.5 sm:p-3 space-y-2.5"
      >
        {/* Segmented Pitch View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-0.5 rounded-md border border-line bg-panel p-0.5 text-[11px] w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setPitchTab('split')}
              className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded px-1.5 sm:px-2.5 py-1.5 font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                pitchTab === 'split'
                  ? 'bg-hover text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns2 className="hidden sm:block w-3.5 h-3.5 shrink-0 text-amber-300" />
              양 팀 비교
            </button>
            <button
              type="button"
              onClick={() => setPitchTab('opponent')}
              className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded px-1.5 sm:px-2.5 py-1.5 font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                pitchTab === 'opponent'
                  ? 'bg-hover text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="hidden sm:block w-3.5 h-3.5 shrink-0 text-sky-300" />
              {blindOpponentStatus
                ? '상대 스쿼드'
                : `상대 (${formatFormationShort(opponent.formation)})`}
            </button>
            <button
              type="button"
              onClick={() => setPitchTab('our_squad')}
              className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded px-1.5 sm:px-2.5 py-1.5 font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                pitchTab === 'our_squad'
                  ? 'bg-hover text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="hidden sm:block w-3.5 h-3.5 shrink-0 text-emerald-300" />
              내 선발 ({formatFormationShort(formation)})
            </button>
          </div>
        </div>

        <div data-swipe-body className="space-y-2.5">
        {/* Pitch Content Area */}
        {pitchTab === 'opponent' && (
          <div className="mx-auto max-w-[460px]">
            <OpponentPitchView
              opponent={opponent}
              roster={opponentRoster}
              opponentManagerOverride={oppManager}
              onClickPlayerName={onClickOpponentPlayerName}
              tacticHidden={Boolean(blindOpponentStatus)}
              isolateFromGameContext={isolateFromGameContext}
            />
          </div>
        )}

        {pitchTab === 'our_squad' && (
          <div className="mx-auto max-w-[460px] space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] px-1">
              <span className="inline-flex min-w-0 items-center gap-1 text-slate-400 break-keep">
                <ArrowLeftRight className="w-3 h-3 shrink-0 text-emerald-400" />
                {locked
                  ? '전술 확정됨 · [전술 수정]을 누르면 다시 고칩니다'
                  : selectedSlot
                    ? '바꿀 선수를 누르세요'
                    : '선수를 누르거나 끌어서 자리를 바꿉니다'}
              </span>
              {selectedSlot && !locked && (
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  className="tap-pad shrink-0 whitespace-nowrap font-semibold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline cursor-pointer"
                >
                  선택 취소
                </button>
              )}
            </div>
            <PitchBoard
              formation={formation}
              starters={starters}
              bench={bench}
              chemistry={chemistry}
              managerTraitId={managerTraitId}
              staffCoachId={staffCoachId}
              showStaffCoachBadge={false}
              tactic={activeTactic}
              playerTactics={effectivePlayerTactics}
              conditionByPlayerId={conditionByPlayerId}
              isolateFromGameContext={isolateFromGameContext}
              selectedSlot={locked ? null : selectedSlot}
              missionHighlightPlayerIds={missionHighlightPlayerIds}
              onSlotClick={locked ? undefined : handleSlotClick}
              onSlotSwap={
                locked
                  ? undefined
                  : (from, to) => {
                      onSwapSquad(from, to);
                      setSelectedSlot(null);
                    }
              }
              onStarterRoleChipClick={
                locked || !hasPlayerTacticsControls
                  ? undefined
                  : (player) => {
                      setPlayerTacticsOpen(true);
                      setRolePickerPlayerId(player.id);
                    }
              }
              onInspectPlayer={onInspectPlayer}
              showBench
              showChemBreakdown={false}
              compact
            />
          </div>
        )}

        {pitchTab === 'split' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 items-start">
            <div>
              <PitchBoard
                formation={formation}
                starters={starters}
                bench={bench}
                chemistry={chemistry}
                managerTraitId={managerTraitId}
                staffCoachId={staffCoachId}
                showStaffCoachBadge={false}
                tactic={activeTactic}
                playerTactics={effectivePlayerTactics}
                conditionByPlayerId={conditionByPlayerId}
                isolateFromGameContext={isolateFromGameContext}
                selectedSlot={locked ? null : selectedSlot}
                missionHighlightPlayerIds={missionHighlightPlayerIds}
                onSlotClick={locked ? undefined : handleSlotClick}
                onSlotSwap={
                  locked
                    ? undefined
                    : (from, to) => {
                        onSwapSquad(from, to);
                        setSelectedSlot(null);
                      }
                }
                onStarterRoleChipClick={
                  locked || !hasPlayerTacticsControls
                    ? undefined
                    : (player) => {
                        setPlayerTacticsOpen(true);
                        setRolePickerPlayerId(player.id);
                      }
                }
                onInspectPlayer={onInspectPlayer}
                showBench
                showChemBreakdown={false}
                compact
                headerLabel="내 팀 선발 · 벤치"
                headerRight={
                  selectedSlot && !locked ? (
                    <button
                      type="button"
                      onClick={() => setSelectedSlot(null)}
                      className="tap-pad text-[11px] font-semibold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      취소
                    </button>
                  ) : null
                }
              />
            </div>

            <div>
              <OpponentPitchView
                opponent={opponent}
                roster={opponentRoster}
                opponentManagerOverride={oppManager}
                onClickPlayerName={onClickOpponentPlayerName}
                tacticHidden={Boolean(blindOpponentStatus)}
                isolateFromGameContext={isolateFromGameContext}
              />
            </div>
          </div>
        )}
        </div>
      </div>

      <TacticsGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

// v12.76: memoised so a parent that re-renders on its own (the matchday tunnel's tag sync) does not
// re-render the whole tactics room when none of its props changed
export const MatchDayTacticsRoom = memo(MatchDayTacticsRoomView);
