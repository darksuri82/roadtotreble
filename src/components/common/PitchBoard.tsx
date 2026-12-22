import { Diamond, Flame, Info } from 'lucide-react';
import { memo, useState } from 'react';
import { BENCH_SLOTS, FORMATIONS, formatFormationShort } from '../../data/formations';
import { evaluateManagerPlayerSynergy } from '../../data/managerTraits';
import {
  ELITE_PAIR_MIN_OVR,
  getChemistryLinkDisplayLines,
  TEAM_CHEMISTRY_NEUTRAL_SCORE,
  TEAM_CHEMISTRY_ORG_BONUS_CAP,
} from '../../engine/chemistryEngine';
import {
  computeFullPlayerOvrBreakdown,
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
} from '../../engine/conditionEngine';
import type { MarketEdgeLinkDiff } from '../../engine/marketPreviewEngine';
import {
  evaluatePositionFit,
  formatMainPositions,
} from '../../engine/positionEngine';
import { useGame } from '../../store/GameContext';
import type { PlayerConditionMap } from '../../types/condition';
import type {
  ChemistryResult,
  FormationId,
  ManagerTraitId,
  PitchChemistryLineType,
} from '../../types/game';
import type { TacticId } from '../../types/league';
import {
  formatPlayerRecordName,
  getCardTier,
  getClassicEra,
  getClassicEraMeta,
} from '../../types/player';
import type { Player, SubPosition } from '../../types/player';
import {
  isDefensiveFocalMode,
  PLAYER_ROLE_DEFINITIONS,
  type PlayerRoleId,
  type PlayerTacticsConfig,
} from '../../types/tactics';
import { formatSignedDelta1 } from '../../utils/numberFormat';
import {
  ROLE_CHIP_SHORT_LABELS,
  ROLE_PITCH_CHIP_CLS,
} from '../tactics/playerTacticsUiMeta';
import { FatigueChip } from './FatigueChip';
import { CountryFlagSvg } from './CountryFlagSvg';
import { InfoHelpButton } from './InfoHelpButton';
import { ManagerFitBadge } from './ManagerFitBadge';
import { PixelStatusIcon } from './PixelStatusIcon';
import { formatPitchPlayerShortName } from '../../utils/playerShortName';
import { StaffCoachBadge } from './StaffCoachBadge';

export interface SlotRef {
  area: 'starter' | 'bench';
  index: number;
}

interface PitchBoardProps {
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  chemistry: ChemistryResult;
  managerTraitId?: ManagerTraitId | null;
  /** Optional hired staff coach override; defaults to current season's hired coach */
  staffCoachId?: import('../../types/game').StaffCoachId | null;
  /** Show compact Staff Coach badge under the pitch header when hired (defaults to true) */
  showStaffCoachBadge?: boolean;
  /** Current team tactic used to evaluate manager tactic synergy accurately */
  tactic?: TacticId;
  /** Optional baseline starters (before draft candidate preview) for live delta feedback */
  baselineStarters?: (Player | null)[] | null;
  /** Show compact Manager Fit n/11 strip under the pitch header (defaults to true when managerTraitId is provided) */
  showManagerFitStrip?: boolean;
  activeSlot?: SlotRef | null;
  selectedSlot?: SlotRef | null;
  /** Optional multi-select slot keys ("starter:0", "bench:2") used in Transfer Market package picker */
  selectedSlotKeys?: Set<string>;
  /** Highlight accent for selected slots (defaults to 'emerald'; 'rose' for outgoing trade picks) */
  selectedTone?: 'emerald' | 'rose';
  /** Optional compact metadata rendered under each player's name (e.g. trade value & partner need icon) */
  slotExtraMeta?: (
    area: 'starter' | 'bench',
    index: number,
    player: Player,
  ) => React.ReactNode;
  previewSlot?: SlotRef | null;
  /** Optional multi-slot virtual swap preview keys ("starter:9", "bench:1") used in Transfer Market */
  previewSlotKeys?: Set<string>;
  /** Optional edge-level added/maintained/removed synergy line diff for Transfer & FA virtual preview */
  previewLinkDiffs?: readonly MarketEdgeLinkDiff[];
  /** Badge label shown on virtual preview slot (defaults to '미리보기'; 'IN' for transfer/FA preview) */
  previewBadgeLabel?: string;
  /** Hide the top formation/chemistry bar when parent renders its own compact header */
  hideTopHeader?: boolean;
  staminaByPlayerId?: Record<string, number>;
  conditionByPlayerId?: PlayerConditionMap;
  highlightedPlayerIds?: Set<string>;
  /** Optional Story Mode mission-key players highlighted with amber ★ 미션 badge (never red injury badge) */
  missionHighlightPlayerIds?: Set<string>;
  /** v10.3.0: Optional focused development, premonition, and adaptation overrides (defaults to active season) */
  focusedPlayerIds?: string[];
  premonitionPlayerIds?: string[];
  adaptationMatches?: Record<string, number>;
  /** Optional player-centric tactics config override (isolated from GameContext when isolateFromGameContext is true) */
  playerTactics?: PlayerTacticsConfig | null;
  /** Optional click handler when a starter's compact role chip on the pitch is clicked */
  onStarterRoleChipClick?: (
    player: Player,
    slotIndex: number,
    subPosition: SubPosition,
  ) => void;
  /** When true (e.g. multiplayer / opponent view), never fall back to single-player GameContext season state */
  isolateFromGameContext?: boolean;
  disabledBenchIds?: Set<string>;
  onSlotClick?: (area: 'starter' | 'bench', index: number) => void;
  onSlotSwap?: (from: SlotRef, to: SlotRef) => void;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
  showBench?: boolean;
  /** Only true during draft pick phase to show target position hints on empty bench slots */
  draftBenchHints?: boolean;
  showChemBreakdown?: boolean;
  showChemLegend?: boolean;
  compact?: boolean;
  /** Fit-to-View market preview mode: normalizes ST~GK safe-zone coordinates, slims nodes & sleek 1.5~2px synergy lines */
  fitToView?: boolean;
  headerLabel?: string;
  headerRight?: React.ReactNode;
}

function getStaminaBarBg(pct: number): string {
  if (pct >= 70) return 'bg-emerald-400';
  if (pct >= 55) return 'bg-yellow-400';
  if (pct >= 40) return 'bg-orange-400';
  return 'bg-rose-500';
}

function getStaminaNumCls(pct: number): string {
  if (pct >= 70) return 'text-emerald-300';
  if (pct >= 55) return 'text-yellow-300';
  if (pct >= 40) return 'text-orange-300';
  return 'text-rose-400';
}

const LINE_COLORS: Record<PitchChemistryLineType, string> = {
  club: '#10b981', // Vivid Emerald: Same Club / Former Clubs
  homegrown: '#F1F5F9', // Luminous Platinum Silver-White: Homegrown Bond (성골 유대)
  nation: '#38bdf8', // Vivid Sky Blue: Same Nationality
  style: '#f59e0b', // Vivid Gold: Complementary Playstyle Synergy
  elite: '#c084fc', // Vivid Violet: Elite Pair (86+ ↔ 86+)
};

const HOMEGROWN_BOND_TITLE =
  '성골 유대(백금선): 성골 유스와 아카데미 동기, 베테랑 멘토(29세 이상 · OVR 86+), 감독 궁합이 함께 맞는 선수 사이에 이어집니다.';

const NAME_SUFFIX_KEEP_FIRST = new Set([
  '주니오르',
  '주니어',
  '필류',
  '네투',
  '시니어',
]);

function formatPitchDisplayName(name: string, compact: boolean): string {
  const trimmed = name.trim();
  const limit = compact ? 7 : 8;
  if (trimmed.length <= limit) return trimmed;
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (NAME_SUFFIX_KEEP_FIRST.has(last)) {
      return parts[0];
    }
    if (last.length >= 2 && last.length <= limit + 1) {
      return last;
    }
  }
  return trimmed;
}

