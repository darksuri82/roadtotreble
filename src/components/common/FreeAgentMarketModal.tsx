import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileSignature,
  Flame,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import {
  getAlwaysFaMarketListings,
  MAX_ALWAYS_FA_SIGNINGS_PER_SEASON,
  type AlwaysFaListing,
} from '../../engine/alwaysFaMarketEngine';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  createQuickChemEvaluator,
  type MarketPreviewSlotRef,
  simulateTransferSquadPreview,
} from '../../engine/marketPreviewEngine';
import { countSquadGoalkeepers, countSquadPlayers } from '../../engine/offseasonEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { Player, Position } from '../../types/player';
import {
  type CompareSquadOption,
  CompactFourStats,
  type MarketInspectorMode,
  MarketInspectorModeSwitch,
  MarketPreviewSummaryStrip,
  FormationSynergyPreviewPitch,
  StarterHeadToHeadCard,
} from '../transfer/MarketSharedWidgets';
import {
  compareWithUserStarter,
  getHeroOvrColor,
  MARKET_POS_CHIP_CLASS,
} from '../transfer/marketUiUtils';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PlayerDetailModal } from './PlayerDetailModal';

interface FreeAgentMarketModalProps {
  onClose: () => void;
  editLocked?: boolean;
}

type PosFilter = 'ALL' | Position;

const POS_FILTERS: readonly { id: PosFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'GK', label: 'GK' },
  { id: 'DF', label: 'DF' },
  { id: 'MF', label: 'MF' },
  { id: 'FW', label: 'FW' },
];

interface SignedReceipt {
  playerName: string;
  positionLabel: string;
  ovr: number;
  bonusM: number;
  releasedName?: string;
}

interface EnrichedFaListing extends AlwaysFaListing {
  managerFitBonus: number;
  quickChemDelta: number;
}

