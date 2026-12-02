import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FORMATION_LIST, FORMATIONS } from '../../../data/formations';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../../data/managerTraits';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import {
  formatFfpBadgeSummary,
  isFfpTierEmbargoWindow,
} from '../../../engine/budgetEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
  computeTradeSwapPreview,
} from '../../../engine/chemistryEngine';
import {
  optimizeBestLineup,
  remapStartersForFormation,
} from '../../../engine/lineupOptimizer';
import {
  evaluatePositionFit,
  formatMainPositions,
} from '../../../engine/positionEngine';
import { TACTIC_LIST } from '../../../engine/tacticEngine';
import {
  analyzeClubPositionNeeds,
  buildTradeClubOfferForClub,
  computePlayerMarketValueM,
  computePlayerTradePoints,
  evaluateTradePackage,
  selectAutoFillerPlayers,
} from '../../../engine/transferEngine';
import type { PlayerConditionMap } from '../../../types/condition';
import type {
  AwakeningPremonitionRecord,
  FormationId,
  IncomingTradeOffer,
  ManagerTraitId,
  StaffCoachId,
  TransferClubOffer,
  TransferTargetPlayer,
} from '../../../types/game';
import type { TacticId } from '../../../types/league';
import type { MpSquadInput, MpTradeResultNote } from '../../../types/mpLeague';
import {
  getCardTier,
  LEAGUE_LABELS,
  type Player,
  type Position,
} from '../../../types/player';
import { CashSweetenerControl } from '../../common/CashSweetenerControl';
import { CountryFlagSvg } from '../../common/CountryFlagSvg';
import { InfoHelpButton } from '../../common/InfoHelpButton';
import { JerseySvg } from '../../common/JerseySvg';
import { ManagerTraitBadgeCard } from '../../common/ManagerTraitBadgeCard';
import { PitchBoard } from '../../common/PitchBoard';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { PlayerNameButton } from '../../common/PlayerNameButton';
import { TradeSwapPreviewCard } from '../../transfer/TradeSwapPreviewCard';

export interface MpCounterTradePayload {
  offerId: string;
  sendPlayerId?: string;
  userSentPlayerIds: string[];
  aiTargetPlayerIds: string[];
  aiFillerPlayerIds: string[];
  cashOfferM?: number;
}

export interface MpLeagueTransferModalProps {
  windowIndex: number;
  offers: IncomingTradeOffer[];
  offerClubs?: Record<string, TransferClubOffer>;
  attemptsLeft: number;
  tradeNote: MpTradeResultNote | null;
  myStarters: Player[];
  myBench: Player[];
  myRank?: number;
  leagueSize?: number;
  conditionMap?: PlayerConditionMap;
  busy: boolean;
  done: boolean;
  waitingNames: string[];
  onAccept: (offerId: string) => void;
  onReject: (offerId: string) => void;
  onCounter: (payload: MpCounterTradePayload) => void;
  onSaveSquad?: (next: MpSquadInput) => void;
  onFinish: () => void;
  myFormation?: FormationId;
  myTactic?: TacticId;
  managerTraitId?: ManagerTraitId | null;
  availableCashM?: number;
  ffpTier?: 0 | 1 | 2;
  ffpChemPenalty?: number;
  staffCoachId?: StaffCoachId | null;
  focusedPlayerIds?: string[];
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  playerAdaptationMatches?: Record<string, number>;
}

type MpTransferTab = 'offers' | 'tactics';
type PickerViewMode = 'formation' | 'list';
type PosFilter = 'ALL' | Position;

interface SlotRef {
  area: 'starter' | 'bench';
  index: number;
}

const POS_BADGE_KO: Record<Position, string> = {
  GK: 'GK',
  DF: 'DF',
  MF: 'MF',
  FW: 'FW',
};

function slotKey(ref: SlotRef): string {
  return `${ref.area}:${ref.index}`;
}

function shortPitchName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 7) return trimmed;
  const parts = trimmed.split(' ');
  const last = parts[parts.length - 1] ?? trimmed;
  return last.length <= 8 ? last : trimmed.slice(0, 7);
}

function renderMyManagerFitBadge(
  player: Player,
  managerTraitId: ManagerTraitId | null | undefined,
  variant: 'pill' | 'short' | 'star' = 'short',
) {
  const syn = evaluateManagerPlayerSynergy(player, managerTraitId);
  if (syn.bonus <= 0) return null;
  const traitName = managerTraitId
    ? (MANAGER_TRAITS[managerTraitId]?.name ?? '내 감독 특성')
    : '내 감독 특성';
  const tip = `내 감독 궁합 일치 (${traitName}) · ${syn.reason ?? '+1 OVR'}`;
  if (variant === 'star') {
    return (
      <span
        title={tip}
        className="text-[8.5px] sm:text-[9px] font-bold text-amber-300 leading-none shrink-0 drop-shadow-[0_0_2px_rgba(251,191,36,0.45)]"
      >
        ★
      </span>
    );
  }
  return (
    <span
      title={tip}
      className="inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 rounded border border-amber-400/45 bg-amber-950/60 px-1 py-px text-[9px] font-bold text-amber-200 leading-none"
    >
      ★ {variant === 'pill' ? '내 감독 궁합' : '감독 궁합'}
    </span>
  );
}

function assignPartnerSquadToFormation(
  formationId: FormationId,
  targets: TransferTargetPlayer[],
): {
  starters: (TransferTargetPlayer | null)[];
  bench: TransferTargetPlayer[];
} {
  const config = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const slots = config.slots;
  const taggedStarters = targets.filter((t) => t.isStarter === true);
  const taggedBench = targets.filter((t) => t.isStarter === false);
  if (taggedStarters.length === slots.length) {
    return { starters: taggedStarters, bench: taggedBench };
  }

  const assigned: (TransferTargetPlayer | null)[] = Array.from(
    { length: slots.length },
    () => null,
  );
  const usedIds = new Set<string>();
  const gkSlotIdx = slots.findIndex((s) => s.position === 'GK');
  if (gkSlotIdx >= 0) {
    const bestGk = [...targets]
      .filter((t) => t.player.position === 'GK')
      .sort((a, b) => b.player.ovr - a.player.ovr)[0];
    if (bestGk) {
      assigned[gkSlotIdx] = bestGk;
      usedIds.add(bestGk.player.id);
    }
  }
  for (let idx = 0; idx < slots.length; idx += 1) {
    if (assigned[idx] !== null) continue;
    const slot = slots[idx];
    let bestTarget: TransferTargetPlayer | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const t of targets) {
      if (usedIds.has(t.player.id)) continue;
      if (t.player.position === 'GK' && slot.position !== 'GK') continue;
      const fit = evaluatePositionFit(t.player, slot.subPosition, null);
      const fitBonus =
        fit.fit === 'main' ? 18 : fit.fit === 'secondary' ? 8 : -8;
      const score = fit.effectiveOvr + fitBonus;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = t;
      }
    }
    if (bestTarget) {
      assigned[idx] = bestTarget;
      usedIds.add(bestTarget.player.id);
    }
  }
  return {
    starters: assigned,
    bench: targets.filter((t) => !usedIds.has(t.player.id)),
  };
}