export const PitchBoard = memo(function PitchBoard({
  formation,
  starters,
  bench,
  chemistry,
  managerTraitId = null,
  staffCoachId: staffCoachProp,
  showStaffCoachBadge = true,
  tactic,
  baselineStarters = null,
  showManagerFitStrip = true,
  activeSlot = null,
  selectedSlot = null,
  selectedSlotKeys,
  selectedTone = 'emerald',
  slotExtraMeta,
  previewSlot = null,
  previewSlotKeys,
  previewLinkDiffs,
  previewBadgeLabel = '미리보기',
  hideTopHeader = false,
  staminaByPlayerId,
  conditionByPlayerId: conditionProp,
  highlightedPlayerIds,
  missionHighlightPlayerIds,
  focusedPlayerIds: focusedProp,
  premonitionPlayerIds: premonitionProp,
  adaptationMatches: adaptationProp,
  playerTactics: playerTacticsProp,
  onStarterRoleChipClick,
  isolateFromGameContext = false,
  disabledBenchIds,
  onSlotClick,
  onSlotSwap,
  onInspectPlayer,
  showBench = true,
  draftBenchHints = false,
  showChemBreakdown = true,
  showChemLegend = true,
  compact = false,
  fitToView = false,
  headerLabel,
  headerRight,
}: PitchBoardProps) {
  const { state: gameState } = useGame();
  const conditionByPlayerId = isolateFromGameContext
    ? conditionProp
    : (conditionProp ?? gameState.season?.playerConditions);
  const effectiveStaffCoachId =
    staffCoachProp !== undefined
      ? staffCoachProp
      : isolateFromGameContext
        ? null
        : (gameState.season?.staffCoach?.hiredCoachId ?? null);
  const effectiveTactic: TacticId =
    tactic ??
    (isolateFromGameContext
      ? 'balanced'
      : (gameState.season?.nextMatchTactic ??
        gameState.season?.defaultTactic ??
        gameState.defaultTactic));
  const focusedIdSet = new Set(
    focusedProp ??
      (isolateFromGameContext
        ? []
        : (gameState.season?.focusedDevelopmentPlayerIds ?? [])),
  );
  const premonitionIdSet = new Set(
    premonitionProp ??
      (isolateFromGameContext
        ? []
        : Object.keys(gameState.season?.awakeningPremonitions ?? {})),
  );
  const adaptationMap =
    adaptationProp ??
    (isolateFromGameContext
      ? {}
      : (gameState.season?.playerAdaptationMatches ?? {}));
  const potmHotStreakById = new Map<string, number>(
    isolateFromGameContext
      ? []
      : (gameState.season?.monthlyAwards?.activeHotStreaks ?? [])
          .filter((h) => h.matchesRemaining > 0)
          .map((h) => [h.playerId, h.matchesRemaining]),
  );
  const effectivePlayerTactics =
    playerTacticsProp !== undefined
      ? playerTacticsProp
      : isolateFromGameContext
        ? null
        : (gameState.playerTactics ?? null);
  const roleByPlayerId = new Map<string, PlayerRoleId>(
    (effectivePlayerTactics?.individualRoles ?? []).map((r) => [
      r.playerId,
      r.roleId,
    ]),
  );
  const focalPlayerId = effectivePlayerTactics?.focalPoint?.playerId ?? null;
  const focalIsDefensive = isDefensiveFocalMode(effectivePlayerTactics?.focalPoint?.mode);
  const config = FORMATIONS[formation];
  const [draggingFrom, setDraggingFrom] = useState<SlotRef | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<SlotRef | null>(null);
  const [hoveredStarterIdx, setHoveredStarterIdx] = useState<number | null>(
    null,
  );
  const [suppressedHoverIdx, setSuppressedHoverIdx] = useState<number | null>(
    null,
  );

  const activeHoveredStarterIdx =
    hoveredStarterIdx !== null && hoveredStarterIdx !== suppressedHoverIdx
      ? hoveredStarterIdx
      : null;

  const focusedStarterIdx =
    activeHoveredStarterIdx ??
    (selectedSlot?.area === 'starter' ? selectedSlot.index : null);

  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const canDrag = Boolean(onSlotSwap && !isCoarsePointer);

  const handleSlotActivate = (area: 'starter' | 'bench', index: number) => {
    const isDeselectingSameStarter =
      area === 'starter' &&
      ((selectedSlot?.area === 'starter' && selectedSlot.index === index) ||
        Boolean(selectedSlotKeys?.has(`starter:${index}`)));
    const isCompletingSwap = selectedSlot !== null;

    if (isDeselectingSameStarter || isCompletingSwap) {
      setHoveredStarterIdx(null);
      if (area === 'starter') {
        setSuppressedHoverIdx(index);
      }
    }
    onSlotClick?.(area, index);
  };

  const handleDragStart = (
    e: React.DragEvent,
    area: 'starter' | 'bench',
    index: number,
  ) => {
    if (!canDrag) return;
    setDraggingFrom({ area, index });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${area}:${index}`);
  };

  const handleDragOver = (
    e: React.DragEvent,
    area: 'starter' | 'bench',
    index: number,
  ) => {
    if (!canDrag || !draggingFrom) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSlot?.area !== area || dragOverSlot?.index !== index) {
      setDragOverSlot({ area, index });
    }
  };

  const handleDrop = (
    e: React.DragEvent,
    area: 'starter' | 'bench',
    index: number,
  ) => {
    if (!canDrag || !onSlotSwap) return;
    e.preventDefault();
    const from = draggingFrom;
    setDraggingFrom(null);
    setDragOverSlot(null);
    if (from && (from.area !== area || from.index !== index)) {
      onSlotSwap(from, { area, index });
    }
  };

  const handleDragEnd = () => {
    setDraggingFrom(null);
    setDragOverSlot(null);
  };

  const selectedPlayer =
    selectedSlot?.area === 'starter'
      ? starters[selectedSlot.index] ?? null
      : selectedSlot?.area === 'bench'
        ? bench[selectedSlot.index] ?? null
        : null;
  const selectedSubPos =
    selectedSlot?.area === 'starter'
      ? config.slots[selectedSlot.index]?.subPosition
      : undefined;

  const selectedSlotSynergy =
    selectedSlot?.area === 'starter'
      ? (chemistry.slotSynergies?.[selectedSlot.index] ?? null)
      : null;
  const selectedFit =
    selectedPlayer && selectedSubPos
      ? evaluatePositionFit(
          selectedPlayer,
          selectedSubPos,
          managerTraitId,
          config.slots[selectedSlot?.index ?? -1]?.alternateSubPositions,
        )
      : null;
  const selectedCond = selectedPlayer
    ? conditionByPlayerId?.[selectedPlayer.id]
    : undefined;
  const selectedOvrBr = selectedPlayer
    ? computeFullPlayerOvrBreakdown({
        baseOvr: selectedPlayer.ovr,
        positionPenalty: selectedFit?.penalty ?? 0,
        playerSynergyBonus: selectedSlotSynergy?.neighborBonus ?? 0,
        managerBonus: selectedSlotSynergy?.managerBonus ?? 0,
        adaptationPenalty: selectedSlotSynergy?.adaptationPenalty ?? 0,
        condition: selectedCond ?? null,
      })
    : null;

  const totalChemLines =
    chemistry.breakdown.totalLines ??
    chemistry.breakdown.club +
      (chemistry.breakdown.homegrown ?? 0) +
      chemistry.breakdown.nation +
      chemistry.breakdown.tacticStyle +
      chemistry.breakdown.roleBalance;

  const formationShort = formatFormationShort(formation);

  // In fitToView mode, normalize formation coordinates into a guaranteed ST~GK safe zone
  // (y: 12.5%~87.5%, x: 13.5%~86.5%) so top ST badges and bottom GK labels never clip by even 1px.
  // Display only: with three at the back the middle centre-back stands in the keeper's lane, so his
  // card is drawn a little higher and the two cards never overlap on a phone (formation data unchanged).
  const lifted = (slot: { x: number; y: number; position?: string }) =>
    slot.position === 'DF' && Math.abs(slot.x - 50) < 10 && slot.y >= 72 ? slot.y - 5 : slot.y;
  const resolveSlotCoords = (slot: { x: number; y: number; position?: string }) => {
    if (!fitToView) return { x: slot.x, y: lifted(slot) };
    const clampedY = Math.max(14, Math.min(90, lifted(slot)));
    const clampedX = Math.max(12, Math.min(88, slot.x));
    return {
      x: 13.5 + ((clampedX - 12) / 76) * 73,
      y: 12.5 + ((clampedY - 14) / 76) * 75,
    };
  };

  return (
    <div
      className={
        fitToView
          ? 'flex w-full flex-col items-center'
          : 'flex flex-col gap-1.5'
      }
      data-no-swipe="true"
    >
      {/* Dedicated Top Info Header (outside pitch so ST card & crown NEVER overlap formation/chemistry badges) */}
      {!hideTopHeader && (
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1 text-[11px] min-h-[22px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {headerLabel && (
            <span className="truncate font-bold text-slate-200">
              {headerLabel}
            </span>
          )}
          <span className="hud-chip font-display shrink-0">
            {formationShort}
          </span>
          <span className="hud-chip shrink-0 tabular-nums">
            케미 {chemistry.total} ({formatSignedDelta1(chemistry.chemistryOvrBonus, '0.0')})
          </span>
          <InfoHelpButton
            title={`팀 케미 ${chemistry.total} · 연결선 내역`}
            align="left"
            size="xs"
            guideTab="squad"
            guideSection="guide-squad-chemistry"
          >
            <div className="space-y-2 text-[11px] text-slate-300 tabular-nums">
              <div className="grid grid-cols-5 gap-1 text-center text-[10px]">
                <div className="rounded bg-panel/90 py-1 px-1">
                  <div className="text-emerald-400">구단</div>
                  <div className="font-bold text-white">{chemistry.breakdown.club}선</div>
                </div>
                <div className="rounded bg-panel/90 py-1 px-1">
                  <div className="text-slate-100">성골</div>
                  <div className="font-bold text-white">
                    {chemistry.breakdown.homegrown ?? 0}선
                  </div>
                </div>
                <div className="rounded bg-panel/90 py-1 px-1">
                  <div className="text-sky-400">국적</div>
                  <div className="font-bold text-white">{chemistry.breakdown.nation}선</div>
                </div>
                <div className="rounded bg-panel/90 py-1 px-1">
                  <div className="text-amber-400">스타일</div>
                  <div className="font-bold text-white">{chemistry.breakdown.tacticStyle}선</div>
                </div>
                <div className="rounded bg-panel/90 py-1 px-1">
                  <div className="text-purple-400">{ELITE_PAIR_MIN_OVR}+</div>
                  <div className="font-bold text-white">{chemistry.breakdown.roleBalance}선</div>
                </div>
              </div>
              <ul className="space-y-1 text-[10.5px] text-slate-300 leading-relaxed">
                <li>
                  • 총 <strong className="text-emerald-300">{totalChemLines}선</strong> → 팀 케미{' '}
                  <strong className="text-white">{chemistry.total}</strong> (
                  <strong className="text-emerald-300">
                    {formatSignedDelta1(chemistry.chemistryOvrBonus, '0.0')}
                  </strong>
                  )
                </li>
                <li>
                  • 개인 시너지와 겹치는 몫을 빼고 팀 전력에 최대 +{TEAM_CHEMISTRY_ORG_BONUS_CAP}. 케미가{' '}
                  {TEAM_CHEMISTRY_NEUTRAL_SCORE}점 아래면 그만큼 깎입니다.
                </li>
                <li>
                  • <strong className="text-slate-100">성골 유대(백금선)</strong>: 성골 유스 옆에 아카데미 동기나 베테랑 멘토(29세 이상 · OVR 86+)가 서거나, 둘 다 감독 궁합이 맞으면 이어집니다.
                </li>
                <li>
                  • 개인 보너스: 연결 <strong className="text-emerald-300">2/4/8선 → +1/+2/+3</strong> + 감독 궁합{' '}
                  <strong className="text-amber-300">★+1</strong> (개인 최대 +4)
                </li>
              </ul>
            </div>
          </InfoHelpButton>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>
      )}

      {/* Compact Manager Compatibility & Hired Assistant Coach Strip */}
      {((managerTraitId && showManagerFitStrip) ||
        (showStaffCoachBadge && effectiveStaffCoachId)) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {managerTraitId && showManagerFitStrip && (
            <div className="min-w-0 flex-1">
              <ManagerFitBadge
                traitId={managerTraitId}
                starters={starters}
                baselineStarters={baselineStarters}
                tactic={effectiveTactic}
                formation={formation}
                variant="strip"
                align="left"
              />
            </div>
          )}
          {showStaffCoachBadge && effectiveStaffCoachId && (
            <StaffCoachBadge
              coachId={effectiveStaffCoachId}
              activeTactic={effectiveTactic}
              compact
            />
          )}
        </div>
      )}

      {/* Tap-safe Mobile Inspect Bar: appears only when a player is selected so tapping pitch cards NEVER opens detail modal by mistake.
          v12.76 its slot is kept on touch layouts whenever cards can be selected, so the pitch below never jumps under the finger */}
      {onSlotClick && !(selectedPlayer && selectedOvrBr) && (
        <div className="sm:hidden h-[46px]" aria-hidden="true" />
      )}
      {selectedPlayer && selectedOvrBr && (
        <div className="sm:hidden flex h-[46px] items-center justify-between gap-2 rounded-lg border border-line bg-panel px-2.5 py-1 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="rounded border border-emerald-500/40 bg-emerald-500/[0.07] px-1.5 py-px text-[10px] font-bold text-emerald-300 shrink-0 whitespace-nowrap">
              선택
            </span>
            <span className="truncate font-bold text-slate-100">
              {selectedPlayer.name}
            </span>
            <span className="font-mono text-[10px] font-bold text-amber-300/90 shrink-0 tabular-nums">
              {selectedOvrBr.finalEffectiveOvr}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <InfoHelpButton
              title={`${selectedPlayer.name} · 실효 OVR 내역`}
              label="내역"
              size="xs"
              align="right"
              guideTab="match"
              guideSection="guide-match-condition"
            >
              <div className="space-y-1 text-[10.5px] text-slate-300 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">기본 OVR</span>
                  <span className="font-bold text-white">{selectedOvrBr.baseOvr}</span>
                </div>
                {selectedOvrBr.positionPenalty < 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">포지션 ({selectedFit?.label})</span>
                    <span className="font-bold text-rose-300">{selectedOvrBr.positionPenalty}</span>
                  </div>
                )}
                {selectedSlotSynergy && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      연결 시너지 ({selectedSlotSynergy.lineCount ?? 0}선)
                    </span>
                    <span className="font-bold text-emerald-300">
                      +{selectedSlotSynergy.neighborBonus}
                    </span>
                  </div>
                )}
                {(selectedSlotSynergy?.managerBonus ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">★ 감독 궁합</span>
                    <span className="font-bold text-amber-300">+1</span>
                  </div>
                )}
                {selectedOvrBr.moraleBonus !== 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">사기</span>
                    <span
                      className={`font-bold ${selectedOvrBr.moraleBonus > 0 ? 'text-amber-300' : 'text-sky-300'}`}
                    >
                      {selectedOvrBr.moraleBonus > 0
                        ? `+${selectedOvrBr.moraleBonus}`
                        : selectedOvrBr.moraleBonus}
                    </span>
                  </div>
                )}
                {selectedOvrBr.injuryPenalty < 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">부상 · 회복</span>
                    <span className="font-bold text-rose-300">
                      {selectedOvrBr.isUnavailableInjured
                        ? '출전 불가'
                        : selectedOvrBr.injuryPenalty}
                    </span>
                  </div>
                )}
                {selectedOvrBr.fatiguePenalty < 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">피로</span>
                    <span className="font-bold text-orange-300">{selectedOvrBr.fatiguePenalty}</span>
                  </div>
                )}
                {selectedOvrBr.adaptationPenalty < 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">팀 적응 중</span>
                    <span className="font-bold text-orange-300">{selectedOvrBr.adaptationPenalty}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1 font-extrabold">
                  <span className="text-slate-200">실효 OVR</span>
                  <span className="text-white">{selectedOvrBr.finalEffectiveOvr}</span>
                </div>
              </div>
            </InfoHelpButton>
            {onInspectPlayer && (
              <button
                type="button"
                onClick={() => onInspectPlayer(selectedPlayer, selectedSubPos)}
                className="btn-ghost min-h-9 px-2 py-1 text-[11px] shrink-0 touch-manipulation"
              >
                <Info className="w-3 h-3" />
                상세
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Pitch Container */}
      <div
        onPointerLeave={() => {
          setHoveredStarterIdx(null);
          setSuppressedHoverIdx(null);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setHoveredStarterIdx(null);
            setSuppressedHoverIdx(null);
            if (selectedSlot && onSlotClick) {
              onSlotClick(selectedSlot.area, selectedSlot.index);
            }
          }
        }}
        className={`pitch-surface relative overflow-hidden rounded-lg border border-line touch-pan-y ${
          fitToView
            ? 'w-full max-w-[396px] aspect-[4/3.6]'
            : compact
              ? 'w-full aspect-[4/3.15] sm:aspect-[4/3.3]'
              : 'w-full aspect-[4/3.35] sm:aspect-[4/3.45]'
        }`}
      >
        {/* SVG Pitch Markings + Vivid Multi-Line Parallel Chemistry Links */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="1.5"
            fill="none"
            stroke="rgba(255,255,255,0.11)"
            strokeWidth={fitToView ? 1.0 : 0.5}
            vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
          />
          <line
            x1="4"
            y1="50"
            x2="96"
            y2="50"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth={fitToView ? 0.9 : 0.42}
            vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
          />
          <circle
            cx="50"
            cy="50"
            r="11"
            fill="none"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth={fitToView ? 0.9 : 0.42}
            vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
          />
          <rect
            x="24"
            y="4"
            width="52"
            height="15"
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={fitToView ? 0.9 : 0.42}
            vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
          />
          <rect
            x="24"
            y="81"
            width="52"
            height="15"
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={fitToView ? 0.9 : 0.42}
            vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
          />

          {previewLinkDiffs
            ? previewLinkDiffs.map((diff) => {
                const fromSlot = config.slots[diff.fromIndex];
                const toSlot = config.slots[diff.toIndex];
                if (!fromSlot || !toSlot) return null;
                const fromPos = resolveSlotCoords(fromSlot);
                const toPos = resolveSlotCoords(toSlot);

                const isLinkFocused =
                  focusedStarterIdx !== null &&
                  (diff.fromIndex === focusedStarterIdx ||
                    diff.toIndex === focusedStarterIdx);
                const hasAnyFocus = focusedStarterIdx !== null;

                const segments: Array<{
                  kind: 'maintained' | 'added' | 'removed';
                  lineType: PitchChemistryLineType;
                }> = [
                  ...diff.maintainedLines.map((lt) => ({
                    kind: 'maintained' as const,
                    lineType: lt,
                  })),
                  ...diff.addedLines.map((lt) => ({
                    kind: 'added' as const,
                    lineType: lt,
                  })),
                  ...diff.removedLines.map((lt) => ({
                    kind: 'removed' as const,
                    lineType: lt,
                  })),
                ];

                if (segments.length === 0) {
                  return (
                    <line
                      key={`diff-${diff.fromIndex}-${diff.toIndex}-none`}
                      x1={fromPos.x}
                      y1={fromPos.y}
                      x2={toPos.x}
                      y2={toPos.y}
                      stroke="rgba(148, 163, 184, 0.14)"
                      strokeOpacity={hasAnyFocus ? (isLinkFocused ? 0.32 : 0.08) : 0.14}
                      strokeWidth={fitToView ? 1.0 : 0.42}
                      strokeDasharray={fitToView ? '3 4' : '2 3'}
                      strokeLinecap="round"
                      vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                    />
                  );
                }

                const dx = toPos.x - fromPos.x;
                const dy = toPos.y - fromPos.y;
                const len = Math.hypot(dx, dy) || 1;
                const nx = -dy / len;
                const ny = dx / len;
                const spacing = fitToView
                  ? segments.length >= 4
                    ? 0.62
                    : segments.length === 3
                      ? 0.76
                      : 0.9
                  : segments.length >= 4
                    ? 0.8
                    : segments.length === 3
                      ? 1.0
                      : 1.12;
                const centerOffset = ((segments.length - 1) * spacing) / 2;
                const baseWidth = fitToView
                  ? segments.length >= 4
                    ? 1.3
                    : segments.length === 3
                      ? 1.5
                      : 1.7
                  : segments.length >= 4
                    ? 0.6
                    : segments.length === 3
                      ? 0.7
                      : 0.82;

                return segments.map((seg, segIdx) => {
                  const offset = segIdx * spacing - centerOffset;
                  const x1 = fromPos.x + nx * offset;
                  const y1 = fromPos.y + ny * offset;
                  const x2 = toPos.x + nx * offset;
                  const y2 = toPos.y + ny * offset;

                  if (seg.kind === 'added') {
                    const isPlatinum = seg.lineType === 'homegrown';
                    const addedHaloColor = isPlatinum
                      ? '#E2E8F0'
                      : seg.lineType === 'style' || seg.lineType === 'elite'
                        ? '#fbbf24'
                        : '#34d399';
                    const addedCoreColor = isPlatinum
                      ? '#F8FAFC'
                      : addedHaloColor;
                    return (
                      <g key={`diff-add-${diff.fromIndex}-${diff.toIndex}-${seg.lineType}`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={addedHaloColor}
                          strokeOpacity={isPlatinum ? 0.36 : 0.2}
                          strokeWidth={
                            fitToView
                              ? baseWidth + (isPlatinum ? 1.2 : 1.0)
                              : baseWidth + (isPlatinum ? 0.48 : 0.34)
                          }
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={addedCoreColor}
                          strokeOpacity={isPlatinum ? 0.98 : 0.96}
                          strokeWidth={fitToView ? baseWidth + 0.2 : baseWidth + 0.08}
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                      </g>
                    );
                  }

                  if (seg.kind === 'removed') {
                    return (
                      <line
                        key={`diff-rem-${diff.fromIndex}-${diff.toIndex}-${seg.lineType}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#fb7185"
                        strokeOpacity={0.86}
                        strokeWidth={baseWidth * 0.9}
                        strokeDasharray={fitToView ? '4 4' : '2.0 2.1'}
                        strokeLinecap="round"
                        vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                      />
                    );
                  }

                  const keptStrokeWidth = hasAnyFocus
                    ? isLinkFocused
                      ? baseWidth + (fitToView ? 0.3 : 0.14)
                      : baseWidth * 0.82
                    : baseWidth;
                  if (seg.lineType === 'homegrown') {
                    return (
                      <g key={`diff-keep-${diff.fromIndex}-${diff.toIndex}-homegrown`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#E2E8F0"
                          strokeOpacity={hasAnyFocus ? (isLinkFocused ? 0.4 : 0.14) : 0.3}
                          strokeWidth={keptStrokeWidth + (fitToView ? 1.05 : 0.42)}
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={LINE_COLORS.homegrown}
                          strokeOpacity={hasAnyFocus ? (isLinkFocused ? 1 : 0.45) : 0.95}
                          strokeWidth={keptStrokeWidth}
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                      </g>
                    );
                  }

                  return (
                    <line
                      key={`diff-keep-${diff.fromIndex}-${diff.toIndex}-${seg.lineType}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={LINE_COLORS[seg.lineType]}
                      strokeOpacity={hasAnyFocus ? (isLinkFocused ? 0.96 : 0.36) : 0.84}
                      strokeWidth={keptStrokeWidth}
                      strokeLinecap="round"
                      vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                    />
                  );
                });
              })
            : chemistry.links.map((link) => {
                const fromSlot = config.slots[link.fromIndex];
                const toSlot = config.slots[link.toIndex];
                if (!fromSlot || !toSlot) return null;
                const fromPos = resolveSlotCoords(fromSlot);
                const toPos = resolveSlotCoords(toSlot);

                const isLinkFocused =
                  focusedStarterIdx !== null &&
                  (link.fromIndex === focusedStarterIdx ||
                    link.toIndex === focusedStarterIdx);
                const hasAnyFocus = focusedStarterIdx !== null;

                const activeLines = getChemistryLinkDisplayLines(link);

                if (activeLines.length === 0) {
                  return (
                    <line
                      key={`${link.fromIndex}-${link.toIndex}-none`}
                      x1={fromPos.x}
                      y1={fromPos.y}
                      x2={toPos.x}
                      y2={toPos.y}
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeOpacity={hasAnyFocus ? (isLinkFocused ? 0.35 : 0.08) : 0.16}
                      strokeWidth={fitToView ? 1.0 : 0.45}
                      strokeDasharray={fitToView ? '3 4' : '2 3'}
                      strokeLinecap="round"
                      vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                    />
                  );
                }

                // Compute perpendicular unit normal vector for crisp parallel offset lines
                const dx = toPos.x - fromPos.x;
                const dy = toPos.y - fromPos.y;
                const len = Math.hypot(dx, dy) || 1;
                const nx = -dy / len;
                const ny = dx / len;
                const spacing = fitToView
                  ? activeLines.length >= 4
                    ? 0.62
                    : activeLines.length === 3
                      ? 0.76
                      : 0.9
                  : activeLines.length >= 4
                    ? 0.8
                    : activeLines.length === 3
                      ? 1.0
                      : 1.12;
                const centerOffset = ((activeLines.length - 1) * spacing) / 2;
                const baseWidth = fitToView
                  ? activeLines.length >= 4
                    ? 1.3
                    : activeLines.length === 3
                      ? 1.5
                      : 1.7
                  : activeLines.length >= 4
                    ? 0.6
                    : activeLines.length === 3
                      ? 0.7
                      : 0.82;
                const strokeOpacity = hasAnyFocus
                  ? isLinkFocused
                    ? 1
                    : 0.38
                  : 0.88;
                const strokeWidth = hasAnyFocus
                  ? isLinkFocused
                    ? baseWidth + (fitToView ? 0.3 : 0.16)
                    : baseWidth * 0.82
                  : baseWidth;

                return activeLines.map((lineType, lineIdx) => {
                  const offset = lineIdx * spacing - centerOffset;
                  const x1 = fromPos.x + nx * offset;
                  const y1 = fromPos.y + ny * offset;
                  const x2 = toPos.x + nx * offset;
                  const y2 = toPos.y + ny * offset;

                  if (lineType === 'homegrown') {
                    return (
                      <g key={`${link.fromIndex}-${link.toIndex}-homegrown`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#E2E8F0"
                          strokeOpacity={hasAnyFocus ? (isLinkFocused ? 0.44 : 0.14) : 0.32}
                          strokeWidth={strokeWidth + (fitToView ? 1.1 : 0.44)}
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={LINE_COLORS.homegrown}
                          strokeOpacity={hasAnyFocus ? (isLinkFocused ? 1 : 0.48) : 0.96}
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                          vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                        />
                      </g>
                    );
                  }

                  return (
                    <line
                      key={`${link.fromIndex}-${link.toIndex}-${lineType}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={LINE_COLORS[lineType]}
                      strokeOpacity={strokeOpacity}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      vectorEffect={fitToView ? 'non-scaling-stroke' : undefined}
                    />
                  );
                });
              })}
        </svg>

        {/* 11 Starter Nodes */}
        {config.slots.map((slot) => {
          const slotPos = resolveSlotCoords(slot);
          const player = starters[slot.index];
          const isActive =
            activeSlot?.area === 'starter' && activeSlot.index === slot.index;
          const isPreview =
            (previewSlot?.area === 'starter' &&
              previewSlot.index === slot.index) ||
            Boolean(previewSlotKeys?.has(`starter:${slot.index}`));
          const isSelected =
            !isPreview &&
            ((selectedSlot?.area === 'starter' &&
              selectedSlot.index === slot.index) ||
              Boolean(selectedSlotKeys?.has(`starter:${slot.index}`)));
          const isDragOver =
            dragOverSlot?.area === 'starter' &&
            dragOverSlot.index === slot.index;
          const isHighlightedInjury = Boolean(
            player && highlightedPlayerIds?.has(player.id),
          );
          const isMissionKey = Boolean(
            player && !isHighlightedInjury && missionHighlightPlayerIds?.has(player.id),
          );
          const tier = player ? getCardTier(player) : null;
          const isLegend = tier === 'legend';
          const classicEra = player && isLegend ? getClassicEra(player) : null;
          const eraMeta = classicEra ? getClassicEraMeta(classicEra) : null;
          const isSuperstar = tier === 'superstar';
          const isWorldclass = tier === 'worldclass';

          const fit = player
            ? evaluatePositionFit(
                player,
                slot.subPosition,
                managerTraitId,
                slot.alternateSubPositions,
              )
            : null;
          const slotSyn = player ? chemistry.slotSynergies?.[slot.index] : undefined;
          const hasPenalty = Boolean(fit && fit.penalty < 0);
          const staminaPct =
            player && staminaByPlayerId !== undefined
              ? (staminaByPlayerId[player.id] ?? 100)
              : null;

          const penaltyTagCls =
            fit?.fit === 'secondary'
              ? 'border border-amber-400/45 bg-[#231a0d]/95 text-amber-200'
              : fit?.fit === 'out_of_pos'
                ? 'border border-rose-400/50 bg-[#271318]/95 text-rose-200'
                : 'border border-rose-500/60 bg-[#2b1117]/95 text-rose-200';

          const synTooltipText =
            slotSyn && slotSyn.reasons.length > 0
              ? ` · 시너지: ${slotSyn.reasons.join(', ')}`
              : '';
          const starterCond = player ? conditionByPlayerId?.[player.id] : undefined;
          const starterOvrBr = player
            ? computeFullPlayerOvrBreakdown({
                baseOvr: player.ovr,
                positionPenalty: fit?.penalty ?? 0,
                playerSynergyBonus: slotSyn?.neighborBonus ?? 0,
                managerBonus: slotSyn?.managerBonus ?? 0,
                adaptationPenalty: slotSyn?.adaptationPenalty ?? 0,
                condition: starterCond ?? null,
              })
            : null;

          return (
            <div
              key={slot.index}
              role="button"
              tabIndex={onSlotClick ? 0 : -1}
              draggable={Boolean(canDrag && player)}
              onPointerEnter={(e) => {
                if (
                  e.pointerType === 'mouse' &&
                  suppressedHoverIdx !== slot.index
                ) {
                  setHoveredStarterIdx(slot.index);
                }
              }}
              onPointerLeave={() => {
                setHoveredStarterIdx((prev) =>
                  prev === slot.index ? null : prev,
                );
                setSuppressedHoverIdx((prev) =>
                  prev === slot.index ? null : prev,
                );
              }}
              onDragStart={(e) => handleDragStart(e, 'starter', slot.index)}
              onDragOver={(e) => handleDragOver(e, 'starter', slot.index)}
              onDrop={(e) => handleDrop(e, 'starter', slot.index)}
              onDragEnd={handleDragEnd}
              onClick={(e) => {
                e.stopPropagation();
                handleSlotActivate('starter', slot.index);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSlotActivate('starter', slot.index);
                }
              }}
              onContextMenu={(e) => {
                if (player && onInspectPlayer) {
                  e.preventDefault();
                  onInspectPlayer(player, slot.subPosition);
                }
              }}
              style={{ left: `${slotPos.x}%`, top: `${slotPos.y}%` }}
              title={
                player && starterOvrBr
                  ? `${formatPlayerRecordName(player)} (${formatMainPositions(player)}) · ${player.club}\n[${starterOvrBr.summaryLine}]${synTooltipText}${staminaPct !== null ? ` · 체력 ${staminaPct}%` : ''}${onInspectPlayer ? '\n상세 정보: ⓘ 또는 우클릭' : ''}`
                  : `${slot.label} 빈자리`
              }
              className={`group absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center select-none touch-manipulation ${
                onSlotClick ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <div
                className={`relative flex flex-col items-center justify-center text-center shadow-md transition-colors ${
                  fitToView
                    ? 'rounded-md px-1 py-[2px] min-w-[48px] max-w-[70px]'
                    : compact
                      ? 'rounded-lg px-1 py-0.5 min-w-[50px] sm:min-w-[62px] max-w-[80px] sm:max-w-[90px]'
                      : 'rounded-lg px-1.5 py-0.5 min-w-[56px] sm:min-w-[70px] max-w-[86px] sm:max-w-[96px]'
                } ${
                  isHighlightedInjury && player
                    ? 'bg-[#261117]/95 border-2 border-rose-500 ring-2 ring-rose-400/60'
                    : isPreview && player
                      ? 'bg-emerald-950/95 border border-emerald-400 ring-2 ring-emerald-400/55'
                      : player
                        ? player.awakening
                          ? 'card-awakened-ember'
                          : premonitionIdSet.has(player.id)
                            ? 'card-premonition-aura'
                            : isLegend
                              ? (eraMeta?.cardClass ??
                                'bg-amber-950/95 border border-amber-400/90')
                              : isSuperstar
                                ? 'bg-cyan-950/95 border border-cyan-400/85'
                                : isWorldclass
                                  ? 'bg-sky-950/90 border border-sky-400/65'
                                  : staminaPct !== null && staminaPct < 40
                                    ? 'bg-[#221218]/95 border border-rose-500/70'
                                    : staminaPct !== null && staminaPct < 55
                                      ? 'bg-[#1f1710]/95 border border-amber-500/60'
                                      : 'bg-panel/95 border border-line-strong hover:border-slate-500/80'
                        : isActive
                          ? 'bg-emerald-500/12 border border-emerald-400/65'
                          : 'bg-canvas/70 border border-dashed border-slate-600/55'
                } ${
                  isSelected
                    ? selectedTone === 'rose'
                      ? 'ring-2 ring-rose-400 border-rose-400/95 outline-2 outline-offset-1 outline-rose-400/90 [animation:none] shadow-lg'
                      : 'ring-2 ring-emerald-400/90 border-emerald-400/95 outline-2 outline-offset-1 outline-emerald-400/90 [animation:none]'
                    : isMissionKey && player && !isHighlightedInjury && !isPreview
                      ? 'ring-1 ring-amber-400/65 border-amber-400/75'
                      : ''
                } ${
                  isDragOver ? 'ring-2 ring-sky-400/80' : ''
                }`}
              >
                {isSelected && player && (
                  <span
                    className={`absolute -bottom-2 -left-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black shadow ${
                      selectedTone === 'rose'
                        ? 'bg-rose-500 text-white ring-1 ring-rose-200/80'
                        : 'bg-emerald-500 text-slate-950 ring-1 ring-emerald-200/80'
                    }`}
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                )}
                {isHighlightedInjury && player ? (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-rose-600/90 px-1.5 py-0.2 text-[8px] font-bold text-white shadow">
                    부상 발생
                  </span>
                ) : isPreview && player ? (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-emerald-400 px-1.5 py-px text-[8px] font-black tracking-wide text-slate-950 shadow">
                    {previewBadgeLabel}
                  </span>
                ) : isMissionKey && player ? (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-amber-400/95 px-1.5 py-0.2 text-[8px] font-black text-slate-950 shadow">
                    ★ 미션
                  </span>
                ) : player?.awakening ? (
                  <Flame className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-3 h-3 text-orange-400 drop-shadow" />
                ) : player && premonitionIdSet.has(player.id) ? (
                  <span
                    title="잠재력이 꿈틀댑니다. 큰 활약이 나오면 각성합니다."
                    className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-violet-600 px-1 py-px text-[7.5px] font-black text-white shadow"
                  >
                    ⚡꿈틀
                  </span>
                ) : player && focusedIdSet.has(player.id) ? (
                  <span
                    title="집중 육성 중"
                    className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-teal-500/90 px-1 py-px text-[7.5px] font-black text-slate-950 shadow"
                  >
                    육성
                  </span>
                ) : player && (adaptationMap[player.id] ?? 0) > 0 ? (
                  <span
                    title={`팀 적응 중 (${adaptationMap[player.id]}경기 남음)`}
                    className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-sky-500/90 px-1 py-px text-[7.5px] font-black text-slate-950 shadow"
                  >
                    적응 {adaptationMap[player.id]}
                  </span>
                ) : isLegend && eraMeta ? (
                  <span
                    title={`${eraMeta.fullLabel} (${player?.classicSeasonTag ?? eraMeta.shortLabel})`}
                    className={`absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 py-px text-[7.5px] font-black tracking-tight shadow ${eraMeta.badgeClass}`}
                  >
                    {eraMeta.shortLabel}
                  </span>
                ) : isSuperstar ? (
                  <Diamond className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-3 h-3 text-cyan-300 drop-shadow" />
                ) : null}

                {player &&
                  !isSelected &&
                  (adaptationMap[player.id] ?? 0) > 0 &&
                  (premonitionIdSet.has(player.id) ||
                    focusedIdSet.has(player.id) ||
                    Boolean(player.awakening)) && (
                    <span
                      title={`팀 적응 중 (${adaptationMap[player.id]}경기 남음)`}
                      className="absolute -bottom-2 -left-1.5 z-20 whitespace-nowrap rounded bg-sky-950/95 border border-sky-400/50 px-1 py-px text-[8px] font-bold text-sky-200 shadow"
                    >
                      적응{adaptationMap[player.id]}
                    </span>
                  )}

                {player && (potmHotStreakById.get(player.id) ?? 0) > 0 && (
                  <span
                    title={`이달의 선수 · 실효 OVR +1 (${potmHotStreakById.get(player.id)}경기 남음)`}
                    className="absolute -bottom-2 -right-1.5 z-20 whitespace-nowrap rounded border border-amber-300/80 bg-amber-500 px-1 py-px text-[8px] font-black text-slate-950 shadow"
                  >
                    POTM
                  </span>
                )}

                {player?.isLoanedIn && !potmHotStreakById.has(player.id) && (
                  <span
                    title={`6개월 임대${player.loanOriginClubName ? ` (${player.loanOriginClubName})` : ''} · 팔 수 없음 · 시즌이 끝나면 복귀`}
                    className="absolute -bottom-2 -right-1.5 z-20 whitespace-nowrap rounded bg-sky-950/95 border border-sky-400/60 px-1 py-px text-[8px] font-black text-sky-200 shadow"
                  >
                    임대
                  </span>
                )}

                {hasPenalty && fit && (
                  <span
                    className={`absolute -top-2 -left-1.5 rounded px-1 text-[8px] font-bold leading-tight ${penaltyTagCls}`}
                  >
                    {fit.penalty}
                  </span>
                )}

                {player && onInspectPlayer && (
                  <button
                    type="button"
                    aria-label={`${formatPlayerRecordName(player)} 상세 정보`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectPlayer(player, slot.subPosition);
                    }}
                    className="hidden sm:flex absolute -top-1.5 -right-1.5 h-3.5 w-3.5 items-center justify-center rounded-full border border-line-strong bg-panel/95 text-slate-400 opacity-30 group-hover:opacity-100 hover:border-slate-400 hover:text-white transition-opacity cursor-pointer z-30"
                  >
                    <Info className="w-2.5 h-2.5" />
                  </button>
                )}

                {player && fit && starterOvrBr ? (
                  <>
                    {(() => {
                      const cond = starterCond;
                      const injured = isPlayerActivelyInjured(cond);
                      const mTier = cond ? getMoraleTier(cond.morale) : 'normal';
                      return (
                        <>
                          {(injured || mTier === 'ecstatic' || mTier === 'frozen' || (cond?.fatigueMatches ?? 0) > 0) && (
                            <div className="absolute -bottom-2 -right-1.5 z-30 flex items-center gap-0.5 rounded bg-canvas/95 px-0.5 py-0.5 border border-line-strong shadow">
                              <FatigueChip condition={cond} compact />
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
                                  title={`사기 ${getMoraleLabel(cond!.morale)} (OVR +2)`}
                                />
                              )}
                              {mTier === 'frozen' && (
                                <PixelStatusIcon
                                  variant="morale_low"
                                  size={11}
                                  title={`사기 ${getMoraleLabel(cond!.morale)} (OVR -2)`}
                                />
                              )}
                            </div>
                          )}
                          <div className="flex items-center justify-center gap-0.5 leading-none tabular-nums">
                            <span
                              className={`font-display font-bold ${
                                fitToView
                                  ? 'text-[11px] leading-none'
                                  : compact
                                    ? 'text-[11px] sm:text-xs'
                                    : 'text-xs sm:text-sm'
                              } ${
                                starterOvrBr.injuryPenalty < 0
                                  ? 'text-rose-300'
                                  : hasPenalty
                                    ? fit.fit === 'secondary'
                                      ? 'text-amber-300/90'
                                      : 'text-rose-300'
                                    : isLegend
                                      ? (eraMeta?.ovrTextClass ?? 'text-amber-300')
                                      : isSuperstar
                                        ? 'text-cyan-200'
                                        : isWorldclass
                                          ? 'text-sky-200'
                                          : 'text-slate-100'
                              }`}
                            >
                              {fit.effectiveOvr}
                            </span>
                            {slotSyn && slotSyn.totalBonus > 0 && (
                              <span
                                title={[
                                  slotSyn.neighborBonus > 0
                                    ? `연결 ${slotSyn.lineCount ?? 0}선 (+${slotSyn.neighborBonus})`
                                    : null,
                                  slotSyn.managerBonus > 0
                                    ? (slotSyn.managerReason ?? '감독 궁합 (+1)')
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                                className={`rounded bg-emerald-950/80 border border-emerald-500/30 px-0.5 font-bold text-emerald-300/95 leading-none ${
                                  fitToView
                                    ? 'py-0 text-[7px]'
                                    : 'py-px text-[7.5px] sm:text-[8px]'
                                }`}
                              >
                                +{slotSyn.totalBonus}
                              </span>
                            )}
                            {slotSyn && slotSyn.managerBonus > 0 && (
                              <span
                                title={slotSyn.managerReason ?? '감독 궁합 (+1)'}
                                className={`font-bold text-amber-300 leading-none ${
                                  fitToView
                                    ? 'text-[8px]'
                                    : 'text-[8.5px] sm:text-[9px]'
                                }`}
                              >
                                ★
                              </span>
                            )}
                            {starterOvrBr.moraleBonus !== 0 && (
                              <span
                                title={`사기 ${cond ? getMoraleLabel(cond.morale) : ''} (OVR ${starterOvrBr.moraleBonus > 0 ? `+${starterOvrBr.moraleBonus}` : starterOvrBr.moraleBonus})`}
                                className={`rounded px-0.5 py-px font-bold leading-none ${
                                  fitToView
                                    ? 'text-[7px]'
                                    : 'text-[7.5px] sm:text-[8px]'
                                } ${
                                  starterOvrBr.moraleBonus > 0
                                    ? 'bg-amber-950/80 border border-amber-400/35 text-amber-200'
                                    : 'bg-sky-950/80 border border-sky-400/35 text-sky-200'
                                }`}
                              >
                                {starterOvrBr.moraleBonus > 0
                                  ? `+${starterOvrBr.moraleBonus}`
                                  : starterOvrBr.moraleBonus}
                              </span>
                            )}
                            {starterOvrBr.injuryPenalty < 0 && (
                              <span
                                title={
                                  cond?.injury
                                    ? getInjuryTooltip(cond.injury)
                                    : `부상 (OVR ${starterOvrBr.injuryPenalty})`
                                }
                                className={`rounded bg-rose-950/85 border border-rose-400/40 px-0.5 py-px font-bold text-rose-200 leading-none ${
                                  fitToView
                                    ? 'text-[7px]'
                                    : 'text-[7.5px] sm:text-[8px]'
                                }`}
                              >
                                {starterOvrBr.isUnavailableInjured
                                  ? '결장'
                                  : starterOvrBr.injuryPenalty}
                              </span>
                            )}
                            <CountryFlagSvg
                              code={player.nationalityCode}
                              nationality={player.nationality}
                              size="xs"
                            />
                          </div>
                          <span
                            className={`truncate font-semibold text-slate-200 leading-tight ${
                              fitToView
                                ? 'mt-px max-w-[60px] text-[9px]'
                                : compact
                                  ? 'mt-0.5 max-w-[70px] sm:max-w-[84px] text-[9.5px]'
                                  : 'mt-0.5 max-w-[78px] sm:max-w-[94px] text-[10px]'
                            }`}
                          >
                            {formatPitchDisplayName(player.name, compact || fitToView)}
                          </span>
                          {slotExtraMeta?.('starter', slot.index, player)}
                          {staminaPct !== null ? (
                            <div className="mt-1 w-full flex items-center gap-1 tabular-nums">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-canvas/90">
                                <div
                                  className={`h-full rounded-full transition-[width] ${getStaminaBarBg(staminaPct)}`}
                                  style={{ width: `${staminaPct}%` }}
                                />
                              </div>
                              <span
                                className={`text-[7.5px] font-bold leading-none ${getStaminaNumCls(staminaPct)}`}
                              >
                                {staminaPct}
                              </span>
                            </div>
                          ) : null}
                        </>
                      );
                    })()}
                  </>
                ) : (
                  <>
                    <span className="font-display text-[11px] font-bold text-slate-300">
                      {slot.label}
                    </span>
                    <span className="text-[8.5px] text-slate-400">
                      {isActive ? '선택 중' : '빈자리'}
                    </span>
                  </>
                )}
              </div>
              {(() => {
                const assignedRoleId =
                  !fitToView && player ? (roleByPlayerId.get(player.id) ?? null) : null;
                const roleDef = assignedRoleId
                  ? PLAYER_ROLE_DEFINITIONS[assignedRoleId]
                  : null;
                const isFocal =
                  !fitToView && Boolean(player && focalPlayerId === player.id);

                return (
                  <div
                    className={`flex items-center justify-center gap-0.5 leading-tight ${
                      fitToView ? 'mt-px' : 'mt-0.5'
                    }`}
                  >
                    <span
                      className={`rounded bg-canvas/80 px-1 font-medium text-slate-400 whitespace-nowrap ${
                        fitToView ? 'text-[7.5px]' : 'text-[8px]'
                      }`}
                    >
                      {slot.label}
                    </span>
                    {roleDef && player && (
                      <span
                        title={`역할: ${roleDef.name}${onStarterRoleChipClick ? ' (누르면 바꾸기)' : ''}`}
                        onClick={
                          onStarterRoleChipClick
                            ? (e) => {
                                e.stopPropagation();
                                onStarterRoleChipClick(
                                  player,
                                  slot.index,
                                  slot.subPosition,
                                );
                              }
                            : undefined
                        }
                        className={`rounded border px-1 py-px text-[7px] sm:text-[7.5px] font-extrabold whitespace-nowrap shadow-sm ${
                          ROLE_PITCH_CHIP_CLS[roleDef.lineGroup]
                        } ${onStarterRoleChipClick ? 'cursor-pointer hover:brightness-110' : ''}`}
                      >
                        {ROLE_CHIP_SHORT_LABELS[roleDef.id]}
                      </span>
                    )}
                    {isFocal && (
                      <span
                        title={focalIsDefensive ? '수비 중심축' : '공격 중심축'}
                        className={`rounded border px-1 py-px text-[7px] sm:text-[7.5px] font-black whitespace-nowrap shadow-sm ${
                          focalIsDefensive
                            ? 'border-sky-400/65 bg-sky-950/95 text-sky-200'
                            : 'border-amber-400/65 bg-amber-950/95 text-amber-200'
                        }`}
                      >
                        ★축
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* Multi-Line Chemistry Legend + Live Hover 1-Line Synergy Pill */}
      {showChemLegend && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1 text-[10px] text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: LINE_COLORS.club }}
              />
              구단
            </span>
            <span
              title={HOMEGROWN_BOND_TITLE}
              className="inline-flex items-center gap-1 text-slate-100 font-semibold whitespace-nowrap"
            >
              <span
                className="h-0.5 w-2.5 rounded-full ring-1 ring-slate-200/60"
                style={{ backgroundColor: LINE_COLORS.homegrown }}
              />
              성골
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: LINE_COLORS.nation }}
              />
              국적
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: LINE_COLORS.style }}
              />
              스타일
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: LINE_COLORS.elite }}
              />
              {ELITE_PAIR_MIN_OVR}+
            </span>
            <span className="inline-flex items-center gap-0.5 text-amber-300/90 whitespace-nowrap">
              <span className="text-[10px] font-bold leading-none">★</span>
              감독(+1)
            </span>
          </div>
          {(() => {
            const focusedP =
              focusedStarterIdx !== null ? starters[focusedStarterIdx] : null;
            const focusedSyn =
              focusedStarterIdx !== null
                ? chemistry.slotSynergies?.[focusedStarterIdx]
                : undefined;
            if (focusedP && focusedSyn) {
              const lc = focusedSyn.lineCount ?? 0;
              return (
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-200 tabular-nums">
                    {formatPitchDisplayName(focusedP.name, true)} · {lc}선(
                    <span className="text-emerald-300">+{focusedSyn.neighborBonus}</span>)
                    {focusedSyn.managerBonus > 0 && (
                      <span className="text-amber-300"> · ★감독 +1</span>
                    )}
                  </span>
                  {selectedPlayer &&
                    selectedOvrBr &&
                    selectedPlayer.id === focusedP.id && (
                      <span className="hidden sm:inline-flex">
                        <InfoHelpButton
                          title={`${selectedPlayer.name} · 실효 OVR 내역`}
                          label="내역"
                          size="xs"
                          align="right"
                          guideTab="match"
                          guideSection="guide-match-condition"
                        >
                          <div className="space-y-1 text-[10.5px] text-slate-300 tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-400">기본 OVR</span>
                              <span className="font-bold text-white">
                                {selectedOvrBr.baseOvr}
                              </span>
                            </div>
                            {selectedOvrBr.positionPenalty < 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">
                                  포지션 ({selectedFit?.label})
                                </span>
                                <span className="font-bold text-rose-300">
                                  {selectedOvrBr.positionPenalty}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-400">
                                연결 시너지 ({lc}선)
                              </span>
                              <span className="font-bold text-emerald-300">
                                +{focusedSyn.neighborBonus}
                              </span>
                            </div>
                            {focusedSyn.managerBonus > 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">★ 감독 궁합</span>
                                <span className="font-bold text-amber-300">+1</span>
                              </div>
                            )}
                            {selectedOvrBr.moraleBonus !== 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">사기</span>
                                <span
                                  className={`font-bold ${selectedOvrBr.moraleBonus > 0 ? 'text-amber-300' : 'text-sky-300'}`}
                                >
                                  {selectedOvrBr.moraleBonus > 0
                                    ? `+${selectedOvrBr.moraleBonus}`
                                    : selectedOvrBr.moraleBonus}
                                </span>
                              </div>
                            )}
                            {selectedOvrBr.injuryPenalty < 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">부상 · 회복</span>
                                <span className="font-bold text-rose-300">
                                  {selectedOvrBr.isUnavailableInjured
                                    ? '출전 불가'
                                    : selectedOvrBr.injuryPenalty}
                                </span>
                              </div>
                            )}
                            {selectedOvrBr.fatiguePenalty < 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">피로</span>
                                <span className="font-bold text-orange-300">
                                  {selectedOvrBr.fatiguePenalty}
                                </span>
                              </div>
                            )}
                            {selectedOvrBr.adaptationPenalty < 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-400">팀 적응 중</span>
                                <span className="font-bold text-orange-300">
                                  {selectedOvrBr.adaptationPenalty}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-line pt-1 font-extrabold">
                              <span className="text-slate-200">실효 OVR</span>
                              <span className="text-white">
                                {selectedOvrBr.finalEffectiveOvr}
                              </span>
                            </div>
                          </div>
                        </InfoHelpButton>
                      </span>
                    )}
                </div>
              );
            }
            return (
              <span className="text-[10px] text-slate-500 tabular-nums">
                2·4·8선 → +1·2·3{onInspectPlayer ? ' · ⓘ 상세' : ''}
              </span>
            );
          })()}
        </div>
      )}

      {/* 5-Pillar Active Line Count Strip (1 line = 1 pt) */}
      {showChemBreakdown && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-lg border border-line bg-raised p-1.5 text-center text-[10px]">
          <div className="rounded-lg bg-canvas/60 py-1 px-1">
            <div className="text-emerald-400/90">구단</div>
            <div className="font-display text-[11px] font-bold text-white tabular-nums">
              {chemistry.breakdown.club}선
            </div>
          </div>
          <div
            title={HOMEGROWN_BOND_TITLE}
            className="rounded-lg bg-canvas/60 py-1 px-1"
          >
            <div className="text-slate-100">성골</div>
            <div className="font-display text-[11px] font-bold text-white tabular-nums">
              {chemistry.breakdown.homegrown ?? 0}선
            </div>
          </div>
          <div className="rounded-lg bg-canvas/60 py-1 px-1">
            <div className="text-sky-400/90">국적</div>
            <div className="font-display text-[11px] font-bold text-white tabular-nums">
              {chemistry.breakdown.nation}선
            </div>
          </div>
          <div className="rounded-lg bg-canvas/60 py-1 px-1">
            <div className="text-amber-400/90">스타일</div>
            <div className="font-display text-[11px] font-bold text-white tabular-nums">
              {chemistry.breakdown.tacticStyle}선
            </div>
          </div>
          <div className="rounded-lg bg-canvas/60 py-1 px-1">
            <div className="text-purple-400/90">{ELITE_PAIR_MIN_OVR}+</div>
            <div className="font-display text-[11px] font-bold text-white tabular-nums">
              {chemistry.breakdown.roleBalance}선
            </div>
          </div>
          <div className="rounded-lg bg-emerald-500/10 py-1 px-1">
            <div className="text-emerald-300">총 연결</div>
            <div className="font-display text-[11px] font-bold text-emerald-200 tabular-nums">
              {chemistry.breakdown.totalLines ??
                chemistry.breakdown.club +
                  (chemistry.breakdown.homegrown ?? 0) +
                  chemistry.breakdown.nation +
                  chemistry.breakdown.tacticStyle +
                  chemistry.breakdown.roleBalance}
              선
            </div>
          </div>
        </div>
      )}

      {/* Free Bench Row (position-independent after draft) */}
      {showBench && (
        <div className="rounded-lg border border-line bg-raised p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
            <span className="font-bold text-slate-300">벤치</span>
            <span className="text-slate-500 tabular-nums">
              {/* v12.88 players already subbed off no longer count as available */}
              {bench.filter((p) => p && !disabledBenchIds?.has(p.id)).length} / {Math.max(5, bench.length)}
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-1">
            {Array.from({ length: Math.max(5, bench.length) }, (_, benchIdx) => {
              const player = bench[benchIdx] ?? null;
              const emptySlotLabel = draftBenchHints
                ? (BENCH_SLOTS[benchIdx]?.label ?? `벤치 ${benchIdx + 1}`)
                : `벤치 ${benchIdx + 1}`;
              const isDisabledBench = Boolean(
                player && disabledBenchIds?.has(player.id),
              );
              const isMissionKey = Boolean(
                player && missionHighlightPlayerIds?.has(player.id),
              );
              const isActive =
                activeSlot?.area === 'bench' &&
                activeSlot.index === benchIdx;
              const isPreview =
                (previewSlot?.area === 'bench' &&
                  previewSlot.index === benchIdx) ||
                Boolean(previewSlotKeys?.has(`bench:${benchIdx}`));
              const isSelected =
                !isPreview &&
                ((selectedSlot?.area === 'bench' &&
                  selectedSlot.index === benchIdx) ||
                  Boolean(selectedSlotKeys?.has(`bench:${benchIdx}`)));
              const isDragOver =
                dragOverSlot?.area === 'bench' &&
                dragOverSlot.index === benchIdx;
              const tier = player ? getCardTier(player) : null;
              const isLegend = tier === 'legend';
              const classicEra = player && isLegend ? getClassicEra(player) : null;
              const eraMeta = classicEra ? getClassicEraMeta(classicEra) : null;
              const isSuperstar = tier === 'superstar';
              const benchStaminaPct =
                player && staminaByPlayerId !== undefined
                  ? (staminaByPlayerId[player.id] ?? 100)
                  : null;

              return (
                <div
                  key={benchIdx}
                  role="button"
                  tabIndex={onSlotClick && !isDisabledBench ? 0 : -1}
                  draggable={Boolean(canDrag && player && !isDisabledBench)}
                  onDragStart={(e) => {
                    if (isDisabledBench) return;
                    handleDragStart(e, 'bench', benchIdx);
                  }}
                  onDragOver={(e) => {
                    if (isDisabledBench) return;
                    handleDragOver(e, 'bench', benchIdx);
                  }}
                  onDrop={(e) => {
                    if (isDisabledBench) return;
                    handleDrop(e, 'bench', benchIdx);
                  }}
                  onDragEnd={handleDragEnd}
                  onClick={() => {
                    if (isDisabledBench) return;
                    handleSlotActivate('bench', benchIdx);
                  }}
                  onKeyDown={(e) => {
                    if (isDisabledBench) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSlotActivate('bench', benchIdx);
                    }
                  }}
                  onContextMenu={(e) => {
                    if (player && onInspectPlayer) {
                      e.preventDefault();
                      onInspectPlayer(player);
                    }
                  }}
                  className={`relative flex flex-col items-center justify-center rounded-lg p-1 text-center select-none touch-manipulation transition-colors ${
                    isDisabledBench
                      ? 'bg-canvas/70 border border-line opacity-45 cursor-not-allowed'
                      : isPreview && player
                        ? 'bg-emerald-950/90 border-2 border-emerald-300 ring-2 ring-emerald-400/75'
                        : player
                          ? player.awakening
                            ? 'card-awakened-ember'
                            : premonitionIdSet.has(player.id)
                              ? 'card-premonition-aura'
                              : isLegend
                                ? (eraMeta?.cardClass ?? 'bg-amber-950/45 border border-amber-400')
                                : isSuperstar
                                  ? 'bg-cyan-950/45 border border-cyan-300'
                                  : 'bg-panel/90 border border-line-strong'
                          : isActive
                            ? 'bg-emerald-500/15 border-2 border-emerald-400'
                            : 'bg-canvas/60 border border-dashed border-line-strong'
                  } ${
                    onSlotClick && !isDisabledBench
                      ? 'cursor-pointer hover:border-emerald-400/70'
                      : isDisabledBench
                        ? 'cursor-not-allowed'
                        : 'cursor-default'
                  } ${
                    isSelected
                      ? selectedTone === 'rose'
                        ? 'ring-2 ring-rose-400 border-rose-400/95 outline-2 outline-offset-1 outline-rose-400/90 [animation:none]'
                        : 'ring-2 ring-emerald-400 border-emerald-400/95 outline-2 outline-offset-1 outline-emerald-400/90 [animation:none]'
                      : isMissionKey && player && !isPreview && !isDisabledBench
                        ? 'ring-1 ring-amber-400/65 border-amber-400/75'
                        : ''
                  } ${
                    isDragOver ? 'ring-2 ring-sky-400' : ''
                  }`}
                >
                  {isSelected && player && (
                    <span
                      className={`absolute -top-2 -left-1 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-black shadow ${
                        selectedTone === 'rose'
                          ? 'bg-rose-500 text-white ring-1 ring-rose-200/80'
                          : 'bg-emerald-500 text-slate-950 ring-1 ring-emerald-200/80'
                      }`}
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                  )}
                  {isPreview && player ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-emerald-400 px-1 text-[7px] font-black text-slate-950">
                      {previewBadgeLabel}
                    </span>
                  ) : isMissionKey && player ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-amber-400/95 px-1 py-px text-[7px] font-black text-slate-950 shadow">
                      ★ 미션
                    </span>
                  ) : player && premonitionIdSet.has(player.id) ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-violet-600 px-1 py-px text-[7px] font-black text-white shadow">
                      ⚡꿈틀
                    </span>
                  ) : player && focusedIdSet.has(player.id) ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-teal-500/90 px-1 py-px text-[7px] font-black text-slate-950 shadow">
                      육성
                    </span>
                  ) : player && (adaptationMap[player.id] ?? 0) > 0 ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-sky-500/90 px-1 py-px text-[7px] font-black text-slate-950 shadow">
                      적응 {adaptationMap[player.id]}
                    </span>
                  ) : isLegend && eraMeta ? (
                    <span
                      title={`${eraMeta.fullLabel} (${player?.classicSeasonTag ?? eraMeta.shortLabel})`}
                      className={`absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 py-px text-[7px] font-black tracking-tight shadow ${eraMeta.badgeClass}`}
                    >
                      {eraMeta.shortLabel}
                    </span>
                  ) : null}
                  {player && onInspectPlayer && (
                    <button
                      type="button"
                      aria-label={`${formatPlayerRecordName(player)} 상세 정보`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectPlayer(player);
                      }}
                      className="hidden sm:flex absolute -top-1.5 -right-1.5 h-4 w-4 items-center justify-center rounded-full border border-slate-600 bg-panel/95 text-slate-300 hover:border-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer z-20"
                    >
                      <Info className="w-2.5 h-2.5" />
                    </button>
                  )}

                  {player && (potmHotStreakById.get(player.id) ?? 0) > 0 && (
                    <span
                      title={`이달의 선수 · 실효 OVR +1 (${potmHotStreakById.get(player.id)}경기 남음)`}
                      className="absolute -bottom-1.5 -right-1 z-20 whitespace-nowrap rounded border border-amber-300/80 bg-amber-500 px-1 py-px text-[7px] font-black text-slate-950 shadow"
                    >
                      POTM
                    </span>
                  )}
                  {isDisabledBench && (
                    <span className="absolute -top-1.5 -left-1 rounded bg-hover px-1 text-[8px] font-black text-slate-200">
                      OUT
                    </span>
                  )}

                  <span className="truncate max-w-full text-[8.5px] font-bold text-slate-400">
                    {player
                      ? formatMainPositions(player) || player.position
                      : emptySlotLabel}
                  </span>
                  {player ? (
                    (() => {
                      const cond = conditionByPlayerId?.[player.id];
                      const injured = isPlayerActivelyInjured(cond);
                      const mTier = cond ? getMoraleTier(cond.morale) : 'normal';
                      const benchOvrBr = computeFullPlayerOvrBreakdown({
                        baseOvr: player.ovr,
                        condition: cond ?? null,
                      });
                      const benchMgrSyn = evaluateManagerPlayerSynergy(
                        player,
                        managerTraitId,
                      );
                      return (
                        <>
                          <div
                            title={`${formatPlayerRecordName(player)} (${formatMainPositions(player)})\n[${benchOvrBr.summaryLine}]${benchMgrSyn.bonus > 0 && benchMgrSyn.reason ? `\n★ ${benchMgrSyn.reason}` : ''}`}
                            className="flex flex-wrap items-center justify-center gap-0.5 tabular-nums"
                          >
                            <span
                              className={`font-display text-sm font-bold leading-tight ${
                                benchOvrBr.injuryPenalty < 0
                                  ? 'text-rose-300'
                                  : isLegend
                                    ? (eraMeta?.ovrTextClass ?? 'text-amber-300')
                                    : isSuperstar
                                      ? 'text-cyan-200'
                                      : 'text-white'
                              }`}
                            >
                              {player.ovr}
                            </span>
                            {benchMgrSyn.bonus > 0 && (
                              <span
                                title={benchMgrSyn.reason ?? '감독 궁합 (+1)'}
                                className="text-[9px] font-bold text-amber-300 leading-none"
                              >
                                ★
                              </span>
                            )}
                            {benchOvrBr.moraleBonus !== 0 && (
                              <span
                                className={`rounded px-1 py-0.5 text-[8px] font-black leading-none ${
                                  benchOvrBr.moraleBonus > 0
                                    ? 'bg-amber-500/25 border border-amber-400/50 text-amber-200'
                                    : 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                                }`}
                              >
                                {benchOvrBr.moraleBonus > 0
                                  ? `+${benchOvrBr.moraleBonus}`
                                  : benchOvrBr.moraleBonus}
                              </span>
                            )}
                            {benchOvrBr.injuryPenalty < 0 && (
                              <span className="rounded bg-rose-500/30 border border-rose-400/60 px-1 py-0.5 text-[8px] font-black text-rose-200 leading-none">
                                {benchOvrBr.isUnavailableInjured
                                  ? '결장'
                                  : benchOvrBr.injuryPenalty}
                              </span>
                            )}
                            <CountryFlagSvg
                              code={player.nationalityCode}
                              nationality={player.nationality}
                              size="xs"
                            />
                            <FatigueChip condition={cond} compact />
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
                          <span className="w-full truncate text-[10px] font-semibold text-slate-200">
                            {formatPitchPlayerShortName(player.name, 7)}
                          </span>
                          {slotExtraMeta?.('bench', benchIdx, player)}
                          {benchStaminaPct !== null && (
                            <div className="mt-1 w-full flex items-center gap-1 tabular-nums">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-canvas">
                                <div
                                  className={`h-full rounded-full ${
                                    isDisabledBench
                                      ? 'bg-slate-600'
                                      : getStaminaBarBg(benchStaminaPct)
                                  }`}
                                  style={{ width: `${benchStaminaPct}%` }}
                                />
                              </div>
                              <span
                                className={`text-[8px] font-black leading-none ${
                                  isDisabledBench
                                    ? 'text-slate-500'
                                    : getStaminaNumCls(benchStaminaPct)
                                }`}
                              >
                                {benchStaminaPct}%
                              </span>
                            </div>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <span className="mt-1 text-[10px] text-slate-500">
                      {isActive ? '선택 중' : '빈자리'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
