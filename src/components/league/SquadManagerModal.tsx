import {
  ArrowLeftRight,
  ArrowUpDown,
  Check,
  Crown,
  Diamond,
  Dumbbell,
  Gauge,
  GraduationCap,
  ListOrdered,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  UserCog,
  Wand2,
  X,
} from 'lucide-react';
import { SwipeTable } from '../common/SwipeTable';
import { useRef, useState } from 'react';
import { FORMATION_LIST, FORMATIONS } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { MAX_ALWAYS_FA_SIGNINGS_PER_SEASON } from '../../engine/alwaysFaMarketEngine';
import {
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../../engine/awakeningEngine';
import { ACADEMY_MAX_SLOTS } from '../../engine/youthAcademyEngine';
import {
  computeFullPlayerOvrBreakdown,
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
} from '../../engine/conditionEngine';
import {
  evaluatePositionFit,
  formatMainPositions,
} from '../../engine/positionEngine';
import { extractClubStintAsSeasonStats } from '../../engine/standingsEngine';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { SQUAD_PITCH_ID, SQUAD_RIGHT_PANEL_ID, SQUAD_SHAPE_ID } from '../../hooks/useRevealSquadPanel';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import { getCardTier } from '../../types/player';
import type { Player, SubPosition } from '../../types/player';
import { MAX_INDIVIDUAL_ROLES } from '../../types/tactics';
import { formatDecimal1 } from '../../utils/numberFormat';
import { buildPlayerCompetitionBreakdown } from '../../utils/playerLookup';
import { FatigueChip } from '../common/FatigueChip';
import { SuspensionChip } from '../common/SuspensionChip';
import { AcademyPanel } from '../common/AcademyPanel';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { FreeAgentMarketModal } from '../common/FreeAgentMarketModal';
import { ManagerTraitBadgeCard } from '../common/ManagerTraitBadgeCard';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PixelStatusIcon } from '../common/PixelStatusIcon';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { PlayerNameButton } from '../common/PlayerNameButton';
import {
  PlayerTacticsPanel,
  type NextOpponentMatchupContext,
} from '../tactics/PlayerTacticsPanel';
import { ManagerTacticsEffectsGuide } from '../tactics/ManagerTacticsEffectsGuide';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';
import { TeamStylePanel } from '../tactics/TeamStylePanel';
import { SquadGrowthHistoryTab, useSquadGrowthOverview } from './SquadGrowthHistoryTab';
import { TrainingGroundTab } from './TrainingGroundTab';

export interface SquadLiveAutoEditProps {
  /** True when user clicked [전술 수정] (auto-advance is paused and controls are unlocked) */
  editing: boolean;
  onStartEdit: () => void;
  onConfirmEdit: () => void;
}

export type SquadRightPanelTab = 'tactics' | 'effects' | 'training' | 'academy' | 'growth' | 'stats';

interface SquadManagerModalProps {
  onClose?: () => void;
  embedded?: boolean;
  /** Provided while solo live auto-advance is active: [전술 수정] pauses and [수정 확정] resumes */
  liveAutoEdit?: SquadLiveAutoEditProps;
  /** Optional upcoming match opponent for Section 4 real-time direct matchup briefing */
  nextOpponent?: NextOpponentMatchupContext | null;
  /** Optional initial right panel tab (e.g. direct jump from Clubhouse Campus) */
  initialRightTab?: SquadRightPanelTab;
}

type SortKey = 'ovr' | 'apps' | 'goals' | 'assists' | 'xg' | 'cs' | 'mom' | 'rating';

const SORT_KEY_LABEL: Record<SortKey, string> = {
  ovr: 'OVR',
  apps: '출전',
  goals: '득점',
  assists: '도움',
  xg: 'xG',
  cs: '클린시트',
  mom: 'MOM',
  rating: '평점',
};
type RightPanelTab = SquadRightPanelTab;