export function MpLeagueTransferModal({
  windowIndex,
  offers,
  offerClubs,
  attemptsLeft,
  tradeNote,
  myStarters,
  myBench,
  myRank = 10,
  leagueSize = 20,
  conditionMap,
  busy,
  done,
  waitingNames,
  onAccept,
  onReject,
  onCounter,
  onSaveSquad,
  onFinish,
  myFormation = '4-3-3',
  myTactic = 'balanced',
  managerTraitId = null,
  availableCashM = 0,
  ffpTier = 0,
  ffpChemPenalty = 0,
  staffCoachId = null,
  focusedPlayerIds,
  awakeningPremonitions,
  playerAdaptationMatches,
}: MpLeagueTransferModalProps) {
  useBodyScrollLock(true);
  const premonitionPlayerIds = useMemo(
    () => (awakeningPremonitions ? Object.keys(awakeningPremonitions) : undefined),
    [awakeningPremonitions],
  );
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<MpTransferTab>('offers');
  const [tacticsSelectedSlot, setTacticsSelectedSlot] =
    useState<SlotRef | null>(null);
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [pickerViewMode, setPickerViewMode] =
    useState<PickerViewMode>('formation');
  const [highlightNeeds, setHighlightNeeds] = useState(false);
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [selectedAiPlayerIds, setSelectedAiPlayerIds] = useState<string[]>([]);
  const [selectedUserSlots, setSelectedUserSlots] = useState<SlotRef[]>([]);
  const [customFillerIds, setCustomFillerIds] = useState<string[] | null>(null);
  const [cashOfferM, setCashOfferM] = useState<number>(0);
  const [showSwapPreviewOnPitch, setShowSwapPreviewOnPitch] = useState(true);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const clampedCashOfferM = Math.max(0, Math.min(cashOfferM, availableCashM));
  const ffpEmbargoActive = isFfpTierEmbargoWindow(ffpTier, windowIndex);

  const switchTab = (nextTab: MpTransferTab) => {
    setTacticsSelectedSlot(null);
    setActiveTab(nextTab);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  };

  const locked = busy || done;
  const tacticsLocked = busy;
  const noAttempts = attemptsLeft <= 0;
  const pendingCount = offers.filter((o) => o.status === 'pending').length;

  const saveTacticSquad = (patch: Partial<MpSquadInput>) => {
    if (!onSaveSquad || tacticsLocked) return;
    onSaveSquad({
      formation: patch.formation ?? myFormation,
      tactic: patch.tactic ?? myTactic,
      starters: patch.starters ?? myStarters,
      bench: patch.bench ?? myBench,
      managerTraitId: managerTraitId ?? 'tiki_taka',
    });
  };

  const handleTacticsSwap = (from: SlotRef, to: SlotRef) => {
    if (!onSaveSquad || tacticsLocked) return;
    if (from.area === to.area && from.index === to.index) return;
    const nextS = [...myStarters];
    const nextB = [...myBench];
    const getP = (r: SlotRef) =>
      r.area === 'starter' ? nextS[r.index] : nextB[r.index];
    const setP = (r: SlotRef, p: Player) => {
      if (r.area === 'starter') nextS[r.index] = p;
      else nextB[r.index] = p;
    };
    const p1 = getP(from);
    const p2 = getP(to);
    if (!p1 || !p2) return;
    setP(from, p2);
    setP(to, p1);
    setTacticsSelectedSlot(null);
    saveTacticSquad({ starters: nextS, bench: nextB });
  };

  const handleTacticsSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (!onSaveSquad || tacticsLocked) return;
    if (!tacticsSelectedSlot) {
      setTacticsSelectedSlot({ area, index });
      return;
    }
    if (
      tacticsSelectedSlot.area === area &&
      tacticsSelectedSlot.index === index
    ) {
      setTacticsSelectedSlot(null);
      return;
    }
    handleTacticsSwap(tacticsSelectedSlot, { area, index });
  };

  const handleTacticsAutoOptimize = () => {
    if (!onSaveSquad || tacticsLocked) return;
    const opt = optimizeBestLineup(
      myStarters,
      myBench,
      myFormation,
      myTactic,
      managerTraitId,
    );
    const nextS = opt.starters.filter((p): p is Player => Boolean(p));
    const nextB = opt.bench.filter((p): p is Player => Boolean(p));
    if (nextS.length === 11) {
      setTacticsSelectedSlot(null);
      saveTacticSquad({ starters: nextS, bench: nextB });
    }
  };

  const formationSlots = (FORMATIONS[myFormation] ?? FORMATIONS['4-3-3']).slots;

  const myChemistry = useMemo(
    () =>
      calculateChemistry(myFormation, myStarters, myTactic, managerTraitId, undefined, {
        staffCoachId,
        ffpChemPenalty,
        adaptationMatches: playerAdaptationMatches,
      }),
    [
      myFormation,
      myStarters,
      myTactic,
      managerTraitId,
      staffCoachId,
      ffpChemPenalty,
      playerAdaptationMatches,
    ],
  );
  const myRatings = useMemo(
    () =>
      calculateTeamRatings(
        myFormation,
        myStarters,
        myChemistry.total,
        managerTraitId,
        myChemistry.slotSynergies,
        myTactic,
        staffCoachId,
      ),
    [
      myFormation,
      myStarters,
      myChemistry.total,
      myChemistry.slotSynergies,
      managerTraitId,
      myTactic,
      staffCoachId,
    ],
  );
  const selectedUserSlotKeys = useMemo(
    () => new Set(selectedUserSlots.map((s) => slotKey(s))),
    [selectedUserSlots],
  );

  const userRosterEntries = useMemo(() => {
    const entries: {
      ref: SlotRef;
      key: string;
      player: Player;
      slotLabel: string;
      isStarter: boolean;
    }[] = [];
    myStarters.forEach((p, idx) => {
      if (p) {
        const ref: SlotRef = { area: 'starter', index: idx };
        entries.push({
          ref,
          key: slotKey(ref),
          player: p,
          slotLabel: formationSlots[idx]?.label ?? `S${idx + 1}`,
          isStarter: true,
        });
      }
    });
    myBench.forEach((p, idx) => {
      if (p) {
        const ref: SlotRef = { area: 'bench', index: idx };
        entries.push({
          ref,
          key: slotKey(ref),
          player: p,
          slotLabel: p.mainPositions[0] ?? p.position,
          isStarter: false,
        });
      }
    });
    return entries;
  }, [myStarters, myBench, formationSlots]);

  const userSquadPlayers = useMemo(
    () => userRosterEntries.map((e) => e.player),
    [userRosterEntries],
  );

  // Active incoming offer being countered (auto-exits if offer is no longer pending)
  const activeOffer = useMemo(
    () =>
      counterOfferId
        ? offers.find((o) => o.id === counterOfferId && o.status === 'pending') ??
          null
        : null,
    [counterOfferId, offers],
  );

  const activeClubOffer: TransferClubOffer | null = useMemo(() => {
    if (!activeOffer) return null;
    const fromHost = offerClubs?.[activeOffer.id];
    if (fromHost) return fromHost;
    return buildTradeClubOfferForClub({
      club: activeOffer.club,
      leagueId: activeOffer.leagueId,
      clubRank: activeOffer.clubRank,
      leagueSize: activeOffer.leagueSize,
      currentRound: 1,
      totalRounds: 38,
      windowIndex,
      userRank: myRank,
      userLeagueSize: leagueSize,
      isUserLeague: false,
      aiRoster: activeOffer.aiOffersPlayers,
      allPlayerStats: {},
      ownedIds: new Set(userSquadPlayers.map((p) => p.id)),
      excludeIds: new Set(userSquadPlayers.map((p) => p.id)),
    });
  }, [activeOffer, offerClubs, windowIndex, myRank, leagueSize, userSquadPlayers]);

  const partnerFormationId: FormationId =
    activeClubOffer?.club?.formation ?? '4-3-3';
  const partnerFormationSlots = (
    FORMATIONS[partnerFormationId] ?? FORMATIONS['4-3-3']
  ).slots;

  const partnerFormationLayout = useMemo(() => {
    if (!activeClubOffer) return null;
    return assignPartnerSquadToFormation(
      partnerFormationId,
      activeClubOffer.squad,
    );
  }, [activeClubOffer, partnerFormationId]);

  const selectedAiPlayers = useMemo(() => {
    if (!activeClubOffer) return [];
    const byId = new Map(activeClubOffer.squad.map((t) => [t.player.id, t.player]));
    return selectedAiPlayerIds
      .map((id) => byId.get(id))
      .filter((p): p is Player => Boolean(p));
  }, [activeClubOffer, selectedAiPlayerIds]);

  const selectedUserPlayers = useMemo(() => {
    const byKey = new Map(userRosterEntries.map((e) => [e.key, e.player]));
    return selectedUserSlots
      .map((ref) => byKey.get(slotKey(ref)))
      .filter((p): p is Player => Boolean(p));
  }, [userRosterEntries, selectedUserSlots]);

  const neededFillerCount =
    selectedAiPlayers.length > 0
      ? Math.max(0, selectedUserPlayers.length - selectedAiPlayers.length)
      : 0;

  const optionalFillerPool = useMemo(() => {
    if (!activeClubOffer) return [];
    const targetSet = new Set(selectedAiPlayerIds);
    return activeClubOffer.squad
      .map((t) => t.player)
      .filter((p) => !targetSet.has(p.id))
      .sort((a, b) => a.ovr - b.ovr);
  }, [activeClubOffer, selectedAiPlayerIds]);

  const autoFillerPlayers = useMemo(() => {
    if (
      !activeClubOffer ||
      !activeClubOffer.club ||
      activeClubOffer.leagueId === 'LEGEND' ||
      neededFillerCount === 0
    ) {
      return [];
    }
    if (customFillerIds && customFillerIds.length === neededFillerCount) {
      const byId = new Map(optionalFillerPool.map((p) => [p.id, p]));
      const resolved = customFillerIds
        .map((id) => byId.get(id))
        .filter((p): p is Player => Boolean(p));
      if (resolved.length === neededFillerCount) return resolved;
    }
    return selectAutoFillerPlayers({
      aiRoster: activeClubOffer.squad.map((t) => t.player),
      aiTargetIds: new Set(selectedAiPlayerIds),
      userSentPlayers: selectedUserPlayers,
      neededCount: neededFillerCount,
      club: activeClubOffer.club,
      leagueId: activeClubOffer.leagueId,
      excludeIds: new Set(userSquadPlayers.map((p) => p.id)),
    });
  }, [
    activeClubOffer,
    neededFillerCount,
    customFillerIds,
    optionalFillerPool,
    selectedAiPlayerIds,
    selectedUserPlayers,
    userSquadPlayers,
  ]);

  const tradeEval = useMemo(() => {
    if (
      !activeClubOffer ||
      !activeClubOffer.club ||
      selectedAiPlayers.length === 0 ||
      selectedUserPlayers.length === 0
    ) {
      return null;
    }
    const aiRoster = activeClubOffer.squad.map((t) => t.player);
    const shockBargainIds = new Set(
      activeClubOffer.squad
        .filter((t) => t.isShockBargain)
        .map((t) => t.player.id),
    );
    return evaluateTradePackage({
      userSentPlayers: selectedUserPlayers,
      aiTargetPlayers: selectedAiPlayers,
      aiFillerPlayers: autoFillerPlayers,
      aiClub: activeClubOffer.club,
      aiRoster,
      aiNeeds: activeClubOffer.clubNeeds ?? analyzeClubPositionNeeds(aiRoster),
      userSquad: userSquadPlayers,
      userRank: myRank,
      userLeagueSize: leagueSize,
      aiClubRank: activeClubOffer.clubRank,
      aiLeagueSize: activeClubOffer.leagueSize,
      allPlayerStats: {},
      conditionMap,
      shockBargainIds,
      cashOfferM: clampedCashOfferM,
    });
  }, [
    activeClubOffer,
    selectedAiPlayers,
    selectedUserPlayers,
    autoFillerPlayers,
    userSquadPlayers,
    myRank,
    leagueSize,
    conditionMap,
    clampedCashOfferM,
  ]);

  const tradeSwapPreview = useMemo(
    () =>
      computeTradeSwapPreview({
        formationId: myFormation,
        starters: myStarters,
        bench: myBench,
        outSlots: selectedUserSlots,
        inItems: selectedAiPlayers.map((player) => ({
          player,
          isFiller: false,
        })),
        tactic: myTactic,
        managerTraitId,
        staffCoachId,
        ffpChemPenalty,
        beforeChemistry: myChemistry,
        beforeRatings: myRatings,
        cashBeforeM: availableCashM,
        cashOfferM: clampedCashOfferM,
      }),
    [
      myFormation,
      myStarters,
      myBench,
      selectedUserSlots,
      selectedAiPlayers,
      myTactic,
      managerTraitId,
      staffCoachId,
      ffpChemPenalty,
      myChemistry,
      myRatings,
      availableCashM,
      clampedCashOfferM,
    ],
  );

  const isMirrorSwapPreviewActive =
    showSwapPreviewOnPitch && tradeSwapPreview.isActive;
  const swapPairByAiId = useMemo(
    () =>
      new Map(
        tradeSwapPreview.swapPairs.map((pair) => [pair.inPlayer.id, pair]),
      ),
    [tradeSwapPreview.swapPairs],
  );
  const swapPairByUserSlotKey = useMemo(
    () =>
      new Map(tradeSwapPreview.swapPairs.map((pair) => [pair.slotKey, pair])),
    [tradeSwapPreview.swapPairs],
  );

  const highlightedNeedUserIds = useMemo(() => {
    if (!highlightNeeds || !activeClubOffer?.clubNeeds) return undefined;
    const needed = new Set(activeClubOffer.clubNeeds.neededPositions);
    const set = new Set<string>();
    for (const p of userSquadPlayers) {
      if (needed.has(p.position)) set.add(p.id);
    }
    return set;
  }, [highlightNeeds, activeClubOffer, userSquadPlayers]);

  const handleStartCounterOffer = (offer: IncomingTradeOffer) => {
    setCounterOfferId(offer.id);
    setSelectedAiPlayerIds(offer.aiOffersPlayers.map((p) => p.id));
    const preSlots: SlotRef[] = [];
    for (const req of offer.userRequestedPlayers) {
      const found = userRosterEntries.find((e) => e.player.id === req.id);
      if (found) preSlots.push(found.ref);
    }
    setSelectedUserSlots(preSlots);
    setCustomFillerIds(null);
    setCashOfferM(0);
    setShowSwapPreviewOnPitch(true);
    setPosFilter('ALL');
  };

  const handleExitCounterOffer = () => {
    setCounterOfferId(null);
    setSelectedAiPlayerIds([]);
    setSelectedUserSlots([]);
    setCustomFillerIds(null);
    setCashOfferM(0);
    setShowSwapPreviewOnPitch(true);
    setPosFilter('ALL');
  };

  const handleToggleAiPlayer = (pid: string) => {
    const target = activeClubOffer?.squad.find((t) => t.player.id === pid);
    if (target?.isCoreAceNfs && !selectedAiPlayerIds.includes(pid)) return;
    setCustomFillerIds(null);
    setSelectedAiPlayerIds((prev) => {
      if (prev.includes(pid)) return prev.filter((id) => id !== pid);
      if (prev.length >= 3) return prev;
      return [...prev, pid];
    });
  };

  const handleToggleUserSlot = (ref: SlotRef) => {
    setCustomFillerIds(null);
    const k = slotKey(ref);
    setSelectedUserSlots((prev) => {
      if (prev.some((s) => slotKey(s) === k)) {
        return prev.filter((s) => slotKey(s) !== k);
      }
      if (prev.length >= 3) return prev;
      return [...prev, ref];
    });
  };

  const handleCycleFiller = (fillerIdx: number) => {
    if (optionalFillerPool.length <= neededFillerCount) return;
    const currentIds = autoFillerPlayers.map((p) => p.id);
    const curId = currentIds[fillerIdx];
    const startIdx = optionalFillerPool.findIndex((p) => p.id === curId);
    for (let step = 1; step <= optionalFillerPool.length; step += 1) {
      const candidate =
        optionalFillerPool[(startIdx + step) % optionalFillerPool.length];
      if (!currentIds.includes(candidate.id)) {
        const nextIds = [...currentIds];
        nextIds[fillerIdx] = candidate.id;
        setCustomFillerIds(nextIds);
        return;
      }
    }
  };

  const canSubmitCounter = Boolean(
    activeOffer &&
      !locked &&
      !noAttempts &&
      !ffpEmbargoActive &&
      tradeEval &&
      !tradeEval.blockedReason &&
      tradeEval.requiredUserReleaseCount === 0 &&
      selectedAiPlayers.length > 0 &&
      selectedUserPlayers.length > 0,
  );

  const handleSubmitCounter = () => {
    if (!activeOffer || !canSubmitCounter) return;
    onCounter({
      offerId: activeOffer.id,
      sendPlayerId: selectedUserPlayers[0]?.id,
      userSentPlayerIds: selectedUserPlayers.map((p) => p.id),
      aiTargetPlayerIds: selectedAiPlayers.map((p) => p.id),
      aiFillerPlayerIds: autoFillerPlayers.map((p) => p.id),
      cashOfferM: clampedCashOfferM,
    });
    handleExitCounterOffer();
  };

  const filteredPartnerSquad = useMemo(() => {
    if (!activeClubOffer) return [];
    const list = activeClubOffer.squad;
    return posFilter === 'ALL'
      ? list
      : list.filter((t) => t.player.position === posFilter);
  }, [activeClubOffer, posFilter]);

  const filteredUserEntries = useMemo(() => {
    return posFilter === 'ALL'
      ? userRosterEntries
      : userRosterEntries.filter((e) => e.player.position === posFilter);
  }, [userRosterEntries, posFilter]);

  return (
    <div
      id="mp-league-transfer-modal"
      className="modal-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-2.5 sm:p-4"
    >
      <div className="modal-panel flex flex-col w-full max-w-6xl max-h-[92dvh] overflow-hidden rounded-2xl border border-slate-700/85 bg-[#0e141d] shadow-2xl">
        {/* Top Header — matches original TransferMarketModal.tsx */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-[#0b1018] px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/12 text-sky-300">
              <ArrowLeftRight className="h-4 w-4" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white">
                제 {windowIndex}차 트레이드 ·{' '}
                {activeOffer ? `역제안 (${activeOffer.club.shortName})` : '받은 제안'}
              </h2>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap ${
                  noAttempts
                    ? 'border-slate-700 bg-slate-900/80 text-slate-500'
                    : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                }`}
              >
                {attemptsLeft}회 남음
              </span>
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-200 tabular-nums whitespace-nowrap">
                보유 €{availableCashM}M
              </span>
              {ffpTier >= 1 && (
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] whitespace-nowrap ${
                    ffpTier === 2
                      ? ffpEmbargoActive
                        ? 'border-rose-500/45 bg-rose-500/18 font-black text-rose-200'
                        : 'border-rose-500/40 bg-rose-500/15 font-bold text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/15 font-bold text-amber-200'
                  }`}
                >
                  {formatFfpBadgeSummary(ffpTier, {
                    windowIndex,
                    isEmbargo: ffpEmbargoActive,
                  })}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {activeTab === 'offers' && activeOffer && (
              <button
                id="mp-counter-offer-back-btn"
                type="button"
                onClick={handleExitCounterOffer}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/12 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-amber-200 hover:bg-amber-500/22 hover:text-amber-100 transition cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                받은 제안으로
              </button>
            )}
            {done ? (
              <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0b1018] px-3 py-1.5 text-xs font-bold text-slate-300">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-300" />
                <span className="shrink-0">다른 감독 대기 중</span>
                {waitingNames.length > 0 && (
                  <span className="min-w-0 truncate text-slate-500">
                    {waitingNames.join(', ')}
                  </span>
                )}
              </div>
            ) : (
              <button
                id="mp-close-transfer-window-btn"
                type="button"
                disabled={busy}
                onClick={() => {
                  if (attemptsLeft > 0 && pendingCount > 0) {
                    setConfirmCloseOpen(true);
                  } else {
                    onFinish();
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 hover:text-white transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                이적시장 끝내기
              </button>
            )}
          </div>
        </div>

        {/* Mode Switcher Tabs (Offers + Squad & Tactics) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-[#0b111c] px-4 py-2">
          <button
            type="button"
            onClick={() => switchTab('offers')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === 'offers'
                ? 'bg-slate-800 text-white border border-sky-400/45 shadow-sm'
                : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-sky-300" />
            받은 트레이드 제안
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold tabular-nums ${
                pendingCount > 0
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {pendingCount}
            </span>
          </button>
          {onSaveSquad && (
            <button
              id="mp-transfer-tactics-tab"
              type="button"
              onClick={() => switchTab('tactics')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                activeTab === 'tactics'
                  ? 'bg-slate-800 text-white border border-emerald-400/45 shadow-sm'
                  : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:bg-slate-800/80 hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-300" />
              스쿼드 · 전술
            </button>
          )}
          <span className="ml-auto hidden sm:inline text-[11px] text-slate-400">
            트레이드·전술 정비 완료 후 <strong className="text-slate-200">이적시장 끝내기</strong> (전원 완료 시 진행)
          </span>
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollBodyRef}
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-5 space-y-4"
        >
          {/* Last Negotiation Result Banner */}
          {tradeNote && activeTab === 'offers' && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex items-start gap-2.5 ${
                tradeNote.success
                  ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-100'
                  : 'border-rose-500/45 bg-rose-950/30 text-rose-100'
              }`}
            >
              {tradeNote.success ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              )}
              <div className="min-w-0 text-xs sm:text-sm font-bold">
                {tradeNote.message}
              </div>
            </div>
          )}

          {/* TAB B: IN-MODAL SQUAD & TACTICS EDITOR */}
          {activeTab === 'tactics' && onSaveSquad && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-3">
                {managerTraitId && (
                  <ManagerTraitBadgeCard
                    traitId={managerTraitId}
                    starters={myStarters}
                    tactic={myTactic}
                    formation={myFormation}
                    compact
                  />
                )}

                <div className="rounded-xl border border-slate-800/90 bg-[#0b1018] p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-300">
                      포메이션 · 전술 설정
                    </span>
                    <button
                      type="button"
                      disabled={tacticsLocked}
                      onClick={handleTacticsAutoOptimize}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/12 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      빠른 선발
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {FORMATION_LIST.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        disabled={tacticsLocked}
                        onClick={() => {
                          setTacticsSelectedSlot(null);
                          const remapped = remapStartersForFormation(
                            myStarters,
                            myFormation,
                            f.id,
                            managerTraitId,
                          ).filter((p): p is Player => Boolean(p));
                          saveTacticSquad({
                            formation: f.id,
                            starters:
                              remapped.length === 11 ? remapped : myStarters,
                          });
                        }}
                        className={`rounded-lg border py-1.5 px-1 text-[10px] sm:text-[11px] font-bold cursor-pointer disabled:opacity-45 truncate transition-colors ${
                          myFormation === f.id
                            ? 'border-sky-400/55 bg-sky-500/18 text-white'
                            : 'bg-[#111822] text-slate-400 border-slate-800 hover:border-slate-600 hover:text-slate-200'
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

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">
                      기본 전술
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {TACTIC_LIST.map((t) => {
                        const isMgrPreferred = managerTraitId
                          ? MANAGER_TRAITS[managerTraitId]?.synergyTactic ===
                            t.id
                          : false;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={tacticsLocked}
                            title={
                              isMgrPreferred
                                ? `${t.name} · 감독 추천 전술`
                                : t.name
                            }
                            onClick={() => saveTacticSquad({ tactic: t.id })}
                            className={`rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-45 transition-colors ${
                              myTactic === t.id
                                ? 'border-emerald-400/55 bg-emerald-500/18 text-white'
                                : isMgrPreferred
                                  ? 'bg-[#111822] text-slate-200 border-slate-700 hover:border-slate-500 hover:text-white'
                                  : 'bg-[#111822] text-slate-400 border-slate-800 hover:border-slate-600 hover:text-slate-200'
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

                  <div className="grid grid-cols-4 gap-1.5 pt-1 text-center tabular-nums">
                    <div className="rounded-lg border border-slate-800/80 bg-[#090e15] py-1.5">
                      <div className="text-[9.5px] text-slate-500">ATT</div>
                      <div className="font-display text-xs font-bold text-white">
                        {myRatings.effectiveAtt}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/80 bg-[#090e15] py-1.5">
                      <div className="text-[9.5px] text-slate-500">MID</div>
                      <div className="font-display text-xs font-bold text-white">
                        {myRatings.effectiveMid}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/80 bg-[#090e15] py-1.5">
                      <div className="text-[9.5px] text-slate-500">DEF</div>
                      <div className="font-display text-xs font-bold text-white">
                        {myRatings.effectiveDef}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/80 bg-[#090e15] py-1.5">
                      <div className="text-[9.5px] text-slate-500">케미</div>
                      <div className="font-display text-xs font-bold text-emerald-300">
                        {myChemistry.total}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between text-xs px-0.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
                    {tacticsSelectedSlot
                      ? '교체할 선수를 클릭하세요'
                      : done
                        ? '대기 중 · 포메이션·선발·전술 수정 가능'
                        : '클릭·드래그 교환 / 우클릭·ⓘ 상세'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 tabular-nums">
                    <Zap className="w-3.5 h-3.5 text-emerald-400" />
                    OVR {Math.round(myRatings.ovr)}
                  </span>
                </div>

                <PitchBoard
                  formation={myFormation}
                  starters={myStarters}
                  bench={myBench}
                  chemistry={myChemistry}
                  managerTraitId={managerTraitId}
                  staffCoachId={staffCoachId}
                  tactic={myTactic}
                  conditionByPlayerId={conditionMap}
                  focusedPlayerIds={focusedPlayerIds}
                  premonitionPlayerIds={premonitionPlayerIds}
                  adaptationMatches={playerAdaptationMatches}
                  isolateFromGameContext
                  selectedSlot={tacticsSelectedSlot}
                  onSlotClick={handleTacticsSlotClick}
                  onSlotSwap={handleTacticsSwap}
                  onInspectPlayer={(p) => setInspectedPlayer(p)}
                  showChemLegend
                  compact
                />
              </div>
            </div>
          )}

          {/* VIEW A: INCOMING OFFERS LIST (Original TransferMarketModal Card Design) */}
          {activeTab === 'offers' && !activeOffer && (
            <div className="space-y-3">
              {offers.length === 0 ? (
                ffpEmbargoActive ? (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-950/15 px-5 py-8 text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-[11px] font-black text-rose-200">
                      FFP 2단계 예산 초과 · {windowIndex}차 이적시장 영입 동결
                    </div>
                    <div className="text-sm sm:text-base font-black text-white">
                      이번 {windowIndex}차 이적시장에서는 선수 영입이 제한됩니다
                    </div>
                    <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed break-keep">
                      FFP 2단계 제재로 1·3차 이적시장 영입이 동결되었습니다.{' '}
                      {windowIndex === 1
                        ? '2차 이적시장(1회 제한)에서 보강하거나 현재 스쿼드 전술을 정비하세요.'
                        : '현재 스쿼드와 전술 정비로 남은 리그를 마무리하세요.'}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-800 bg-[#0b111c] px-4 py-10 text-center text-xs font-bold text-slate-500">
                    이번 이적시장에 도착한 타 구단 트레이드 제안이 없습니다.
                  </div>
                )
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {offers.map((offer) => {
                    const isPending = offer.status === 'pending';
                    return (
                      <div
                        key={offer.id}
                        className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 ${
                          offer.isBlockbusterBargain && isPending
                            ? 'border-amber-400/50 bg-[#131823]'
                            : 'border-slate-800 bg-[#101827]'
                        } ${isPending ? '' : 'opacity-55'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <JerseySvg
                              primaryColor={offer.club.primaryColor}
                              secondaryColor={offer.club.secondaryColor}
                              pattern={offer.club.pattern}
                              label={offer.club.shortName}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-black text-white">
                                  {offer.club.name}
                                </span>
                                {offer.isBlockbusterBargain && (
                                  <span className="shrink-0 rounded bg-rose-500/20 border border-rose-400/45 px-1.5 py-0.5 text-[9px] font-black text-rose-200">
                                    🚨 급매
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {LEAGUE_LABELS[offer.leagueId]} {offer.clubRank}위 ·{' '}
                                {offer.club.formation}
                              </div>
                            </div>
                          </div>
                          {offer.status === 'accepted' && (
                            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                              성사됨
                            </span>
                          )}
                          {offer.status === 'rejected' && (
                            <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                              거절됨
                            </span>
                          )}
                        </div>

                        <div className="space-y-2">
                          {(() => {
                            const aiTotalTp =
                              Math.round(
                                offer.aiOffersPlayers.reduce(
                                  (sum, p) =>
                                    sum +
                                    computePlayerTradePoints({
                                      player: p,
                                      sellingClubNeeds: offer.clubNeeds,
                                      isShockBargain: Boolean(
                                        offer.isBlockbusterBargain,
                                      ),
                                      conditionMap,
                                    }).effectiveTp,
                                  0,
                                ) * 10,
                              ) / 10;
                            const userTotalTp =
                              Math.round(
                                offer.userRequestedPlayers.reduce(
                                  (sum, p) =>
                                    sum +
                                    computePlayerTradePoints({
                                      player: p,
                                      receivingClubNeeds: offer.clubNeeds,
                                      conditionMap,
                                    }).effectiveTp,
                                  0,
                                ) * 10,
                              ) / 10;
                            const tpDiff =
                              Math.round((aiTotalTp - userTotalTp) * 10) / 10;
                            const verdict =
                              tpDiff >= 4
                                ? {
                                    label: `유리 +${tpDiff} TP`,
                                    cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
                                  }
                                : tpDiff <= -4
                                  ? {
                                      label: `불리 ${tpDiff} TP`,
                                      cls: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
                                    }
                                  : {
                                      label: `균형 ${tpDiff >= 0 ? `+${tpDiff}` : tpDiff} TP`,
                                      cls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
                                    };
                            return (
                              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-800/80 bg-[#0b111c] px-2.5 py-1.5 text-[10px] tabular-nums">
                                <div className="flex flex-wrap items-center gap-1">
                                  {offer.clubNeeds?.neededPositions.map(
                                    (pos, nIdx) => (
                                      <span
                                        key={`in-need-${offer.id}-${pos}`}
                                        className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                                          nIdx === 0
                                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                            : 'bg-sky-500/15 text-sky-200 border border-sky-400/35'
                                        }`}
                                      >
                                        {nIdx === 0 ? '🔥 최우선' : '✨ 필요'}{' '}
                                        {POS_BADGE_KO[pos]}
                                      </span>
                                    ),
                                  )}
                                  {offer.isBlockbusterBargain && (
                                    <span className="whitespace-nowrap rounded bg-rose-500/20 border border-rose-400/45 px-1.5 py-0.5 text-[9px] font-black text-rose-200">
                                      🚨 급매 -35%
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 ml-auto">
                                  <span className="whitespace-nowrap text-slate-400 font-mono">
                                    영입 {aiTotalTp} vs 방출 {userTotalTp}
                                  </span>
                                  <span
                                    className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[9.5px] font-black ${verdict.cls}`}
                                  >
                                    {verdict.label}
                                  </span>
                                </div>
                              </div>
                            );
                          })()}

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {/* AI Offers */}
                            <div className="space-y-1">
                              <div className="text-[10px] font-extrabold text-emerald-300">
                                📥 받는 선수
                              </div>
                              {offer.aiOffersPlayers.map((p) => {
                                const val = computePlayerTradePoints({
                                  player: p,
                                  sellingClubNeeds: offer.clubNeeds,
                                  isShockBargain: Boolean(
                                    offer.isBlockbusterBargain,
                                  ),
                                  conditionMap,
                                });
                                const mv = computePlayerMarketValueM(p, {
                                  isShockBargain: Boolean(
                                    offer.isBlockbusterBargain,
                                  ),
                                });
                                return (
                                  <div
                                    key={p.id}
                                    className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <CountryFlagSvg
                                        code={p.nationalityCode}
                                        nationality={p.nationality}
                                        size="xs"
                                      />
                                      <PlayerNameButton
                                        onClick={() => setInspectedPlayer(p)}
                                        className="truncate text-xs font-extrabold text-white"
                                      >
                                        {p.name}
                                      </PlayerNameButton>
                                      {renderMyManagerFitBadge(
                                        p,
                                        managerTraitId,
                                        'pill',
                                      )}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-300 tabular-nums">
                                      <span className="whitespace-nowrap">
                                        {formatMainPositions(p)} · STA{' '}
                                        {p.stamina}
                                      </span>
                                      <span className="whitespace-nowrap font-black text-emerald-300">
                                        OVR {p.ovr} · €{mv}M · TP{' '}
                                        {val.effectiveTp}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* AI Requests */}
                            <div className="space-y-1">
                              <div className="text-[10px] font-extrabold text-rose-300">
                                📤 보내는 선수
                              </div>
                              {offer.userRequestedPlayers.map((p) => {
                                const val = computePlayerTradePoints({
                                  player: p,
                                  receivingClubNeeds: offer.clubNeeds,
                                  conditionMap,
                                });
                                const mv = computePlayerMarketValueM(p);
                                return (
                                  <div
                                    key={p.id}
                                    className="rounded-lg border border-rose-500/30 bg-rose-950/20 px-2.5 py-1.5"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <CountryFlagSvg
                                        code={p.nationalityCode}
                                        nationality={p.nationality}
                                        size="xs"
                                      />
                                      <PlayerNameButton
                                        onClick={() => setInspectedPlayer(p)}
                                        className="truncate text-xs font-extrabold text-white"
                                      >
                                        {p.name}
                                      </PlayerNameButton>
                                      {renderMyManagerFitBadge(
                                        p,
                                        managerTraitId,
                                        'short',
                                      )}
                                      {val.needModPct >= 30 && (
                                        <span className="whitespace-nowrap rounded bg-amber-500/20 px-1 py-px text-[9px] font-black text-amber-200">
                                          🔥+{val.needModPct}%
                                        </span>
                                      )}
                                      {val.needModPct > 0 &&
                                        val.needModPct < 30 && (
                                          <span className="whitespace-nowrap rounded bg-sky-500/15 px-1 py-px text-[9px] font-black text-sky-200">
                                            ✨+{val.needModPct}%
                                          </span>
                                        )}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-300 tabular-nums">
                                      <span className="whitespace-nowrap">
                                        {formatMainPositions(p)} · STA{' '}
                                        {p.stamina}
                                      </span>
                                      <span className="whitespace-nowrap font-black text-rose-300">
                                        OVR {p.ovr} · €{mv}M · TP{' '}
                                        {val.effectiveTp}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {isPending && (() => {
                          const outSlots: SlotRef[] = [];
                          for (const req of offer.userRequestedPlayers) {
                            const found = userRosterEntries.find(
                              (e) => e.player.id === req.id,
                            );
                            if (found) outSlots.push(found.ref);
                          }
                          const preview = computeTradeSwapPreview({
                            formationId: myFormation,
                            starters: myStarters,
                            bench: myBench,
                            outSlots,
                            inItems: offer.aiOffersPlayers.map((player) => ({
                              player,
                              isFiller: false,
                            })),
                            tactic: myTactic,
                            managerTraitId,
                            staffCoachId,
                            ffpChemPenalty,
                            beforeChemistry: myChemistry,
                            beforeRatings: myRatings,
                          });
                          if (!preview.isActive) return null;
                          const tone = (v: number) =>
                            v > 0
                              ? 'text-emerald-300'
                              : v < 0
                                ? 'text-rose-300'
                                : 'text-slate-400';
                          const sgn = (v: number, dec = 0) =>
                            `${v > 0 ? '+' : ''}${dec > 0 ? v.toFixed(dec) : Math.round(v)}`;
                          return (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-emerald-500/25 bg-[#0a131f] px-2.5 py-1.5 text-[10px] font-mono tabular-nums">
                              <span className="font-sans font-bold text-emerald-300 whitespace-nowrap">
                                투입 프리뷰
                              </span>
                              <span className="text-slate-300 whitespace-nowrap">
                                케미 <strong className={tone(preview.chemDelta)}>{sgn(preview.chemDelta)}</strong>
                              </span>
                              <span className="text-slate-300 whitespace-nowrap">
                                연결선 <strong className={tone(preview.totalLinesDelta)}>{sgn(preview.totalLinesDelta)}</strong>
                              </span>
                              <span className="text-slate-300 whitespace-nowrap">
                                궁합 <strong className={tone(preview.managerFitDelta)}>{sgn(preview.managerFitDelta)}</strong>
                              </span>
                              <span className="text-slate-300 whitespace-nowrap">
                                실효 OVR <strong className={tone(preview.ovrDelta)}>{sgn(preview.ovrDelta, 1)}</strong>
                              </span>
                            </div>
                          );
                        })()}

                        {offer.aiPitch && (
                          <p className="rounded-lg bg-slate-950/70 px-3 py-2 text-[11px] leading-relaxed text-slate-300 italic">
                            {offer.club.shortName} 단장: {offer.aiPitch}
                          </p>
                        )}

                        {isPending && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={locked || noAttempts}
                              onClick={() => onAccept(offer.id)}
                              className="flex-1 min-w-[100px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              ✅ 제안 수락
                            </button>
                            <button
                              type="button"
                              disabled={locked || noAttempts}
                              onClick={() => handleStartCounterOffer(offer)}
                              className="flex-1 min-w-[125px] rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-2 text-xs font-extrabold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              👁️ 피치 프리뷰 · 수정
                            </button>
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onReject(offer.id)}
                              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-400 hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              거절
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW B: ORIGINAL COUNTER-OFFER NEGOTIATION ROOM (Strictly gated to offers tab) */}
          {activeTab === 'offers' &&
            activeOffer &&
            activeClubOffer &&
            activeClubOffer.club && (
            <div className="space-y-3.5">
              {/* Partner Club Header + Position Needs + View Toggle */}
              <div className="rounded-2xl border border-slate-800 bg-[#0b111c] p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <JerseySvg
                      primaryColor={activeClubOffer.club.primaryColor}
                      secondaryColor={activeClubOffer.club.secondaryColor}
                      pattern={activeClubOffer.club.pattern}
                      label={activeClubOffer.club.shortName}
                      size={36}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-black text-white">
                          {activeClubOffer.club.name}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                          {selectedUserPlayers.length} : {selectedAiPlayers.length}
                          {autoFillerPlayers.length > 0
                            ? ` (+백업 ${autoFillerPlayers.length})`
                            : ''}{' '}
                          패키지
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-400">
                        <span>
                          {activeClubOffer.leagueId !== 'LEGEND'
                            ? LEAGUE_LABELS[activeClubOffer.leagueId]
                            : ''}{' '}
                          {activeClubOffer.clubRank}위 · {partnerFormationId}
                        </span>
                        {activeClubOffer.clubNeeds?.neededPositions.map((p, nIdx) => (
                          <span
                            key={`need-${p}`}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                              nIdx === 0
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                : 'bg-sky-500/15 text-sky-200 border border-sky-400/35'
                            }`}
                          >
                            {nIdx === 0 ? '🔥 최우선' : '✨ 필요'} {POS_BADGE_KO[p]}
                          </span>
                        ))}
                        {activeClubOffer.clubNeeds?.saturatedPositions.map((p) => (
                          <span
                            key={`sat-${p}`}
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-400"
                          >
                            포화 {POS_BADGE_KO[p]}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHighlightNeeds((v) => !v)}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                        highlightNeeds
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      니즈 강조
                    </button>
                    <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setPickerViewMode('formation')}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          pickerViewMode === 'formation'
                            ? 'bg-slate-800 text-white border border-slate-600/80'
                            : 'text-slate-400 border border-transparent hover:text-slate-200'
                        }`}
                      >
                        <LayoutGrid className="h-3 w-3 text-emerald-300" />
                        포메이션 보기
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerViewMode('list')}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          pickerViewMode === 'list'
                            ? 'bg-slate-800 text-white border border-slate-600/80'
                            : 'text-slate-400 border border-transparent hover:text-slate-200'
                        }`}
                      >
                        <List className="h-3 w-3 text-sky-300" />
                        리스트 보기
                      </button>
                    </div>
                    {(selectedAiPlayers.length > 0 || selectedUserPlayers.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAiPlayerIds([]);
                          setSelectedUserSlots([]);
                          setCustomFillerIds(null);
                        }}
                        className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-slate-300 hover:text-white cursor-pointer"
                      >
                        초기화
                      </button>
                    )}
                  </div>
                </div>

                {/* Side-by-side Package Chips */}
                <div className="grid grid-cols-1 md:grid-cols-11 gap-2.5 items-stretch">
                  {/* AI Sending */}
                  <div className="md:col-span-5 rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-extrabold text-emerald-300">
                        📥 받는 선수 ({selectedAiPlayers.length}/3
                        {autoFillerPlayers.length > 0
                          ? ` + 백업 ${autoFillerPlayers.length}`
                          : ''}
                        )
                      </span>
                      {tradeEval && (
                        <span className="whitespace-nowrap font-mono font-bold text-emerald-200 tabular-nums">
                          요구 {tradeEval.aiEffectiveTp} TP
                        </span>
                      )}
                    </div>
                    {selectedAiPlayers.length === 0 ? (
                      <div className="py-2 text-center text-[11px] text-slate-500">
                        좌측 상대 구단에서 영입할 선수를 선택하세요
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {selectedAiPlayers.map((p) => {
                          const val = tradeEval?.aiValuations.find(
                            (v) => v.playerId === p.id,
                          );
                          const mv = computePlayerMarketValueM(p, {
                            isShockBargain: val?.isShockBargain,
                          });
                          return (
                            <div
                              key={`rec-${p.id}`}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <CountryFlagSvg
                                  code={p.nationalityCode}
                                  nationality={p.nationality}
                                  size="xs"
                                />
                                <PlayerNameButton
                                  onClick={() => setInspectedPlayer(p)}
                                  className="truncate font-bold text-white"
                                >
                                  {p.name}
                                </PlayerNameButton>
                                <span className="whitespace-nowrap text-[10px] text-slate-400 shrink-0">
                                  {p.position} · {p.ovr}
                                </span>
                                {renderMyManagerFitBadge(
                                  p,
                                  managerTraitId,
                                  'short',
                                )}
                                {val?.isShockBargain && (
                                  <span className="whitespace-nowrap rounded bg-rose-500/25 border border-rose-400/50 px-1 py-px text-[9px] font-black text-rose-200 shrink-0">
                                    🚨 급매 -35%
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {val && (
                                  <span className="whitespace-nowrap font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                                    €{mv}M · TP {val.effectiveTp}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleAiPlayer(p.id)}
                                  className="text-slate-500 hover:text-rose-300 cursor-pointer"
                                  aria-label={`${p.name} 제거`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {autoFillerPlayers.map((fp, fIdx) => (
                          <div
                            key={`filler-${fp.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-sky-400/40 bg-sky-950/25 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="whitespace-nowrap rounded bg-sky-500/20 px-1 py-px text-[9px] font-black text-sky-300 shrink-0">
                                16인 백업
                              </span>
                              <PlayerNameButton
                                onClick={() => setInspectedPlayer(fp)}
                                className="truncate font-bold text-sky-100"
                              >
                                {fp.name}
                              </PlayerNameButton>
                              <span className="whitespace-nowrap text-[10px] text-slate-400 shrink-0">
                                {fp.position} · {fp.ovr}
                              </span>
                              {renderMyManagerFitBadge(
                                fp,
                                managerTraitId,
                                'star',
                              )}
                            </div>
                            {optionalFillerPool.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleCycleFiller(fIdx)}
                                className="rounded border border-sky-400/40 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer shrink-0"
                              >
                                변경
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-1 flex items-center justify-center">
                    <ArrowLeftRight className="h-5 w-5 text-sky-400" />
                  </div>

                  {/* User Sending */}
                  <div className="md:col-span-5 rounded-xl border border-rose-500/30 bg-rose-950/15 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-extrabold text-rose-300">
                        📤 보내는 선수 ({selectedUserPlayers.length}/3)
                      </span>
                      {tradeEval && (
                        <span className="whitespace-nowrap font-mono font-bold text-rose-200 tabular-nums">
                          제시 {tradeEval.userEffectiveTp} TP
                        </span>
                      )}
                    </div>
                    {selectedUserPlayers.length === 0 ? (
                      <div className="py-2 text-center text-[11px] text-slate-500">
                        우측 우리 팀에서 보낼 선수를 선택하세요
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {selectedUserPlayers.map((p, idx) => {
                          const val = tradeEval?.userValuations.find(
                            (v) => v.playerId === p.id,
                          );
                          const ref = selectedUserSlots[idx];
                          const mv = computePlayerMarketValueM(p);
                          return (
                            <div
                              key={`send-${p.id}`}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <CountryFlagSvg
                                  code={p.nationalityCode}
                                  nationality={p.nationality}
                                  size="xs"
                                />
                                <PlayerNameButton
                                  onClick={() => setInspectedPlayer(p)}
                                  className="truncate font-bold text-white"
                                >
                                  {p.name}
                                </PlayerNameButton>
                                <span className="whitespace-nowrap text-[10px] text-slate-400 shrink-0">
                                  {p.position} · {p.ovr}
                                </span>
                                {renderMyManagerFitBadge(
                                  p,
                                  managerTraitId,
                                  'short',
                                )}
                                {val && val.needModPct > 0 && (
                                  <span className="whitespace-nowrap rounded bg-emerald-500/20 px-1 py-px text-[9px] font-black text-emerald-300">
                                    +{val.needModPct}%
                                  </span>
                                )}
                                {val && val.needModPct < 0 && (
                                  <span className="whitespace-nowrap rounded bg-rose-500/20 px-1 py-px text-[9px] font-black text-rose-300">
                                    {val.needModPct}%
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {val && (
                                  <span className="whitespace-nowrap font-mono text-[10px] font-bold text-rose-300 tabular-nums">
                                    €{mv}M · TP {val.effectiveTp}
                                  </span>
                                )}
                                {ref && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserSlot(ref)}
                                    className="text-slate-500 hover:text-rose-300 cursor-pointer"
                                    aria-label={`${p.name} 제거`}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Probability & Value Verdict Meter */}
                {tradeEval && (
                  <div className="rounded-xl border border-slate-800 bg-[#090e16] p-3 space-y-2">
                    {tradeEval.blockedReason ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{tradeEval.blockedReason}</span>
                      </div>
                    ) : tradeEval.requiredUserReleaseCount > 0 ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>
                          16인 로스터 유지를 위해 우리 팀 선수 {tradeEval.requiredUserReleaseCount}명을 더 선택하세요.
                        </span>
                      </div>
                    ) : (
                      (() => {
                        const tpDiff =
                          Math.round(
                            (tradeEval.userEffectiveTp -
                              tradeEval.aiEffectiveTp) *
                              10,
                          ) / 10;
                        const ratioPct = Math.round(tradeEval.ratio * 100);
                        const guideBadge =
                          ratioPct >= 105
                            ? {
                                label: '상대 우세 (성사 유력)',
                                cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
                              }
                            : ratioPct >= 92
                              ? {
                                  label: '균형 협상',
                                  cls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
                                }
                              : {
                                  label: '가치 부족',
                                  cls: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
                                };
                        return (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-300">
                                {tradeEval.gmReaction}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                                <span
                                  className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${guideBadge.cls}`}
                                >
                                  {guideBadge.label}
                                </span>
                                <span
                                  className={`whitespace-nowrap font-display text-base font-black ${
                                    tradeEval.acceptanceChance >= 70
                                      ? 'text-emerald-300'
                                      : tradeEval.acceptanceChance >= 40
                                        ? 'text-amber-300'
                                        : 'text-rose-300'
                                  }`}
                                >
                                  성사 확률 {tradeEval.acceptanceChance}%
                                </span>
                                <InfoHelpButton
                                  title="성사 확률 · TP 가치 내역"
                                  align="right"
                                  size="xs"
                                  guideTab="transfer"
                                >
                                  <div className="space-y-1 text-[10.5px] text-slate-300 tabular-nums">
                                    <div className="flex justify-between">
                                      <span className="text-slate-400">우리 제안 유효 TP</span>
                                      <span className="font-bold text-white">
                                        {tradeEval.userEffectiveTp} TP
                                      </span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-400">상대 요구 TP</span>
                                      <span className="font-bold text-emerald-300">
                                        {tradeEval.aiEffectiveTp} TP
                                      </span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-slate-400">가치 비율</span>
                                      <span className="font-bold text-sky-300">
                                        {ratioPct}%
                                      </span>
                                    </div>
                                    <div className="pt-1 border-t border-slate-800 text-[10px] text-slate-400">
                                      • 상대 니즈(🔥+32% / ✨+18%) · 다인 통합세(100/78/60%) · 급매(-35%) 반영
                                    </div>
                                  </div>
                                </InfoHelpButton>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-slate-300 tabular-nums">
                              <span className="whitespace-nowrap">
                                제시{' '}
                                <strong className="text-white">
                                  {tradeEval.userEffectiveTp} TP
                                </strong>
                                {tradeEval.userRawTp > tradeEval.userEffectiveTp && (
                                  <span className="text-amber-300">
                                    {' '}
                                    (원가 {tradeEval.userRawTp} · 다인세 적용)
                                  </span>
                                )}{' '}
                                vs 요구{' '}
                                <strong className="text-emerald-300">
                                  {tradeEval.aiEffectiveTp} TP
                                </strong>
                              </span>
                              <span className="whitespace-nowrap">
                                차이{' '}
                                <strong
                                  className={
                                    tpDiff >= 0
                                      ? 'text-emerald-300'
                                      : 'text-rose-300'
                                  }
                                >
                                  {tpDiff >= 0 ? `+${tpDiff}` : tpDiff} TP
                                </strong>{' '}
                                · 비율{' '}
                                <strong className="text-sky-300">
                                  {ratioPct}%
                                </strong>
                              </span>
                            </div>

                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  tradeEval.acceptanceChance >= 70
                                    ? 'bg-emerald-400'
                                    : tradeEval.acceptanceChance >= 40
                                      ? 'bg-amber-400'
                                      : 'bg-rose-400'
                                }`}
                                style={{ width: `${tradeEval.acceptanceChance}%` }}
                              />
                            </div>
                          </>
                        );
                      })()
                    )}
                  </div>
                )}

                {tradeSwapPreview.isActive && (
                  <TradeSwapPreviewCard
                    preview={tradeSwapPreview}
                    showOnPitch={showSwapPreviewOnPitch}
                    onToggleShowOnPitch={() =>
                      setShowSwapPreviewOnPitch((v) => !v)
                    }
                    onResetPreview={() => {
                      setSelectedAiPlayerIds([]);
                      setSelectedUserSlots([]);
                      setCustomFillerIds(null);
                      setCashOfferM(0);
                      setShowSwapPreviewOnPitch(true);
                    }}
                  />
                )}
              </div>

              {/* Dual Roster Picker: Formation View or List View */}
              {pickerViewMode === 'formation' && partnerFormationLayout ? (
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                  {/* LEFT: Partner Club Formation Pitch + 5 Bench */}
                  <div className="rounded-2xl border border-emerald-500/25 bg-[#0c1320] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-emerald-300 truncate">
                        {activeClubOffer.club.name} ({partnerFormationId})
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMirrorSwapPreviewActive && (
                          <span className="rounded bg-rose-500/18 border border-rose-400/45 px-1.5 py-0.5 text-[9.5px] font-black text-rose-200 whitespace-nowrap">
                            가상 교체 중
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          클릭 선택 · 우클릭 상세
                        </span>
                      </div>
                    </div>

                    <div className="pitch-surface relative aspect-[4/4.2] w-full overflow-hidden rounded-xl border border-slate-800">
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
                          strokeWidth="0.5"
                        />
                        <line
                          x1="4"
                          y1="50"
                          x2="96"
                          y2="50"
                          stroke="rgba(255,255,255,0.10)"
                          strokeWidth="0.4"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r="11"
                          fill="none"
                          stroke="rgba(255,255,255,0.10)"
                          strokeWidth="0.4"
                        />
                      </svg>
                      {partnerFormationSlots.map((slot, idx) => {
                        const t = partnerFormationLayout.starters[idx];
                        if (!t) return null;
                        const origP = t.player;
                        const mirroredPair = isMirrorSwapPreviewActive
                          ? (swapPairByAiId.get(origP.id) ?? null)
                          : null;
                        const p = mirroredPair ? mirroredPair.outPlayer : origP;
                        const selected = selectedAiPlayerIds.includes(origP.id);
                        const isBargain = Boolean(t.isShockBargain);
                        const isNfs = Boolean(t.isCoreAceNfs) && !mirroredPair;
                        const tier = getCardTier(p);
                        const tpVal = mirroredPair
                          ? computePlayerTradePoints({
                              player: p,
                              receivingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            })
                          : computePlayerTradePoints({
                              player: origP,
                              sellingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              isShockBargain: isBargain,
                              conditionMap,
                            });
                        const mv = mirroredPair
                          ? computePlayerMarketValueM(p)
                          : computePlayerMarketValueM(origP, {
                              isShockBargain: isBargain,
                              marketValueMOverride: t.marketValueM,
                            });
                        const myFit = evaluateManagerPlayerSynergy(
                          p,
                          managerTraitId,
                        );
                        return (
                          <button
                            key={`p-st-${slot.index}`}
                            type="button"
                            onClick={() => {
                              if (isNfs) return;
                              if (mirroredPair?.isFiller) {
                                handleToggleUserSlot({
                                  area: mirroredPair.area,
                                  index: mirroredPair.index,
                                });
                              } else {
                                handleToggleAiPlayer(origP.id);
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setInspectedPlayer(p);
                            }}
                            title={
                              isNfs
                                ? t.nfsReason ?? `${origP.name} — 핵심 에이스(판매 불가 · 우클릭 상세)`
                                : mirroredPair
                                  ? `[가상 교체] ${p.name} (OVR ${p.ovr}) ←→ ${origP.name} (OVR ${origP.ovr}) · 클릭 시 선택 해제`
                                  : `${origP.name} (${slot.label} · OVR ${origP.ovr} · €${mv}M · TP ${Math.round(tpVal.effectiveTp)})${myFit.bonus > 0 ? ' · ★ 내 감독 궁합 일치' : ''}`
                            }
                            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center rounded-lg px-1 sm:px-1.5 py-0.5 min-w-[50px] sm:min-w-[66px] max-w-[68px] sm:max-w-[78px] text-center transition-colors touch-manipulation ${
                              isNfs
                                ? 'bg-slate-950/92 border border-rose-500/45 opacity-75 cursor-not-allowed'
                                : mirroredPair
                                  ? 'bg-rose-950/95 border-2 border-rose-400 ring-2 ring-rose-400/55 z-30 cursor-pointer'
                                  : selected
                                    ? 'bg-emerald-950/95 border-2 border-emerald-400 ring-2 ring-emerald-400/50 cursor-pointer'
                                    : isBargain
                                      ? 'bg-rose-950/90 border border-rose-400/80 cursor-pointer'
                                      : myFit.bonus > 0
                                        ? 'bg-[#0f1621]/95 border border-amber-400/60 hover:border-emerald-400/70 cursor-pointer'
                                        : tier === 'legend'
                                          ? 'bg-amber-950/90 border border-amber-400/80 cursor-pointer'
                                          : tier === 'superstar'
                                            ? 'bg-cyan-950/90 border border-cyan-400/80 cursor-pointer'
                                            : 'bg-[#0f1621]/95 border border-slate-700/80 hover:border-emerald-400/60 cursor-pointer'
                            }`}
                          >
                            {isNfs ? (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 rounded bg-rose-900/95 border border-rose-400/60 px-0.5 sm:px-1 text-[6.5px] sm:text-[7px] font-black text-rose-100 whitespace-nowrap shadow">
                                <Lock className="w-2 h-2 shrink-0" />
                                판매불가
                              </span>
                            ) : mirroredPair ? (
                              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 max-w-[66px] sm:max-w-[76px] truncate rounded bg-rose-500 px-1 text-[6.5px] sm:text-[7px] font-black text-white whitespace-nowrap shadow">
                                ↔{shortPitchName(origP.name)}
                              </span>
                            ) : isBargain ? (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-rose-500 px-1 text-[6.5px] sm:text-[7px] font-black text-white whitespace-nowrap">
                                급매-35%
                              </span>
                            ) : null}
                            <div className="flex w-full items-center justify-between gap-0.5 text-[7.5px] tabular-nums leading-none">
                              <span className="text-slate-400 font-semibold">
                                {slot.label}
                              </span>
                              <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                                {!mirroredPair &&
                                  renderMyManagerFitBadge(
                                    p,
                                    managerTraitId,
                                    'star',
                                  )}
                                {p.ovr}
                              </span>
                            </div>
                            <span className="mt-0.5 max-w-[58px] sm:max-w-[68px] truncate text-[8px] sm:text-[8.5px] font-semibold text-white leading-tight">
                              {shortPitchName(p.name)}
                            </span>
                            <span className={`font-mono text-[7px] sm:text-[7.5px] tabular-nums leading-none ${isNfs ? 'text-rose-300/90' : mirroredPair ? 'text-rose-200' : 'text-sky-300/90'}`}>
                              {isNfs ? 'NFS' : `TP ${Math.round(tpVal.effectiveTp)}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Partner Bench */}
                    <div className="grid grid-cols-5 gap-1">
                      {partnerFormationLayout.bench.slice(0, 5).map((t) => {
                        const origP = t.player;
                        const mirroredPair = isMirrorSwapPreviewActive
                          ? (swapPairByAiId.get(origP.id) ?? null)
                          : null;
                        const p = mirroredPair ? mirroredPair.outPlayer : origP;
                        const selected = selectedAiPlayerIds.includes(origP.id);
                        const isBargain = Boolean(t.isShockBargain);
                        const isNfs = Boolean(t.isCoreAceNfs) && !mirroredPair;
                        const tpVal = mirroredPair
                          ? computePlayerTradePoints({
                              player: p,
                              receivingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            })
                          : computePlayerTradePoints({
                              player: origP,
                              sellingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              isShockBargain: isBargain,
                              conditionMap,
                            });
                        const mv = mirroredPair
                          ? computePlayerMarketValueM(p)
                          : computePlayerMarketValueM(origP, {
                              isShockBargain: isBargain,
                              marketValueMOverride: t.marketValueM,
                            });
                        const myFit = evaluateManagerPlayerSynergy(
                          p,
                          managerTraitId,
                        );
                        return (
                          <button
                            key={`p-bn-${origP.id}`}
                            type="button"
                            onClick={() => {
                              if (isNfs) return;
                              if (mirroredPair?.isFiller) {
                                handleToggleUserSlot({
                                  area: mirroredPair.area,
                                  index: mirroredPair.index,
                                });
                              } else {
                                handleToggleAiPlayer(origP.id);
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setInspectedPlayer(p);
                            }}
                            title={
                              isNfs
                                ? t.nfsReason ?? `${origP.name} — 핵심 에이스(판매 불가 · 우클릭 상세)`
                                : mirroredPair
                                  ? `[가상 교체] ${p.name} (OVR ${p.ovr}) ←→ ${origP.name} (OVR ${origP.ovr}) · 클릭 시 선택 해제`
                                  : `${origP.name} · OVR ${origP.ovr} · €${mv}M · TP ${Math.round(tpVal.effectiveTp)}${myFit.bonus > 0 ? ' · ★ 내 감독 궁합 일치' : ''}`
                            }
                            className={`min-w-0 rounded-lg border p-1 sm:p-1.5 text-center transition-colors touch-manipulation ${
                              isNfs
                                ? 'border-rose-500/40 bg-slate-950/75 opacity-70 cursor-not-allowed'
                                : mirroredPair
                                  ? 'border-rose-400 bg-rose-950/55 ring-1 ring-rose-400/55 cursor-pointer'
                                  : selected
                                    ? 'border-emerald-400 bg-emerald-500/20 cursor-pointer'
                                    : isBargain
                                      ? 'border-rose-400/70 bg-rose-950/30 cursor-pointer'
                                      : myFit.bonus > 0
                                        ? 'border-amber-400/50 bg-[#0a0f18] hover:border-emerald-400/60 cursor-pointer'
                                        : 'border-slate-800 bg-[#0a0f18] hover:border-slate-600 cursor-pointer'
                            }`}
                          >
                            <div className={`truncate text-[8px] font-bold ${isNfs ? 'text-rose-300' : mirroredPair ? 'text-rose-200' : 'text-slate-400'}`}>
                              {isNfs
                                ? '🔒불가'
                                : mirroredPair
                                  ? `↔${shortPitchName(origP.name)}`
                                  : origP.position}
                            </div>
                            <div className="inline-flex items-center justify-center gap-0.5 font-display text-xs font-bold text-white tabular-nums">
                              {!mirroredPair &&
                                renderMyManagerFitBadge(
                                  p,
                                  managerTraitId,
                                  'star',
                                )}
                              {p.ovr}
                            </div>
                            <div className="truncate text-[8.5px] sm:text-[9px] text-slate-200">
                              {shortPitchName(p.name)}
                            </div>
                            <div className={`font-mono text-[7.5px] sm:text-[8px] tabular-nums ${isNfs ? 'text-rose-300/90' : mirroredPair ? 'text-rose-200' : 'text-sky-300/90'}`}>
                              {isNfs ? 'NFS' : `TP ${Math.round(tpVal.effectiveTp)}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* RIGHT: Unified Original Squad Pitch + Free Bench (100% identical chemistry, +/- OVR, A/M/D) */}
                  <div className="rounded-2xl border border-rose-500/25 bg-[#0c1320] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-extrabold text-rose-300">
                        📤 우리 팀 ({myFormation} · 보내는 선수 {selectedUserSlots.length}/3)
                      </span>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap">
                        클릭 선택 · 우클릭 상세
                      </span>
                    </div>

                    {(() => {
                      const usePreview =
                        showSwapPreviewOnPitch && tradeSwapPreview.isActive;
                      const activeRatings = usePreview
                        ? tradeSwapPreview.afterRatings
                        : myRatings;
                      const pairBySlotKey = new Map(
                        tradeSwapPreview.swapPairs.map((pair) => [
                          pair.slotKey,
                          pair,
                        ]),
                      );
                      return (
                        <PitchBoard
                          formation={myFormation}
                          starters={
                            usePreview
                              ? tradeSwapPreview.previewStarters
                              : myStarters
                          }
                          bench={
                            usePreview
                              ? tradeSwapPreview.previewBench
                              : myBench
                          }
                          chemistry={
                            usePreview
                              ? tradeSwapPreview.afterChemistry
                              : myChemistry
                          }
                          baselineStarters={usePreview ? myStarters : null}
                          managerTraitId={managerTraitId}
                          staffCoachId={staffCoachId}
                          tactic={myTactic}
                          conditionByPlayerId={conditionMap}
                          focusedPlayerIds={focusedPlayerIds}
                          premonitionPlayerIds={premonitionPlayerIds}
                          adaptationMatches={playerAdaptationMatches}
                          isolateFromGameContext
                          highlightedPlayerIds={highlightedNeedUserIds}
                          selectedSlotKeys={selectedUserSlotKeys}
                          previewSlotKeys={
                            usePreview
                              ? tradeSwapPreview.previewSlotKeys
                              : undefined
                          }
                          selectedTone="rose"
                          onSlotClick={(area, index) => {
                            const p =
                              area === 'starter'
                                ? myStarters[index]
                                : myBench[index];
                            if (!p) return;
                            handleToggleUserSlot({ area, index });
                          }}
                          onInspectPlayer={(p) => setInspectedPlayer(p)}
                          slotExtraMeta={(area, index, p) => {
                            const sk = `${area}:${index}`;
                            const swapped = usePreview
                              ? pairBySlotKey.get(sk)
                              : undefined;
                            if (swapped) {
                              return (
                                <div className="mt-0.5 flex items-center justify-center gap-0.5 text-[7px] sm:text-[7.5px] leading-none text-emerald-300/95 font-bold truncate max-w-full">
                                  <span>
                                    ↔{shortPitchName(swapped.outPlayer.name)}
                                  </span>
                                </div>
                              );
                            }
                            const tpVal = computePlayerTradePoints({
                              player: p,
                              receivingClubNeeds:
                                activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            });
                            return (
                              <div className="mt-0.5 flex items-center justify-center gap-0.5 text-[7.5px] sm:text-[8px] tabular-nums leading-none">
                                <span className="font-mono font-bold text-rose-300/95">
                                  {Math.round(tpVal.effectiveTp)}
                                </span>
                                {tpVal.needModPct >= 30 && (
                                  <span className="text-[8px] font-black text-amber-300">
                                    🔥
                                  </span>
                                )}
                                {tpVal.needModPct > 0 &&
                                  tpVal.needModPct < 30 && (
                                    <span className="text-[8px] font-black text-sky-300">
                                      ✨
                                    </span>
                                  )}
                              </div>
                            );
                          }}
                          compact
                          showBench
                          showChemBreakdown={false}
                          showChemLegend
                          headerLabel={usePreview ? '우리 팀 · 프리뷰' : undefined}
                          headerRight={
                            <span className="font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                              A{' '}
                              <strong className="text-white">
                                {activeRatings.effectiveAtt}
                              </strong>{' '}
                              · M{' '}
                              <strong className="text-white">
                                {activeRatings.effectiveMid}
                              </strong>{' '}
                              · D{' '}
                              <strong className="text-white">
                                {activeRatings.effectiveDef}
                              </strong>
                            </span>
                          }
                        />
                      );
                    })()}
                  </div>
                </div>
              ) : (
                /* List View */
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {(['ALL', 'FW', 'MF', 'DF', 'GK'] as PosFilter[]).map((pf) => (
                      <button
                        key={pf}
                        type="button"
                        onClick={() => setPosFilter(pf)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          posFilter === pf
                            ? 'bg-slate-800 text-white border-emerald-500/50'
                            : 'bg-[#111822] text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {pf === 'ALL' ? '전체' : pf}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {/* Partner List */}
                    <div className="rounded-xl border border-slate-800 bg-[#0b111c] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-xs font-extrabold text-emerald-300 truncate">
                          {activeClubOffer.club.name} 스쿼드
                        </span>
                        {isMirrorSwapPreviewActive && (
                          <span className="rounded bg-rose-500/18 border border-rose-400/45 px-1.5 py-0.5 text-[9.5px] font-black text-rose-200 whitespace-nowrap shrink-0">
                            가상 교체 중
                          </span>
                        )}
                      </div>
                      {filteredPartnerSquad.map((t) => {
                        const origP = t.player;
                        const mirroredPair = isMirrorSwapPreviewActive
                          ? (swapPairByAiId.get(origP.id) ?? null)
                          : null;
                        const p = mirroredPair ? mirroredPair.outPlayer : origP;
                        const selected = selectedAiPlayerIds.includes(origP.id);
                        const isBargain = Boolean(t.isShockBargain);
                        const isNfs = Boolean(t.isCoreAceNfs) && !mirroredPair;
                        const tpVal = mirroredPair
                          ? computePlayerTradePoints({
                              player: p,
                              receivingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            })
                          : computePlayerTradePoints({
                              player: origP,
                              sellingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              isShockBargain: isBargain,
                              conditionMap,
                            });
                        const mv = mirroredPair
                          ? computePlayerMarketValueM(p)
                          : computePlayerMarketValueM(origP, {
                              isShockBargain: isBargain,
                              marketValueMOverride: t.marketValueM,
                            });
                        return (
                          <div
                            key={`lp-${origP.id}`}
                            className={`flex items-center justify-between gap-1.5 sm:gap-2 rounded-lg border px-2 sm:px-2.5 py-1.5 min-w-0 ${
                              isNfs
                                ? 'border-rose-500/35 bg-slate-950/75 opacity-75'
                                : mirroredPair
                                  ? 'border-rose-400 bg-rose-950/35 ring-1 ring-rose-400/50'
                                  : selected
                                    ? 'border-emerald-400 bg-emerald-500/15'
                                    : isBargain
                                      ? 'border-rose-400/60 bg-rose-950/25'
                                      : 'border-slate-800/80 bg-[#101827]'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={isNfs}
                              title={isNfs ? (t.nfsReason ?? '핵심 에이스(판매 불가)') : undefined}
                              onClick={() => {
                                if (isNfs) return;
                                if (mirroredPair?.isFiller) {
                                  handleToggleUserSlot({
                                    area: mirroredPair.area,
                                    index: mirroredPair.index,
                                  });
                                } else {
                                  handleToggleAiPlayer(origP.id);
                                }
                              }}
                              className={`flex flex-1 items-center justify-between gap-1.5 min-w-0 text-left ${isNfs ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <div className="flex flex-wrap items-center gap-1 min-w-0">
                                <span className="w-7 shrink-0 text-[10px] font-bold text-slate-400">
                                  {p.mainPositions[0] ?? p.position}
                                </span>
                                <CountryFlagSvg
                                  code={p.nationalityCode}
                                  nationality={p.nationality}
                                  size="xs"
                                />
                                <span className="max-w-[110px] sm:max-w-none truncate text-xs font-bold text-white">
                                  {p.name}
                                </span>
                                {isNfs && (
                                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded bg-rose-500/20 border border-rose-400/50 px-1 py-px text-[9px] font-black text-rose-200 shrink-0">
                                    <Lock className="w-2.5 h-2.5" />
                                    판매불가
                                  </span>
                                )}
                                {mirroredPair && (
                                  <span className="whitespace-nowrap rounded bg-rose-500/25 border border-rose-400/45 px-1 py-px text-[9px] font-black text-rose-200 shrink-0">
                                    ↔ {shortPitchName(origP.name)}
                                  </span>
                                )}
                                {!mirroredPair &&
                                  renderMyManagerFitBadge(
                                    p,
                                    managerTraitId,
                                    'short',
                                  )}
                                {!mirroredPair && !isNfs && isBargain && (
                                  <span className="whitespace-nowrap rounded bg-rose-500/25 border border-rose-400/50 px-1 py-px text-[9px] font-black text-rose-200 shrink-0">
                                    🚨-35%
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                                <span className="whitespace-nowrap font-mono text-xs font-bold text-emerald-300">
                                  {p.ovr}
                                </span>
                                <span className={`whitespace-nowrap font-mono text-[10px] ${isNfs ? 'text-rose-300/90' : mirroredPair ? 'text-rose-300' : 'text-sky-300'}`}>
                                  {isNfs ? 'NFS' : `€${mv}M · TP ${tpVal.effectiveTp}`}
                                </span>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectedPlayer(p)}
                              aria-label={`${p.name} 상세`}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Our List */}
                    <div className="rounded-xl border border-slate-800 bg-[#0b111c] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-xs font-extrabold text-rose-300">
                          우리 팀 스쿼드
                        </span>
                        {isMirrorSwapPreviewActive && (
                          <span className="rounded bg-emerald-500/18 border border-emerald-400/45 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-200 whitespace-nowrap">
                            가상 교체 중
                          </span>
                        )}
                      </div>
                      {filteredUserEntries.map((entry) => {
                        const origP = entry.player;
                        const mirroredUserPair = isMirrorSwapPreviewActive
                          ? (swapPairByUserSlotKey.get(entry.key) ?? null)
                          : null;
                        const p = mirroredUserPair
                          ? mirroredUserPair.inPlayer
                          : origP;
                        const selected = selectedUserSlots.some(
                          (s) => slotKey(s) === entry.key,
                        );
                        const tpVal = mirroredUserPair
                          ? computePlayerTradePoints({
                              player: p,
                              sellingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            })
                          : computePlayerTradePoints({
                              player: origP,
                              receivingClubNeeds: activeClubOffer.clubNeeds ?? null,
                              conditionMap,
                            });
                        const mv = computePlayerMarketValueM(p);
                        return (
                          <div
                            key={`lu-${entry.key}`}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                              mirroredUserPair
                                ? 'border-emerald-400 bg-emerald-950/35 ring-1 ring-emerald-400/50'
                                : selected
                                  ? 'border-rose-400 bg-rose-500/15'
                                  : 'border-slate-800/80 bg-[#101827]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleUserSlot(entry.ref)}
                              className="flex flex-1 flex-wrap items-center gap-1.5 min-w-0 text-left cursor-pointer"
                            >
                              <span className="w-8 shrink-0 text-[10px] font-bold text-slate-400">
                                {entry.slotLabel}
                              </span>
                              <CountryFlagSvg
                                code={p.nationalityCode}
                                nationality={p.nationality}
                                size="xs"
                              />
                              <span className="truncate text-xs font-bold text-white">
                                {p.name}
                              </span>
                              {mirroredUserPair && (
                                <span className="whitespace-nowrap rounded bg-emerald-500/25 border border-emerald-400/45 px-1 py-px text-[9px] font-black text-emerald-200">
                                  ↔ {shortPitchName(origP.name)}
                                </span>
                              )}
                              {renderMyManagerFitBadge(
                                p,
                                managerTraitId,
                                'short',
                              )}
                              {!mirroredUserPair && tpVal.needModPct >= 30 && (
                                <span className="whitespace-nowrap rounded bg-amber-500/20 px-1 py-px text-[9px] font-black text-amber-200">
                                  🔥+{tpVal.needModPct}%
                                </span>
                              )}
                              {!mirroredUserPair && tpVal.needModPct > 0 && tpVal.needModPct < 30 && (
                                <span className="whitespace-nowrap rounded bg-sky-500/15 px-1 py-px text-[9px] font-black text-sky-200">
                                  ✨+{tpVal.needModPct}%
                                </span>
                              )}
                              {!mirroredUserPair && tpVal.needModPct < 0 && (
                                <span className="whitespace-nowrap rounded bg-slate-800 px-1 py-px text-[9px] font-bold text-slate-400">
                                  ⚠️{tpVal.needModPct}%
                                </span>
                              )}
                              <span className="ml-auto whitespace-nowrap font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                                {p.ovr}
                              </span>
                              <span className={`whitespace-nowrap font-mono text-[10px] tabular-nums shrink-0 ${mirroredUserPair ? 'text-emerald-300' : 'text-rose-300'}`}>
                                €{mv}M · TP {tpVal.effectiveTp}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectedPlayer(p)}
                              aria-label={`${p.name} 상세`}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Bar for Counter-Offer Submission */}
        {activeTab === 'offers' && activeOffer && (
          <div className="shrink-0 border-t border-slate-800 bg-[#090f19] px-4 py-2.5 space-y-2">
            <CashSweetenerControl
              availableCashM={availableCashM}
              cashOfferM={clampedCashOfferM}
              onChange={setCashOfferM}
              mode="trade"
              disabled={locked || noAttempts || ffpEmbargoActive}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleExitCounterOffer}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                받은 제안으로
              </button>
              <div className="flex items-center gap-2 ml-auto">
                {tradeSwapPreview.isActive && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono text-[10px] font-bold text-slate-200 tabular-nums whitespace-nowrap">
                    <span>
                      케미{' '}
                      <strong
                        className={
                          tradeSwapPreview.chemDelta > 0
                            ? 'text-emerald-300'
                            : tradeSwapPreview.chemDelta < 0
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }
                      >
                        {tradeSwapPreview.chemDelta > 0 ? '+' : ''}
                        {tradeSwapPreview.chemDelta}
                      </strong>
                    </span>
                    <span>
                      OVR{' '}
                      <strong
                        className={
                          tradeSwapPreview.ovrDelta > 0
                            ? 'text-emerald-300'
                            : tradeSwapPreview.ovrDelta < 0
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }
                      >
                        {tradeSwapPreview.ovrDelta > 0 ? '+' : ''}
                        {tradeSwapPreview.ovrDelta.toFixed(1)}
                      </strong>
                    </span>
                  </span>
                )}
                <button
                  id="mp-submit-counter-btn"
                  type="button"
                  disabled={!canSubmitCounter}
                  onClick={handleSubmitCounter}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-5 py-2 text-xs font-black text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  제안 확정 (역제안
                  {tradeEval &&
                  !tradeEval.blockedReason &&
                  tradeEval.requiredUserReleaseCount === 0
                    ? ` · ${tradeEval.acceptanceChance}%`
                    : ''}
                  )
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Accidental Close Confirmation Guard — identical to original TransferMarketModal */}
      {confirmCloseOpen && (
        <div className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4">
          <div className="modal-panel modal-scroll w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-slate-700/85 bg-[#0e141d] p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <h3 className="text-sm font-black text-white">이적시장을 끝내시겠습니까?</h3>
              <p className="text-xs text-slate-400">
                남은 협상 기회 {attemptsLeft}회 · 대기 중인 제안 {pendingCount}건이 있습니다.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                계속 협상
              </button>
              <button
                id="mp-confirm-close-transfer-btn"
                type="button"
                onClick={() => {
                  setConfirmCloseOpen(false);
                  onFinish();
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                끝내기
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectedPlayer && (
        <PlayerDetailModal
          player={inspectedPlayer}
          managerTraitId={managerTraitId}
          condition={conditionMap?.[inspectedPlayer.id] ?? null}
          ignoreSeasonCondition
          adaptationMatchesRemaining={playerAdaptationMatches?.[inspectedPlayer.id] ?? 0}
          awakeningPremonitionsOverride={awakeningPremonitions}
          onClose={() => setInspectedPlayer(null)}
        />
      )}
    </div>
  );
}