export function FreeAgentMarketModal({
  onClose,
  editLocked = false,
}: FreeAgentMarketModalProps) {
  const { state, activeTactic, signAlwaysFaPlayer } = useGame();
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [onlyManagerFit, setOnlyManagerFit] = useState(false);
  const [onlyChemBoost, setOnlyChemBoost] = useState(false);

  const [selectedFaId, setSelectedFaId] = useState<string | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [inspectorMode, setInspectorMode] =
    useState<MarketInspectorMode>('preview');
  const [customPreviewSlot, setCustomPreviewSlot] =
    useState<MarketPreviewSlotRef | null>(null);
  const [compareOverrideId, setCompareOverrideId] = useState<string | null>(null);

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [signedReceipt, setSignedReceipt] = useState<SignedReceipt | null>(null);
  const [isJustSignedPulse, setIsJustSignedPulse] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const signTimerRef = useRef<number | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    return () => {
      if (signTimerRef.current !== null) {
        window.clearTimeout(signTimerRef.current);
        signTimerRef.current = null;
      }
    };
  }, []);

  useModalEscape(() => {
    if (mobileSheetOpen) {
      setMobileSheetOpen(false);
    } else {
      onClose();
    }
  }, !inspectedPlayer);

  const season = state.season;
  const cashM = season?.budgetState?.transferCashM ?? 0;
  const staffCoachId = season?.staffCoach?.hiredCoachId ?? null;
  const ffpChemPenalty = season?.budgetState?.chemPenalty ?? 0;
  const adaptationMatches = season?.playerAdaptationMatches ?? null;

  const quickChemEval = useMemo(
    () =>
      createQuickChemEvaluator({
        formation: state.formation,
        starters: state.starters,
        tactic: activeTactic,
        managerTraitId: state.manager.traitId,
        staffCoachId,
        ffpChemPenalty,
        adaptationMatches,
      }),
    [
      state.formation,
      state.starters,
      activeTactic,
      state.manager.traitId,
      staffCoachId,
      ffpChemPenalty,
      adaptationMatches,
    ],
  );

  const listings = useMemo<EnrichedFaListing[]>(() => {
    if (!season) return [];
    return getAlwaysFaMarketListings(season).map((item) => ({
      ...item,
      managerFitBonus: evaluateManagerPlayerSynergy(
        item.player,
        state.manager.traitId,
      ).bonus,
      quickChemDelta: quickChemEval(item.player).chemDelta,
    }));
  }, [season, state.manager.traitId, quickChemEval]);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (posFilter !== 'ALL' && item.player.position !== posFilter) return false;
      if (onlyAffordable && item.signingBonusM > cashM) return false;
      if (onlyManagerFit && item.managerFitBonus <= 0) return false;
      if (onlyChemBoost && item.quickChemDelta <= 0) return false;
      return true;
    });
  }, [listings, posFilter, onlyAffordable, onlyManagerFit, onlyChemBoost, cashM]);

  const dramaShockListings = useMemo(
    () => filteredListings.filter((item) => item.isDramaShock),
    [filteredListings],
  );

  const recentlyReleasedListings = useMemo(
    () =>
      filteredListings.filter(
        (item) => !item.isDramaShock && item.isRecentlyReleased,
      ),
    [filteredListings],
  );

  const regularFaListings = useMemo(
    () =>
      filteredListings.filter(
        (item) => !item.isDramaShock && !item.isRecentlyReleased,
      ),
    [filteredListings],
  );

  const orderedVisibleListings = useMemo(
    () => [
      ...dramaShockListings,
      ...recentlyReleasedListings,
      ...regularFaListings,
    ],
    [dramaShockListings, recentlyReleasedListings, regularFaListings],
  );

  const activeListing = useMemo<EnrichedFaListing | null>(() => {
    if (orderedVisibleListings.length === 0) return null;
    if (selectedFaId) {
      const found = orderedVisibleListings.find(
        (l) => l.player.id === selectedFaId,
      );
      if (found) return found;
    }
    return orderedVisibleListings[0];
  }, [orderedVisibleListings, selectedFaId]);

  const activePlayerId = activeListing?.player.id ?? null;

  // Reset per-player preview slot & compare target override when switching target player
  useEffect(() => {
    setCustomPreviewSlot(null);
    setCompareOverrideId(null);
  }, [activePlayerId]);

  // PC Keyboard ↑ / ↓ list navigation (auto-updates dossier & chemistry preview)
  useEffect(() => {
    if (inspectedPlayer || mobileSheetOpen || orderedVisibleListings.length <= 1) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      const curIdx = activePlayerId
        ? orderedVisibleListings.findIndex((l) => l.player.id === activePlayerId)
        : 0;
      const nextIdx =
        e.key === 'ArrowDown'
          ? (curIdx + 1) % orderedVisibleListings.length
          : (curIdx - 1 + orderedVisibleListings.length) %
            orderedVisibleListings.length;
      const nextItem = orderedVisibleListings[nextIdx];
      if (!nextItem) return;
      setSelectedFaId(nextItem.player.id);
      setSelectedReleaseId(null);
      rowRefs.current[nextItem.player.id]?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectedPlayer, mobileSheetOpen, orderedVisibleListings, activePlayerId]);

  const totalSquadCount = useMemo(
    () => countSquadPlayers(state.starters, state.bench),
    [state.starters, state.bench],
  );
  const gkCount = useMemo(
    () => countSquadGoalkeepers(state.starters, state.bench),
    [state.starters, state.bench],
  );

  const squadList = useMemo(() => {
    const items: Array<{ player: Player; roleLabel: string; isStarter: boolean }> =
      [];
    state.starters.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `선발 #${idx + 1}`, isStarter: true });
    });
    state.bench.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `벤치 #${idx + 1}`, isStarter: false });
    });
    return items.sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? 1 : -1;
      return a.player.ovr - b.player.ovr;
    });
  }, [state.starters, state.bench]);

  const compareSquadOptions = useMemo<CompareSquadOption[]>(() => {
    const items: CompareSquadOption[] = [];
    state.starters.forEach((p) => {
      if (p) items.push({ player: p, roleLabel: '선발', isStarter: true });
    });
    state.bench.forEach((p) => {
      if (p) items.push({ player: p, roleLabel: '벤치', isStarter: false });
    });
    return items.sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
      return b.player.ovr - a.player.ovr;
    });
  }, [state.starters, state.bench]);

  const activePreview = useMemo(() => {
    if (!activeListing) return null;
    return simulateTransferSquadPreview({
      candidate: activeListing.player,
      formation: state.formation,
      starters: state.starters,
      bench: state.bench,
      tactic: activeTactic,
      managerTraitId: state.manager.traitId,
      staffCoachId,
      ffpChemPenalty,
      adaptationMatches,
      replaceSlot: customPreviewSlot,
    });
  }, [
    activeListing,
    state.formation,
    state.starters,
    state.bench,
    activeTactic,
    state.manager.traitId,
    staffCoachId,
    ffpChemPenalty,
    adaptationMatches,
    customPreviewSlot,
  ]);

  if (!season) return null;

  const usedCount = season.faSigningsUsed ?? 0;
  const remainingSignings = Math.max(
    0,
    MAX_ALWAYS_FA_SIGNINGS_PER_SEASON - usedCount,
  );
  const needsRelease = totalSquadCount >= 16;
  const nextRotRound = season.alwaysFaMarket?.nextRotationRound ?? null;
  const roundsUntilRotation =
    nextRotRound !== null && nextRotRound <= season.totalRounds
      ? Math.max(1, nextRotRound - season.currentRound)
      : null;

  const handleSelectFaCard = (item: EnrichedFaListing) => {
    setSelectedFaId(item.player.id);
    setSelectedReleaseId(null);
    setMobileSheetOpen(true);
  };

  const handleSignContract = (item: EnrichedFaListing) => {
    if (editLocked || remainingSignings <= 0) return;
    if (cashM < item.signingBonusM) return;
    if (needsRelease && !selectedReleaseId) return;

    const releasedPlayer = selectedReleaseId
      ? squadList.find((x) => x.player.id === selectedReleaseId)?.player
      : undefined;

    if (needsRelease && selectedReleaseId) {
      signAlwaysFaPlayer(item.player.id, selectedReleaseId);
    } else {
      signAlwaysFaPlayer(item.player.id);
    }

    setSignedReceipt({
      playerName: item.player.name,
      positionLabel: item.player.mainPositions[0] ?? item.player.position,
      ovr: item.player.ovr,
      bonusM: item.signingBonusM,
      releasedName: releasedPlayer?.name,
    });
    setIsJustSignedPulse(true);
    setSelectedReleaseId(null);
    setSelectedFaId(null);
    setMobileSheetOpen(false);

    if (signTimerRef.current !== null) {
      window.clearTimeout(signTimerRef.current);
    }
    signTimerRef.current = window.setTimeout(() => {
      setIsJustSignedPulse(false);
    }, 950);
  };

  const renderFaListItem = (item: EnrichedFaListing) => {
    const {
      player,
      signingBonusM,
      isEmergencyFree,
      isRecentlyReleased,
      isRareVeteran,
      isDramaShock,
      dramaOriginClubName,
      dramaExpiresInRounds,
      managerFitBonus,
      quickChemDelta,
    } = item;
    const isSelected = activeListing?.player.id === player.id;
    const canAfford = cashM >= signingBonusM;
    const comparison = compareWithUserStarter(player, state.starters, state.bench);
    const remainingDramaRounds =
      typeof dramaExpiresInRounds === 'number' ? dramaExpiresInRounds : null;

    return (
      <button
        key={player.id}
        ref={(el) => {
          rowRefs.current[player.id] = el;
        }}
        type="button"
        onClick={() => handleSelectFaCard(item)}
        className={`relative w-full overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
          isSelected
            ? 'border-emerald-400/55 bg-[#152133]'
            : isDramaShock
              ? 'border-rose-400/45 bg-[#18121c] hover:border-amber-300/60'
              : isRecentlyReleased
                ? 'border-amber-400/30 bg-[#101723] hover:border-amber-300/50'
                : 'border-white/[0.08] bg-[#101723] hover:border-white/[0.16] hover:bg-[#131c2b]'
        }`}
      >
        {/* Top 2px accent bar */}
        <div
          className={`h-[2px] w-full ${
            isDramaShock
              ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-rose-400'
              : isRecentlyReleased
                ? 'bg-gradient-to-r from-amber-400/90 via-rose-400/80 to-amber-300/75'
                : isEmergencyFree
                  ? 'bg-emerald-400/80'
                  : isRareVeteran
                    ? 'bg-sky-400/75'
                    : 'bg-white/[0.09]'
          }`}
        />

        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {isDramaShock && (
                <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/55 bg-rose-500/[0.18] px-1.5 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                  <Flame className="w-2.5 h-2.5 text-rose-300 shrink-0" />
                  라커룸 불화 · 계약 해지
                </span>
              )}
              {!isDramaShock && isRecentlyReleased && (
                <span className="rounded border border-amber-400/45 bg-amber-500/[0.15] px-1.5 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                  최근 방출
                </span>
              )}
              {isEmergencyFree && (
                <span className="rounded border border-emerald-400/45 bg-emerald-500/[0.15] px-1.5 py-px text-[9.5px] font-black text-emerald-200 whitespace-nowrap">
                  비상 €0
                </span>
              )}
              {isRareVeteran && (
                <span className="rounded border border-sky-400/40 bg-sky-500/[0.14] px-1.5 py-px text-[9.5px] font-black text-sky-200 whitespace-nowrap">
                  베테랑 FA
                </span>
              )}
              <span
                className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[player.position]}`}
              >
                {player.mainPositions[0] ?? player.position}
              </span>
              <CountryFlagSvg code={player.nationalityCode} size="xs" />
              <span className="text-xs sm:text-[13px] font-black text-white truncate">
                {player.name}
              </span>
              {managerFitBonus > 0 && (
                <span
                  title="감독 궁합 일치"
                  className="text-[10px] font-black text-amber-300 shrink-0"
                >
                  ★
                </span>
              )}
              <span className="text-[10.5px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                {getPlayerAge(player)}세
              </span>
              {isDramaShock && remainingDramaRounds !== null && (
                <span className="rounded border border-amber-400/35 bg-amber-500/[0.10] px-1 py-px text-[9px] font-extrabold text-amber-200 whitespace-nowrap">
                  잔여 {remainingDramaRounds}R
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-400 tabular-nums">
              {isDramaShock && dramaOriginClubName && (
                <span className="font-bold text-rose-200/90">
                  전 {dramaOriginClubName}
                </span>
              )}
              <span>ATT {player.att}</span>
              <span>MID {player.mid}</span>
              <span>DEF {player.def}</span>
              <span>STA {player.stamina}</span>
              {quickChemDelta !== 0 && (
                <span
                  className={`rounded border px-1 py-px text-[9.5px] font-extrabold whitespace-nowrap ${
                    quickChemDelta > 0
                      ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-300'
                      : 'border-white/[0.07] bg-white/[0.02] text-slate-500'
                  }`}
                >
                  케미 {quickChemDelta > 0 ? `+${quickChemDelta}` : quickChemDelta}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 tabular-nums">
            <span
              className={`hidden sm:inline-block rounded border px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap ${
                comparison.verdict === 'upgrade'
                  ? 'border-emerald-400/30 bg-emerald-500/[0.10] text-emerald-300'
                  : comparison.verdict === 'even'
                    ? 'border-sky-400/30 bg-sky-500/[0.10] text-sky-300'
                    : 'border-white/[0.06] bg-white/[0.02] text-slate-500'
              }`}
            >
              {comparison.deltaBadge}
            </span>

            <span
              className={`font-display text-xl font-black w-7 text-right ${getHeroOvrColor(player.ovr)}`}
            >
              {player.ovr}
            </span>

            <div className="text-right min-w-[52px]">
              <div
                className={`text-xs font-black whitespace-nowrap ${
                  isEmergencyFree
                    ? 'text-emerald-300'
                    : canAfford
                      ? 'text-white'
                      : 'text-rose-300'
                }`}
              >
                {isEmergencyFree ? '€0' : `€${signingBonusM}M`}
              </div>
              <div className="text-[9.5px] text-slate-500 whitespace-nowrap">
                {isEmergencyFree ? '비상 자원' : '계약금'}
              </div>
            </div>
          </div>
        </div>
      </button>
    );
  };

  const renderContractDesk = (item: EnrichedFaListing, isMobileSheet = false) => {
    const {
      player,
      signingBonusM,
      isEmergencyFree,
      isRecentlyReleased,
      isRareVeteran,
      isDramaShock,
      dramaOriginClubName,
      dramaExpiresInRounds,
      managerFitBonus,
    } = item;
    const canAfford = cashM >= signingBonusM;
    const afterCashM = cashM - signingBonusM;
    const remainingDramaRounds =
      typeof dramaExpiresInRounds === 'number' ? dramaExpiresInRounds : null;
    const comparison = compareWithUserStarter(
      player,
      state.starters,
      state.bench,
      compareOverrideId,
    );
    const canExecuteSign =
      !editLocked &&
      remainingSignings > 0 &&
      canAfford &&
      (!needsRelease || Boolean(selectedReleaseId));

    const traitName = state.manager.traitId
      ? (MANAGER_TRAITS[state.manager.traitId]?.name ?? '감독 궁합')
      : null;

    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#101723] text-slate-100 ${
          isMobileSheet ? '' : 'lg:flex lg:flex-col lg:h-full lg:min-h-0'
        }`}
      >
        {/* Top Accent */}
        <div
          className={`h-[2px] w-full shrink-0 ${
            isDramaShock
              ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-rose-400'
              : isRecentlyReleased
                ? 'bg-gradient-to-r from-amber-400 via-rose-400/85 to-amber-300'
                : isEmergencyFree
                  ? 'bg-emerald-400'
                  : 'bg-gradient-to-r from-emerald-400/80 to-sky-400/75'
          }`}
        />

        {/* Slim Free Agent Header (shrink-0) */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0d1420] px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span
                className={`rounded border px-1 py-px text-[9px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[player.position]}`}
              >
                {player.mainPositions[0] ?? player.position}
              </span>
              <CountryFlagSvg code={player.nationalityCode} size="xs" />
              <button
                type="button"
                onClick={() => setInspectedPlayer(player)}
                className="text-[13px] font-black text-white truncate hover:underline underline-offset-2 cursor-pointer text-left"
              >
                {player.name}
              </button>
              {managerFitBonus > 0 && (
                <span
                  title={traitName ? `감독 궁합 일치 (${traitName})` : '감독 궁합'}
                  className="rounded border border-amber-400/35 bg-amber-500/[0.12] px-1 py-px text-[8.5px] font-bold text-amber-200 whitespace-nowrap shrink-0"
                >
                  ★궁합
                </span>
              )}
            </div>

            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400 tabular-nums truncate">
              {isDramaShock ? (
                <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/45 bg-rose-500/[0.15] px-1 py-px text-[8.5px] font-black text-amber-200 whitespace-nowrap shrink-0">
                  <Flame className="w-2.5 h-2.5 text-rose-300 shrink-0" />
                  라커룸 불화 · 계약 해지
                  {remainingDramaRounds !== null ? ` · ${remainingDramaRounds}R` : ''}
                </span>
              ) : isRecentlyReleased ? (
                <span className="rounded border border-amber-400/40 bg-amber-500/[0.14] px-1 py-px text-[8.5px] font-black text-amber-200 whitespace-nowrap shrink-0">
                  최근 방출
                </span>
              ) : isEmergencyFree ? (
                <span className="rounded border border-emerald-400/40 bg-emerald-500/[0.14] px-1 py-px text-[8.5px] font-black text-emerald-200 whitespace-nowrap shrink-0">
                  비상 €0
                </span>
              ) : isRareVeteran ? (
                <span className="rounded border border-sky-400/35 bg-sky-500/[0.12] px-1 py-px text-[8.5px] font-black text-sky-200 whitespace-nowrap shrink-0">
                  베테랑 FA
                </span>
              ) : null}
              <span className="truncate">
                {getPlayerAge(player)}세
                {isDramaShock && dramaOriginClubName
                  ? ` · 전 ${dramaOriginClubName}`
                  : player.formerClubs && player.formerClubs.length > 0
                    ? ` · 전 ${player.formerClubs[player.formerClubs.length - 1]}`
                    : ' · 자유계약'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right tabular-nums">
              <div
                className={`font-display text-xl font-black leading-none ${getHeroOvrColor(player.ovr)}`}
              >
                {player.ovr}
              </div>
              <div className="text-[8.5px] font-bold tracking-wider text-slate-500">
                OVR
              </div>
            </div>
            {isMobileSheet && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="계약 데스크 닫기"
                className="modal-close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mode Switch (shrink-0) */}
        {activePreview && (
          <div className="shrink-0 px-2.5 pt-1.5 pb-1">
            <MarketInspectorModeSwitch
              mode={inspectorMode}
              onChange={setInspectorMode}
              chemDelta={
                customPreviewSlot !== null ? activePreview.chemDelta : 0
              }
            />
          </div>
        )}

        {/* Center Body: Fit-to-View Pitch (zero scroll on lg:) OR Scrollable Analysis */}
        {inspectorMode === 'preview' && activePreview ? (
          <div
            className={`px-2.5 pb-1.5 ${
              isMobileSheet
                ? 'space-y-1.5'
                : 'lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden'
            }`}
          >
            <FormationSynergyPreviewPitch
              candidate={player}
              formation={state.formation}
              preview={activePreview}
              originalStarters={state.starters}
              originalBench={state.bench}
              previewActive={customPreviewSlot !== null}
              managerTraitId={state.manager.traitId}
              tactic={activeTactic}
              staffCoachId={staffCoachId}
              adaptationMatches={adaptationMatches}
              hasCustomSlot={customPreviewSlot !== null}
              onSelectSlot={(slot) => setCustomPreviewSlot(slot)}
              onResetSlot={() => setCustomPreviewSlot(null)}
              onInspectPlayer={setInspectedPlayer}
              onPickReleasePlayerId={
                needsRelease && remainingSignings > 0 && !editLocked
                  ? (pid) => {
                      const isSoleGkLocked =
                        squadList.find((x) => x.player.id === pid)?.player
                          .position === 'GK' &&
                        gkCount <= 1 &&
                        player.position !== 'GK';
                      if (!isSoleGkLocked) {
                        setSelectedReleaseId(pid);
                      }
                    }
                  : undefined
              }
              selectedReleasePlayerId={selectedReleaseId}
              fitToView
            />
          </div>
        ) : (
          <div
            className={`px-2.5 pb-2 space-y-2.5 ${
              isMobileSheet
                ? ''
                : 'lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain'
            }`}
          >
            {activePreview && (
              <MarketPreviewSummaryStrip
                preview={activePreview}
                managerTraitId={state.manager.traitId}
                previewActive={customPreviewSlot !== null}
              />
            )}
            <CompactFourStats player={player} />
            <StarterHeadToHeadCard
              target={player}
              comparison={comparison}
              squadOptions={compareSquadOptions}
              selectedComparePlayerId={compareOverrideId}
              onSelectComparePlayerId={setCompareOverrideId}
            />
          </div>
        )}

        {/* Compact Contract Terms + 16/16 Release Picker + Sign CTA Footer (shrink-0) */}
        <div className="shrink-0 border-t border-white/[0.07] bg-[#0d1420] px-2.5 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] tabular-nums">
            <div className="flex items-center gap-1.5 text-slate-400 whitespace-nowrap">
              <span>
                이적료 <strong className="text-emerald-300">€0</strong>
              </span>
              <span className="text-slate-600">·</span>
              <span>
                계약금{' '}
                <strong
                  className={
                    isEmergencyFree
                      ? 'text-emerald-300'
                      : canAfford
                        ? 'text-white'
                        : 'text-rose-300'
                  }
                >
                  {isEmergencyFree ? '€0' : `€${signingBonusM}M`}
                </strong>
              </span>
            </div>
            <div className="whitespace-nowrap text-slate-400">
              예산{' '}
              <span
                className={`font-extrabold ${
                  canAfford ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                €{cashM}M → €{afterCashM}M
              </span>
            </div>
          </div>

          {isDramaShock && (
            <div className="truncate rounded border border-rose-400/25 bg-rose-500/[0.08] px-2 py-0.5 text-[9.5px] font-semibold text-amber-200/95">
              ⚠ 합류 시 초기 사기 -2 · 타 빅클럽 경쟁 중
            </div>
          )}

          {/* Compact 1-Line 16-Man Swap Release Selector (synced with pitch-click release picker) */}
          {needsRelease && remainingSignings > 0 && !editLocked && (
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-amber-300/90 whitespace-nowrap shrink-0">
                교체 방출(16/16)
              </span>
              <select
                aria-label="교체 방출할 1군 선수 선택"
                value={selectedReleaseId ?? ''}
                onChange={(e) =>
                  setSelectedReleaseId(e.target.value ? e.target.value : null)
                }
                className="flex-1 min-w-0 rounded-md border border-white/[0.1] bg-[#090e17] px-2 py-1 text-[11px] font-semibold text-slate-100 focus:border-emerald-400/60 focus:outline-none"
              >
                <option value="">방출할 선수 선택 (피치 클릭 지정 가능)</option>
                {squadList.map(({ player: sqPlayer, isStarter }) => {
                  const isSoleGkLocked =
                    sqPlayer.position === 'GK' &&
                    gkCount <= 1 &&
                    player.position !== 'GK';
                  const isLoanLocked = Boolean(sqPlayer.isLoanedIn);
                  const disabled = isSoleGkLocked || isLoanLocked;
                  return (
                    <option
                      key={sqPlayer.id}
                      value={sqPlayer.id}
                      disabled={disabled}
                    >
                      [{isStarter ? '선발' : '벤치'}]{' '}
                      {sqPlayer.mainPositions[0] ?? sqPlayer.position}{' '}
                      {sqPlayer.name} (OVR {sqPlayer.ovr})
                      {isSoleGkLocked
                        ? ' 🔒유일 GK'
                        : isLoanLocked
                          ? ' 🔒임대'
                          : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Sign Contract CTA */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInspectedPlayer(player)}
              className="btn-ghost min-h-8 px-2.5 text-[11px] whitespace-nowrap"
            >
              상세
            </button>

            <button
              type="button"
              disabled={!canExecuteSign}
              onClick={() => handleSignContract(item)}
              className={`flex-1 min-h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 text-[11.5px] font-extrabold whitespace-nowrap transition-colors tabular-nums ${
                canExecuteSign
                  ? 'border-emerald-400/50 bg-emerald-500/[0.16] text-emerald-100 hover:border-emerald-300/75 hover:bg-emerald-500/[0.25] hover:text-white cursor-pointer'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
              }`}
            >
              {remainingSignings <= 0 ? (
                '시즌 FA 한도(2/2명) 완료'
              ) : !canAfford ? (
                `예산 부족 (€${signingBonusM}M 필요)`
              ) : needsRelease && !selectedReleaseId ? (
                '위에서 교체 방출 선수 선택'
              ) : (
                <>
                  <FileSignature className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    계약서 서명 · {isEmergencyFree ? '€0' : `€${signingBonusM}M`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="always-fa-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !inspectedPlayer) {
          onClose();
        }
      }}
    >
      <ModalBodyLock active />
      {/* FIXED APP-SHELL CONTAINER: 92dvh x 1440px max, zero outer scroll jitter */}
      <div className="modal-panel relative flex h-[92dvh] max-h-[94dvh] lg:h-[92dvh] lg:max-h-[94dvh] w-[96vw] max-w-[1440px] flex-col overflow-hidden touch-pan-y border-white/[0.1] bg-[#0b111b] text-slate-100 break-keep">
        {/* ═══════════ SLIM 1-LINE PC BROADCAST HEADER HUD (Mobile keeps clean 2-row stack) ═══════════ */}
        <div className="shrink-0 border-b border-white/[0.08] bg-[#0e1522]">
          <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 rounded-full bg-emerald-400 ring-4 ring-emerald-400/15 shrink-0"
                aria-hidden="true"
              />
              <h2
                id="always-fa-modal-title"
                className="text-sm sm:text-[15px] font-extrabold tracking-tight text-white truncate whitespace-nowrap"
              >
                상시 자유계약(FA) 시장
              </h2>

              {/* PC (lg+) Center Broadcast Metrics Strip integrated into same 1-line header */}
              <div className="hidden lg:flex items-center divide-x divide-white/[0.08] border-l border-white/[0.12] pl-2.5 ml-1 text-[11.5px] tabular-nums min-w-0">
                <div className="flex items-center gap-1.5 pr-2.5 whitespace-nowrap">
                  <span className="text-slate-500 font-semibold">FA 기회</span>
                  <span
                    className={`font-extrabold ${
                      remainingSignings > 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {remainingSignings}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 whitespace-nowrap">
                  <span className="text-slate-500 font-semibold">예산</span>
                  <span className="font-extrabold text-white">€{cashM}M</span>
                  {activeListing && remainingSignings > 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-extrabold ${
                        cashM >= activeListing.signingBonusM
                          ? 'text-sky-300'
                          : 'text-rose-300'
                      }`}
                    >
                      <ArrowRight className="w-3 h-3 opacity-70" />€
                      {cashM - activeListing.signingBonusM}M
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 px-2.5 whitespace-nowrap">
                  <span className="text-slate-500 font-semibold">스쿼드</span>
                  <span className="font-extrabold text-slate-100">
                    {totalSquadCount}/16
                  </span>
                  <span className="text-[10.5px] font-bold text-slate-400">
                    (GK {gkCount})
                  </span>
                </div>

                <div className="flex items-center gap-1 pl-2.5 whitespace-nowrap">
                  <RefreshCw className="w-3 h-3 text-sky-400/80 shrink-0" />
                  <span className="text-slate-400 font-semibold">
                    {roundsUntilRotation !== null
                      ? `로테이션 ${roundsUntilRotation}R`
                      : '로테이션 완료'}
                  </span>
                </div>
              </div>

              {(season.budgetState?.ffpTier ?? 0) >= 2 && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/[0.12] px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 whitespace-nowrap shrink-0">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  FFP 2단계 허용
                </span>
              )}
            </div>

            <button
              type="button"
              aria-label="닫기"
              onClick={onClose}
              className="modal-close h-7 w-7 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile/Tablet (< lg) 2nd-row Instrument HUD (360px safe) */}
          <div className="lg:hidden flex flex-wrap items-center divide-x divide-white/[0.08] border-t border-white/[0.06] bg-[#090e17] px-2 sm:px-3.5 py-1 text-[11px] sm:text-xs tabular-nums">
            <div className="flex items-center gap-1.5 px-2 py-0.5 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">FA 영입 기회</span>
              <span
                className={`font-extrabold ${
                  remainingSignings > 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {remainingSignings}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-2 py-0.5 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">예산</span>
              <span className="font-extrabold text-white">€{cashM}M</span>
              {activeListing && remainingSignings > 0 && (
                <span
                  className={`inline-flex items-center gap-1 font-extrabold ${
                    cashM >= activeListing.signingBonusM
                      ? 'text-sky-300'
                      : 'text-rose-300'
                  }`}
                >
                  <ArrowRight className="w-3 h-3 opacity-70" />€
                  {cashM - activeListing.signingBonusM}M
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 px-2 py-0.5 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">스쿼드</span>
              <span className="font-extrabold text-slate-100">
                {totalSquadCount}/16
              </span>
              <span className="text-[10.5px] font-bold text-slate-400">
                (GK {gkCount})
              </span>
            </div>

            <div className="flex items-center gap-1 px-2 py-0.5 whitespace-nowrap">
              <RefreshCw className="w-3 h-3 text-sky-400/80 shrink-0" />
              <span className="text-slate-400 font-semibold">
                {roundsUntilRotation !== null
                  ? `다음 로테이션까지 ${roundsUntilRotation}R`
                  : '시즌 로테이션 완료'}
              </span>
            </div>
          </div>
        </div>

        {/* ═══════════ SLIM POSITION & SMART QUICK FILTER BAR (shrink-0) ═══════════ */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0c131f] px-3.5 sm:px-4 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#070b12] p-0.5">
              {POS_FILTERS.map((f) => {
                const active = posFilter === f.id;
                const cnt =
                  f.id === 'ALL'
                    ? listings.length
                    : listings.filter((l) => l.player.position === f.id).length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setPosFilter(f.id);
                      setSelectedReleaseId(null);
                    }}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#182334] text-white border border-white/[0.12]'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label} <span className="opacity-65">{cnt}</span>
                  </button>
                );
              })}
            </div>

            {/* 3 Smart Quick Filter Toggles */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setOnlyAffordable((v) => !v)}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  onlyAffordable
                    ? 'border-sky-400/50 bg-sky-500/[0.16] text-sky-100'
                    : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                }`}
              >
                내 예산 내
              </button>
              <button
                type="button"
                onClick={() => setOnlyManagerFit((v) => !v)}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  onlyManagerFit
                    ? 'border-amber-400/50 bg-amber-500/[0.16] text-amber-100'
                    : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                }`}
              >
                ★ 감독 궁합
              </button>
              <button
                type="button"
                onClick={() => setOnlyChemBoost((v) => !v)}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  onlyChemBoost
                    ? 'border-emerald-400/50 bg-emerald-500/[0.16] text-emerald-100'
                    : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                }`}
              >
                케미 상승
              </button>
            </div>
          </div>

          <span className="hidden xl:inline text-[10.5px] text-slate-400 whitespace-nowrap">
            이적료 <strong className="text-slate-200">€0</strong> · ↑/↓ 키 빠른 탐색
          </span>
        </div>

        {/* ═══════════ SIGNED CONTRACT CONFIRMATION BANNER (shrink-0) ═══════════ */}
        {signedReceipt && (
          <div
            className={`shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/30 bg-emerald-500/[0.10] px-3.5 sm:px-4 py-1.5 text-xs ${
              isJustSignedPulse ? 'market-signed-pop' : ''
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300 shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="font-extrabold text-emerald-100 break-keep">
                계약 체결 완료 · {signedReceipt.playerName} (
                {signedReceipt.positionLabel} {signedReceipt.ovr}) 스쿼드 합류 (
                {signedReceipt.bonusM === 0
                  ? '비상 €0'
                  : `계약금 €${signedReceipt.bonusM}M`}
                )
                {signedReceipt.releasedName
                  ? ` · ${signedReceipt.releasedName} [최근 방출] 이동`
                  : ''}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/[0.15] px-2 py-0.5 text-[10px] font-black text-emerald-200 whitespace-nowrap shrink-0">
              <CheckCircle2 className="w-3 h-3" />
              서명 완료
            </span>
          </div>
        )}

        {/* ═══════════ REBALANCED DUAL-PANE APP-SHELL BODY (flex-1 list + fixed 400~430px Fit-to-View pitch) ═══════════ */}
        {orderedVisibleListings.length === 0 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center px-4">
            <div className="empty-state py-10 text-xs max-w-md w-full">
              선택한 필터 조건에 맞는 자유계약 선수가 없습니다. 퀵 필터를 해제해보세요.
            </div>
          </div>
        ) : (
          <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y lg:overflow-hidden lg:flex lg:flex-row lg:divide-x lg:divide-white/[0.08]">
            {/* Left (flex-1 ~60%): Spacious FA list on Desktop, natural flow on Mobile */}
            <div className="px-3.5 sm:px-4 pt-3 pb-5 space-y-3.5 lg:flex-1 lg:min-w-0 lg:h-full lg:overflow-y-auto lg:overscroll-contain">
              {dramaShockListings.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="hud-title hud-title--gold text-xs sm:text-[13px] font-extrabold text-amber-100 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      라커룸 불화 · 계약 해지 주전 ({dramaShockListings.length})
                    </h3>
                    <span className="text-[10.5px] font-bold text-rose-300/90 whitespace-nowrap">
                      한정 기간 · 타 빅클럽 경쟁
                    </span>
                  </div>
                  <div className="space-y-2">
                    {dramaShockListings.map((item) => renderFaListItem(item))}
                  </div>
                </section>
              )}

              {recentlyReleasedListings.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="hud-title hud-title--gold text-xs sm:text-[13px] font-extrabold text-amber-100 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      최근 방출 스포트라이트 ({recentlyReleasedListings.length})
                    </h3>
                    <span className="text-[10.5px] text-slate-400 whitespace-nowrap">
                      방금 FA 풀 합류
                    </span>
                  </div>
                  <div className="space-y-2">
                    {recentlyReleasedListings.map((item) =>
                      renderFaListItem(item),
                    )}
                  </div>
                </section>
              )}

              {regularFaListings.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="hud-title text-xs sm:text-[13px] font-extrabold text-white">
                      자유계약(FA) 선수 풀 ({regularFaListings.length})
                    </h3>
                    <span className="text-[10.5px] text-slate-400 whitespace-nowrap">
                      선택 시 계약 · 케미 프리뷰
                    </span>
                  </div>
                  <div className="space-y-2">
                    {regularFaListings.map((item) => renderFaListItem(item))}
                  </div>
                </section>
              )}
            </div>

            {/* Right (Fixed 400~430px Desktop): Fit-to-View Contract Desk & Squad Chem Preview */}
            <div className="hidden lg:flex lg:flex-col lg:w-[400px] xl:w-[430px] lg:shrink-0 lg:h-full lg:overflow-hidden p-2.5 bg-[#0a1019]/50">
              {activeListing ? (
                renderContractDesk(activeListing, false)
              ) : (
                <div className="rounded-xl border border-white/[0.08] bg-[#101723] p-6 text-center space-y-2">
                  <UserCheck className="w-5 h-5 text-emerald-400/80 mx-auto" />
                  <div className="text-sm font-extrabold text-white">
                    자유계약 선수를 선택하세요
                  </div>
                  <p className="text-xs text-slate-400">
                    동포지션 1:1 비교와 내 스쿼드 케미 프리뷰를 확인하고 즉시 서명할 수 있습니다.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Slim Clean Footer (shrink-0) */}
        <div className="modal-footer shrink-0 justify-between border-white/[0.08] bg-[#0e1522] py-1.5 px-3.5 sm:px-4">
          <span className="text-[10.5px] text-slate-400 truncate">
            실존 미할당 선수 풀 · 전역 중복 0% 보장
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost min-h-7 px-3.5 text-xs whitespace-nowrap"
          >
            닫기
          </button>
        </div>

        {/* ═══════════ MOBILE BOTTOM-SHEET CONTRACT DESK & CHEM PREVIEW ═══════════ */}
        {mobileSheetOpen && activeListing && (
          <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-[rgba(4,7,12,0.74)] p-2.5 lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSheetOpen(false);
            }}
          >
            <div className="modal-scroll w-full max-w-lg max-h-[86dvh] overflow-y-auto overscroll-contain touch-pan-y">
              {renderContractDesk(activeListing, true)}
            </div>
          </div>
        )}
      </div>

      {inspectedPlayer && (
        <PlayerDetailModal
          player={inspectedPlayer}
          onClose={() => setInspectedPlayer(null)}
        />
      )}
    </div>
  );
}