export function SquadManagerModal({
  onClose,
  embedded = false,
  liveAutoEdit,
  nextOpponent = null,
  initialRightTab = 'tactics',
}: SquadManagerModalProps) {
  const {
    state,
    activeTactic,
    chemistry,
    ratings,
    changeFormation,
    autoOptimizeLineup,
    setDefaultTactic,
    swapSquadPositions,
    toggleFocusedDevelopmentPlayer,
    callUpAcademyYouth,
    setPlayerIndividualRole,
    setFocalPoint,
    setSetPieceTaker,
    setSubstitutionPolicy,
    resetPlayerTactics,
    setTeamStyleAxis,
    resetTeamStyle,
  } = useGame();
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [pitchClickMode, setPitchClickMode] = useState<'swap' | 'role'>('swap');
  const [externalPickerPlayerId, setExternalPickerPlayerId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('rating');
  const [rightTab, setRightTabRaw] = useState<RightPanelTab>(initialRightTab);
  const [faModalOpen, setFaModalOpen] = useState(false);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);
  const rightPanelRef = useRef<HTMLDivElement | null>(null);
  const showAcademyAndFa = Boolean(state.season);
  const academyYouth = state.season?.academyYouth ?? [];
  const academyGrowthEvents = state.season?.academyGrowthEvents ?? [];
  const hasAcademyBreakthrough = academyYouth.some((p) =>
    Boolean(p.academyBreakthroughTag),
  );
  const faSigningsRemaining = Math.max(
    0,
    MAX_ALWAYS_FA_SIGNINGS_PER_SEASON - (state.season?.faSigningsUsed ?? 0),
  );
  const squadRightTabs: readonly RightPanelTab[] = state.season
    ? showAcademyAndFa
      ? ['tactics', 'effects', 'training', 'academy', 'growth', 'stats']
      : ['tactics', 'effects', 'training', 'growth', 'stats']
    : ['tactics', 'effects', 'stats'];
  const growth = useSquadGrowthOverview({
    starters: state.starters,
    bench: state.bench,
    season: state.season,
    storageKey: state.userClub.name,
  });
  // v12.83 the panel slides in from the side of the tab that was picked
  const [rightTabDir, setRightTabDir] = useState<TabSlideDir>('fade');
  const setRightTab = (tab: RightPanelTab) => {
    if (tab === 'growth') growth.markSeen();
    const from = squadRightTabs.indexOf(rightTab);
    const to = squadRightTabs.indexOf(tab);
    if (tab !== rightTab) setRightTabDir(from < 0 || to < 0 ? 'fade' : to > from ? 'right' : 'left');
    setRightTabRaw(tab);
  };

  const rightSwipeHandlers = useTabSwipeAndKeys({
    tabs: squadRightTabs,
    activeTab: rightTab,
    onChangeTab: setRightTab,
    enabled: !inspected && !faModalOpen && !externalPickerPlayerId,
    isModal: !embedded,
    containerRef: rightPanelRef,
    onEscape: !embedded ? onClose : undefined,
  });

  const editLocked = Boolean(liveAutoEdit && !liveAutoEdit.editing);
  const allStats = state.season?.allPlayerStats ?? {};
  const focusedIds = state.season?.focusedDevelopmentPlayerIds ?? [];
  const premonitions = state.season?.awakeningPremonitions ?? {};
  const premonitionCount = Object.keys(premonitions).length;
  const adaptationMatches = state.season?.playerAdaptationMatches ?? {};
  const formationSlots = FORMATIONS[state.formation].slots;
  const activeRoleCount = state.playerTactics?.individualRoles.length ?? 0;

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (editLocked) return;
    const clicked =
      area === 'starter' ? state.starters[index] : state.bench[index];
    if (!clicked) return;

    if (pitchClickMode === 'role' && area === 'starter' && clicked.position !== 'GK') {
      setSelectedSlot(null);
      setRightTab('tactics');
      setExternalPickerPlayerId(clicked.id);
      return;
    }

    if (!selectedSlot) {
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

  const rows = [
    ...state.starters.map((p, idx) => ({
      p,
      label: `선발 · ${formationSlots[idx]?.label ?? `#${idx + 1}`}`,
      slotSubPosition: formationSlots[idx]?.subPosition,
    })),
    ...state.bench.map((p, idx) => ({
      p,
      label: `벤치 #${idx + 1}`,
      slotSubPosition: undefined as SubPosition | undefined,
    })),
  ]
    .filter(
      (
        x,
      ): x is {
        p: Player;
        label: string;
        slotSubPosition: SubPosition | undefined;
      } => x.p !== null,
    )
    .map(({ p, label, slotSubPosition }) => {
      const rawSt = allStats[p.id] ?? allStats[`user::${p.id}`];
      const st = rawSt
        ? extractClubStintAsSeasonStats(rawSt, USER_CLUB_ID) ??
          (rawSt.clubStints ? null : rawSt)
        : null;
      return {
        player: p,
        label,
        slotSubPosition,
        apps: st?.appearances ?? 0,
        starts: st?.starts ?? 0,
        subs: st?.subAppearances ?? 0,
        mins: st?.minutesPlayed ?? 0,
        goals: st?.goals ?? 0,
        assists: st?.assists ?? 0,
        xg: st?.xgSum ?? 0,
        cs: st?.cleanSheets ?? 0,
        mom: st?.momCount ?? 0,
        avgRating: st?.avgRating ?? 0,
      };
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'ovr':
          return b.player.ovr - a.player.ovr;
        case 'apps':
          return b.apps - a.apps || b.mins - a.mins;
        case 'goals':
          return b.goals - a.goals || b.assists - a.assists;
        case 'assists':
          return b.assists - a.assists || b.goals - a.goals;
        case 'xg':
          return b.xg - a.xg;
        case 'cs':
          return b.cs - a.cs;
        case 'mom':
          return b.mom - a.mom || b.avgRating - a.avgRating;
        case 'rating':
        default:
          return b.avgRating - a.avgRating || b.player.ovr - a.player.ovr;
      }
    });

  const content = (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Manager Trait + 6 Formations + 5 Tactics + Quick Auto-Lineup + Pitch */}
      <div className="lg:col-span-5 space-y-3">
        {liveAutoEdit && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
              liveAutoEdit.editing ? 'border-amber-400/45 bg-amber-500/12' : 'border-sky-400/35 bg-sky-500/10'
            }`}
          >
            <div className="min-w-0 text-[11px] font-bold break-keep">
              {liveAutoEdit.editing ? (
                <span className="text-amber-300">
                  자동진행을 멈췄습니다 · 바꾼 전술은 다음 경기부터
                </span>
              ) : (
                <span className="text-sky-200">
                  자동진행 중 · 전술을 고치는 동안은 멈춥니다
                </span>
              )}
            </div>
            {liveAutoEdit.editing ? (
              <button
                id="squad-confirm-tactic-edit-btn"
                type="button"
                onClick={() => {
                  setSelectedSlot(null);
                  liveAutoEdit.onConfirmEdit();
                }}
                className="btn-primary whitespace-nowrap min-h-9 gap-1 px-3 py-1.5 text-xs shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                수정 확정
              </button>
            ) : (
              <button
                id="squad-start-tactic-edit-btn"
                type="button"
                onClick={() => {
                  setSelectedSlot(null);
                  liveAutoEdit.onStartEdit();
                }}
                className="btn-ghost whitespace-nowrap min-h-9 gap-1 border-sky-400/40 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/10 shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                전술 수정
              </button>
            )}
          </div>
        )}

        <ManagerTraitBadgeCard
          traitId={state.manager.traitId}
          starters={state.starters}
          tactic={state.defaultTactic}
          formation={state.formation}
          compact
        />
        <div
          id={SQUAD_SHAPE_ID}
          className={`rounded-lg bg-canvas p-3 space-y-2.5 scroll-mt-14 ${
            editLocked ? 'opacity-60' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              포메이션
            </span>
            <div className="flex items-center gap-1.5">
              {showAcademyAndFa && (
                <button
                  id="squad-open-always-fa-btn"
                  type="button"
                  disabled={editLocked}
                  onClick={() => setFaModalOpen(true)}
                  className="btn-ghost min-h-9 gap-1.5 rounded-md border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/12 whitespace-nowrap tabular-nums"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  FA 영입
                  <span className="rounded bg-emerald-500/20 px-1 py-px text-[10px] font-black text-emerald-200">
                    {faSigningsRemaining}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
                  </span>
                </button>
              )}
              <button
                id="quick-best-xi-btn"
                type="button"
                disabled={editLocked}
                onClick={() => {
                  setSelectedSlot(null);
                  autoOptimizeLineup();
                }}
                title="OVR과 케미가 가장 높은 11명을 세웁니다"
                className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md border-emerald-500/45 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
              >
                <Wand2 className="w-3 h-3" />
                빠른 선발
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
            {FORMATION_LIST.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={editLocked}
                title={f.name}
                onClick={() => {
                  setSelectedSlot(null);
                  changeFormation(f.id);
                }}
                className={`min-h-9 rounded-md border py-1.5 px-1 text-[10px] sm:text-[11px] font-bold tabular-nums cursor-pointer disabled:cursor-not-allowed truncate transition-colors duration-150 ${
                  state.formation === f.id
                    ? 'border-sky-400/55 bg-sky-500/12 text-white'
                    : 'bg-panel text-slate-400 border-line hover:border-line-strong hover:text-slate-200'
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

          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
              기본 전술
            </div>
            <div className="grid grid-cols-5 gap-1">
              {TACTIC_LIST.map((t) => {
                const isMgrPreferred = state.manager.traitId
                  ? MANAGER_TRAITS[state.manager.traitId]?.synergyTactic === t.id
                  : false;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={editLocked}
                    title={isMgrPreferred ? `${t.shortName} · 감독 추천 전술` : t.shortName}
                    onClick={() => setDefaultTactic(t.id)}
                    className={`relative min-h-9 min-w-0 truncate rounded-md border px-1 py-1.5 text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed transition-colors duration-150 ${
                      state.defaultTactic === t.id
                        ? 'border-emerald-400/60 bg-emerald-500/10 text-white'
                        : isMgrPreferred
                          ? 'bg-panel text-slate-200 border-line-strong hover:bg-hover hover:text-white'
                          : 'bg-panel text-slate-400 border-line hover:border-line-strong hover:text-slate-200'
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

        <div id={SQUAD_PITCH_ID} className="flex flex-wrap items-center justify-between gap-2 text-xs scroll-mt-14">
          <div className="inline-flex items-center gap-0.5 rounded-md border border-line bg-canvas p-0.5 text-[11px]">
            <button
              type="button"
              disabled={editLocked}
              onClick={() => setPitchClickMode('swap')}
              className={`inline-flex min-h-9 items-center gap-1 rounded px-2.5 py-0.5 font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                pitchClickMode === 'swap'
                  ? 'bg-hover text-emerald-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3 shrink-0" />
              선발 교체
            </button>
            <button
              type="button"
              disabled={editLocked}
              onClick={() => {
                setSelectedSlot(null);
                setPitchClickMode('role');
              }}
              className={`inline-flex min-h-9 items-center gap-1 rounded px-2.5 py-0.5 font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                pitchClickMode === 'role'
                  ? 'bg-hover text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserCog className="w-3 h-3 shrink-0" />
              역할 지정
            </button>
          </div>

          <div className="flex items-center gap-2">
            {selectedSlot?.area === 'starter' &&
              state.starters[selectedSlot.index] &&
              state.starters[selectedSlot.index]?.position !== 'GK' &&
              !editLocked && (
                <button
                  type="button"
                  onClick={() => {
                    const p = state.starters[selectedSlot.index];
                    if (!p) return;
                    setSelectedSlot(null);
                    setRightTab('tactics');
                    setExternalPickerPlayerId(p.id);
                  }}
                  className="btn-ghost min-h-9 gap-1 border-sky-400/45 px-2.5 py-0.5 text-[11px] text-sky-200 hover:bg-sky-500/12 whitespace-nowrap"
                >
                  <UserCog className="w-3 h-3" />
                  역할 지정
                </button>
              )}
            <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums whitespace-nowrap">
              공격 <strong className="text-slate-200">{formatDecimal1(ratings.effectiveAtt)}</strong> 중원{' '}
              <strong className="text-slate-200">{formatDecimal1(ratings.effectiveMid)}</strong> 수비{' '}
              <strong className="text-slate-200">{formatDecimal1(ratings.effectiveDef)}</strong>
            </span>
          </div>
        </div>

        <PitchBoard
          formation={state.formation}
          starters={state.starters}
          bench={state.bench}
          chemistry={chemistry}
          managerTraitId={state.manager.traitId}
          tactic={state.defaultTactic}
          playerTactics={state.playerTactics}
          selectedSlot={editLocked ? null : selectedSlot}
          missionHighlightPlayerIds={
            state.storyMode?.missionKeyPlayerIds?.length
              ? new Set(state.storyMode.missionKeyPlayerIds)
              : undefined
          }
          onSlotClick={editLocked ? undefined : handleSlotClick}
          onSlotSwap={
            editLocked
              ? undefined
              : (from, to) => {
                  swapSquadPositions(from, to);
                  setSelectedSlot(null);
                }
          }
          onStarterRoleChipClick={
            editLocked
              ? undefined
              : (player) => {
                  setSelectedSlot(null);
                  setRightTab('tactics');
                  setExternalPickerPlayerId(player.id);
                }
          }
          onInspectPlayer={(player, slotSubPosition) =>
            setInspected({ player, slotSubPosition })
          }
          showBench
          showChemBreakdown
          compact
        />
      </div>

      {/* Right: Switchable Player Tactics, Training Ground, Academy & Squad Stats beside Live Formation */}
      <div
        id={SQUAD_RIGHT_PANEL_ID}
        ref={rightPanelRef}
        {...rightSwipeHandlers}
        className="scroll-mt-14 lg:col-span-7 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* v12.88 phone: 3x2 grid so 아카데미 · 성장 · 목록 are never hidden off-screen; a wide desktop puts them on one row the width of the column */}
          <div className="grid w-full grid-cols-3 gap-0.5 rounded-md border border-line bg-canvas p-0.5 xl:flex">
            <button
              type="button"
              onClick={() => setRightTab('tactics')}
              className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                rightTab === 'tactics'
                  ? 'border-sky-400/40 bg-hover text-sky-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserCog className="w-3.5 h-3.5 shrink-0 text-sky-300" />
              선수 전술
              <span className="rounded bg-sky-500/20 px-1.5 py-px text-[10px] font-black text-sky-200 tabular-nums">
                {activeRoleCount}/{MAX_INDIVIDUAL_ROLES}
              </span>
            </button>
            <button
              id="squad-effects-tab-btn"
              type="button"
              onClick={() => setRightTab('effects')}
              className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                rightTab === 'effects'
                  ? 'border-transparent bg-hover text-sky-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 shrink-0 text-sky-300" />
              감독·효과
            </button>
            {state.season && (
              <button
                type="button"
                onClick={() => setRightTab('training')}
                className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  rightTab === 'training'
                    ? premonitionCount > 0
                      ? 'border-violet-400/60 bg-violet-950/70 text-cyan-100'
                      : 'border-transparent bg-hover text-teal-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Dumbbell
                  className={`w-3.5 h-3.5 shrink-0 ${
                    premonitionCount > 0 ? 'text-cyan-300' : 'text-teal-300'
                  }`}
                />
                훈련장
                <span
                  className={`rounded px-1.5 py-px text-[10px] font-black tabular-nums ${
                    premonitionCount > 0
                      ? 'bg-violet-500/35 text-violet-100'
                      : 'bg-teal-500/20 text-teal-200'
                  }`}
                >
                  {premonitionCount > 0
                    ? `⚡${premonitionCount}`
                    : `${focusedIds.length}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS}`}
                </span>
              </button>
            )}
            {showAcademyAndFa && (
              <button
                type="button"
                onClick={() => setRightTab('academy')}
                className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  rightTab === 'academy'
                    ? hasAcademyBreakthrough
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                      : 'border-transparent bg-hover text-emerald-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <GraduationCap
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasAcademyBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                />
                아카데미
                <span
                  className={`rounded px-1.5 py-px text-[10px] font-black tabular-nums ${
                    hasAcademyBreakthrough
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'bg-emerald-500/18 text-emerald-200'
                  }`}
                >
                  {hasAcademyBreakthrough
                    ? `★${academyYouth.length}`
                    : `${academyYouth.length}/${ACADEMY_MAX_SLOTS}`}
                </span>
              </button>
            )}
            {state.season && (
              <button
                id="squad-growth-tab-btn"
                type="button"
                onClick={() => setRightTab('growth')}
                className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  rightTab === 'growth'
                    ? 'border-transparent bg-hover text-sky-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                성장 기록
                {growth.newCount > 0 && rightTab !== 'growth' && (
                  <span className="rounded bg-sky-500/20 px-1.5 py-px text-[10px] font-black text-sky-200 tabular-nums">
                    {growth.newCount > 99 ? '99+' : growth.newCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setRightTab('stats')}
              className={`inline-flex min-h-9 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                rightTab === 'stats'
                  ? 'border-transparent bg-hover text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              목록·기록
              <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                ({rows.length})
              </span>
            </button>
          </div>

          {rightTab === 'stats' && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400 whitespace-nowrap">
              <ArrowUpDown className="w-3 h-3" />
              정렬: {SORT_KEY_LABEL[sortBy]}
            </span>
          )}
        </div>

        <div key={rightTab} data-swipe-body className={TAB_SLIDE_CLASS[rightTabDir]}>
        {rightTab === 'tactics' ? (
          <div className="space-y-2.5">
          <TeamStylePanel
            tactic={state.defaultTactic}
            tweaks={state.teamStyle}
            starters={state.starters}
            locked={editLocked}
            onSetAxis={setTeamStyleAxis}
            onReset={resetTeamStyle}
          />
          <PlayerTacticsPanel
            playerTactics={state.playerTactics}
            starters={state.starters}
            pitchBench={state.bench}
            formation={state.formation}
            activeTactic={activeTactic}
            managerTraitId={state.manager.traitId}
            roleFamiliarity={state.season?.roleFamiliarity}
            locked={editLocked}
            nextOpponent={nextOpponent}
            externalPickerPlayerId={externalPickerPlayerId}
            onClearExternalPicker={() => setExternalPickerPlayerId(null)}
            focusedPlayerIds={focusedIds}
            onSetPlayerIndividualRole={setPlayerIndividualRole}
            onSetFocalPoint={setFocalPoint}
            onSetSetPieceTaker={setSetPieceTaker}
            onSetSubstitutionPolicy={setSubstitutionPolicy}
            onResetPlayerTactics={resetPlayerTactics}
          />
          </div>
        ) : rightTab === 'effects' ? (
          <ManagerTacticsEffectsGuide
            traitId={state.manager.traitId}
            staffCoachId={state.season?.staffCoach?.hiredCoachId ?? null}
            tactic={state.defaultTactic}
            opponentTactic={nextOpponent?.opponent.defaultTactic ?? null}
            roles={(state.playerTactics?.individualRoles ?? []).flatMap((r) => {
              const p = [...state.starters, ...state.bench].find((x) => x?.id === r.playerId);
              return p ? [{ playerName: p.name, roleId: r.roleId }] : [];
            })}
          />
        ) : rightTab === 'academy' && showAcademyAndFa ? (
          <AcademyPanel
            clubName={state.userClub.name}
            academyYouth={academyYouth}
            academyGrowthEvents={academyGrowthEvents}
            starters={state.starters}
            bench={state.bench}
            editLocked={editLocked}
            onCallUpYouth={callUpAcademyYouth}
            onInspectPlayer={(player) => setInspected({ player })}
          />
        ) : rightTab === 'growth' && state.season ? (
          <SquadGrowthHistoryTab
            overview={growth.overview}
            starters={state.starters}
            playerTactics={state.playerTactics}
            focusedPlayerIds={focusedIds}
            awakeningPremonitions={premonitions}
            awakeningProgressByPlayerId={state.season.awakeningProgressByPlayerId ?? {}}
            academyGrowthEvents={academyGrowthEvents}
            onOpenTraining={() => setRightTab('training')}
            onInspectPlayer={(playerId) => {
              const found = rows.find((item) => item.player.id === playerId);
              if (found) {
                setInspected({
                  player: found.player,
                  slotSubPosition: found.slotSubPosition,
                });
              }
            }}
          />
        ) : rightTab === 'training' && state.season ? (
          <TrainingGroundTab
            starters={state.starters}
            bench={state.bench}
            formation={state.formation}
            chemistry={chemistry}
            managerTraitId={state.manager.traitId}
            managerName={state.manager.name}
            managerAvatar={state.manager.avatar}
            userClub={state.userClub}
            staffCoachId={state.season.staffCoach?.hiredCoachId ?? null}
            focusedPlayerIds={focusedIds}
            awakeningProgressByPlayerId={
              state.season.awakeningProgressByPlayerId ?? {}
            }
            awakeningPremonitions={premonitions}
            awakenedPlayers={state.season.awakenedPlayers ?? {}}
            allPlayerStats={allStats}
            currentSeasonNumber={
              state.season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1
            }
            isStoryMode={Boolean(state.storyMode)}
            storyFocusPlayerIds={state.season.storyFocusPlayerIds}
            missionKeyPlayerIds={state.storyMode?.missionKeyPlayerIds}
            academyYouthCount={showAcademyAndFa ? academyYouth.length : undefined}
            hasAcademyBreakthrough={hasAcademyBreakthrough}
            onOpenAcademyTab={
              showAcademyAndFa ? () => setRightTab('academy') : undefined
            }
            editLocked={editLocked}
            onToggleFocusedPlayer={toggleFocusedDevelopmentPlayer}
            onInspectPlayer={(playerId) => {
              const found = rows.find((item) => item.player.id === playerId);
              if (found) {
                setInspected({
                  player: found.player,
                  slotSubPosition: found.slotSubPosition,
                });
              }
            }}
          />
        ) : (
        <SwipeTable className="rounded-md bg-canvas">
          <table className="w-full text-left text-xs tabular-nums whitespace-nowrap">
            <thead>
              <tr className="border-b border-line text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-3">선수</th>
                <th className="py-2.5 px-2 text-center">주포지션</th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('ovr')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'ovr' ? 'text-white' : ''}`}>
                    OVR
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-center">
                  <button type="button" onClick={() => setSortBy('rating')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-emerald-300 ${sortBy === 'rating' ? 'text-white' : ''}`}>
                    평점
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('goals')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'goals' ? 'text-white' : ''}`}>
                    득점
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('assists')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'assists' ? 'text-white' : ''}`}>
                    도움
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('apps')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'apps' ? 'text-white' : ''}`}>
                    출전(선발/교체)
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">출전시간</th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('xg')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'xg' ? 'text-white' : ''}`}>
                    xG
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('cs')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'cs' ? 'text-white' : ''}`}>
                    CS
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortBy('mom')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortBy === 'mom' ? 'text-white' : ''}`}>
                    MOM
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">스태미나</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const tier = getCardTier(r.player);
                const sta = r.player.stamina ?? 82;
                const cond = state.season?.playerConditions?.[r.player.id];
                const injured = isPlayerActivelyInjured(cond);
                const mTier = cond ? getMoraleTier(cond.morale) : 'normal';
                const isFocused = focusedIds.includes(r.player.id);
                const canFocus =
                  Boolean(state.season) &&
                  isEligibleForFocusedDevelopment(
                    r.player,
                    state.season?.awakenedPlayers,
                  );
                const hasPremonition = Boolean(premonitions[r.player.id]);
                const adaptRem = adaptationMatches[r.player.id] ?? 0;
                const fit = r.slotSubPosition
                  ? evaluatePositionFit(
                      r.player,
                      r.slotSubPosition,
                      state.manager.traitId,
                    )
                  : null;
                const slotSyn = Object.values(chemistry.slotSynergies).find(
                  (s) => s.playerId === r.player.id,
                );
                const synBonus = slotSyn?.totalBonus ?? 0;
                const ovrBr = computeFullPlayerOvrBreakdown({
                  baseOvr: r.player.ovr,
                  positionPenalty: fit?.penalty ?? 0,
                  synergyBonus: synBonus,
                  adaptationPenalty: slotSyn?.adaptationPenalty ?? 0,
                  condition: cond ?? null,
                });
                return (
                  <tr
                    key={r.player.id}
                    className="transition-colors duration-150 hover:bg-slate-400/5"
                  >
                    <td className="py-2 px-3 max-sm:w-36 max-sm:min-w-36 max-sm:max-w-36 max-sm:px-2 max-sm:whitespace-normal break-keep">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CountryFlagSvg
                          code={r.player.nationalityCode}
                          nationality={r.player.nationality}
                          size="xs"
                        />
                        <PlayerNameButton
                          onClick={() =>
                            setInspected({
                              player: r.player,
                              slotSubPosition: r.slotSubPosition,
                            })
                          }
                          className="font-bold text-slate-100"
                        >
                          {r.player.name}
                        </PlayerNameButton>
                        {tier === 'legend' && (
                          <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                        {tier === 'superstar' && (
                          <Diamond className="w-3 h-3 text-cyan-300 shrink-0" />
                        )}
                        {hasPremonition && (
                          <span className="rounded border border-violet-400/60 bg-violet-500/25 px-1.5 py-px text-[10px] font-black text-violet-100 whitespace-nowrap">
                            ⚡꿈틀
                          </span>
                        )}
                        {adaptRem > 0 && (
                          <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-200 whitespace-nowrap">
                            적응 {adaptRem}경기
                          </span>
                        )}
                        {canFocus && !editLocked && (
                          <button
                            type="button"
                            disabled={
                              !isFocused &&
                              focusedIds.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS
                            }
                            onClick={() => toggleFocusedDevelopmentPlayer(r.player.id)}
                            className={`relative min-h-8 rounded border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors duration-150 ${
                              isFocused
                                ? 'border-teal-400/60 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25 cursor-pointer'
                                : focusedIds.length < MAX_FOCUSED_DEVELOPMENT_PLAYERS
                                  ? 'border-line-strong text-slate-400 hover:border-teal-400/50 hover:bg-hover hover:text-teal-200 cursor-pointer'
                                  : 'border-line text-slate-600 cursor-not-allowed'
                            }`}
                            title={
                              isFocused
                                ? '집중 육성 해제'
                                : '집중 육성 지정 (OVR 89 이하 최대 2명 · 85~89는 성장 느림)'
                            }
                          >
                            {isFocused ? '✓ 육성' : '+ 육성'}
                          </button>
                        )}
                        <SuspensionChip condition={cond} />
                        <FatigueChip condition={cond} />
                        {injured && cond?.injury && (
                          <span
                            title={getInjuryTooltip(cond.injury)}
                            className="inline-flex items-center gap-0.5 rounded border border-rose-400/40 bg-rose-500/15 px-1 py-0.5 text-[10px] font-bold text-rose-200"
                          >
                            <PixelStatusIcon variant="injury" size={11} />
                            {cond.injury.matchesRemaining}경기
                          </span>
                        )}
                        {mTier === 'ecstatic' && (
                          <PixelStatusIcon
                            variant="morale_high"
                            size={12}
                            title={`사기 ${getMoraleLabel(cond!.morale)} (OVR +2)`}
                          />
                        )}
                        {mTier === 'frozen' && (
                          <PixelStatusIcon
                            variant="morale_low"
                            size={12}
                            title={`사기 ${getMoraleLabel(cond!.morale)} (OVR -2)`}
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {r.label} · {r.player.club}
                      </span>
                    </td>
                    <td className="py-2 px-2 max-sm:min-w-16 max-sm:max-w-16 max-sm:px-1 max-sm:whitespace-normal text-center text-[11px] font-semibold text-slate-300">
                      {formatMainPositions(r.player)}
                    </td>
                    <td
                      className="py-2 px-2 text-center"
                      title={ovrBr.summaryLine}
                    >
                      <div className="inline-flex flex-wrap items-center justify-center gap-1">
                        <span
                          className={`font-display text-sm font-bold ${
                            ovrBr.injuryPenalty < 0
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {r.player.ovr}
                        </span>
                        {synBonus > 0 && (
                          <span className="rounded border border-emerald-400/45 bg-emerald-500/15 px-1 py-px text-[10px] font-black text-emerald-300">
                            +{synBonus}
                          </span>
                        )}
                        {ovrBr.moraleBonus !== 0 && (
                          <span
                            className={`rounded border px-1 py-px text-[10px] font-black ${
                              ovrBr.moraleBonus > 0
                                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                                : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                            }`}
                          >
                            {ovrBr.moraleBonus > 0
                              ? `+${ovrBr.moraleBonus}`
                              : ovrBr.moraleBonus}
                          </span>
                        )}
                        {ovrBr.injuryPenalty < 0 && (
                          <span className="rounded border border-rose-400/50 bg-rose-500/20 px-1 py-px text-[10px] font-black text-rose-200">
                            {ovrBr.isUnavailableInjured
                              ? '결장'
                              : ovrBr.injuryPenalty}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 text-center font-display text-sm font-bold text-emerald-300">
                      {r.apps > 0 ? r.avgRating.toFixed(2) : '-'}
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-white">
                      {r.goals}
                    </td>
                    <td className="py-2 px-2 text-center font-semibold text-sky-300">
                      {r.assists}
                    </td>
                    <td className="py-2 px-2 text-center text-slate-300">
                      <strong className="text-white">{r.apps}</strong>{' '}
                      <span className="text-[10px] text-slate-500">
                        ({r.starts}/{r.subs})
                      </span>
                    </td>
                    <td className="py-2 px-2 text-center text-slate-300">
                      {r.mins.toLocaleString()}분
                    </td>
                    <td className="py-2 px-2 text-center text-slate-400">
                      {r.xg.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-center text-slate-300">
                      {r.player.position === 'GK' || r.player.position === 'DF'
                        ? r.cs
                        : '-'}
                    </td>
                    <td className="py-2 px-2 text-center font-bold text-amber-300">
                      {r.mom}
                    </td>
                    <td
                      className={`py-2 px-2 text-center font-bold ${
                        sta >= 92
                          ? 'text-emerald-300'
                          : sta <= 75
                            ? 'text-amber-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {sta}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SwipeTable>
        )}
        </div>
      </div>

      <PlayerDetailModal
        player={inspected?.player ?? null}
        slotSubPosition={inspected?.slotSubPosition}
        slotSynergy={
          inspected?.player
            ? Object.values(chemistry.slotSynergies).find(
                (s) => s.playerId === inspected.player.id,
              ) ?? null
            : null
        }
        managerTraitId={state.manager.traitId}
        seasonStats={
          inspected
            ? allStats[inspected.player.id] ??
              allStats[`user::${inspected.player.id}`] ??
              null
            : null
        }
        competitionStats={
          inspected
            ? buildPlayerCompetitionBreakdown(inspected.player.id, state.season)
            : null
        }
        comparePool={[...state.starters, ...state.bench].filter((p): p is Player => p !== null)}
        onSwapWithPlayer={
          editLocked
            ? undefined
            : (otherId) => {
                const me = inspected?.player;
                if (!me) return;
                const locate = (id: string): SlotRef | null => {
                  const si = state.starters.findIndex((p) => p?.id === id);
                  if (si >= 0) return { area: 'starter', index: si };
                  const bi = state.bench.findIndex((p) => p?.id === id);
                  return bi >= 0 ? { area: 'bench', index: bi } : null;
                };
                const from = locate(me.id);
                const to = locate(otherId);
                if (!from || !to) return;
                swapSquadPositions(from, to);
                setInspected({
                  player: me,
                  slotSubPosition: to.area === 'starter' ? formationSlots[to.index]?.subPosition : undefined,
                });
              }
        }
        onClose={() => setInspected(null)}
      />

      {faModalOpen && showAcademyAndFa && (
        <FreeAgentMarketModal
          onClose={() => setFaModalOpen(false)}
          editLocked={editLocked}
        />
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-lg border border-line bg-panel p-3 sm:p-5">
        {content}
      </div>
    );
  }

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <ModalBodyLock />
      <div className="modal-panel flex w-full max-w-6xl max-h-[90dvh] flex-col overflow-hidden">
        <div className="modal-header shrink-0">
          <h2 className="modal-title">
            스쿼드 · 전술
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="modal-close"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5">{content}</div>
      </div>
    </div>
  );
}
