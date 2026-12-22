import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Lock,
  Radio,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { getAlwaysFaMarketListings } from '../../engine/alwaysFaMarketEngine';
import {
  buildFfpPenaltyHelpItems,
  formatFfpBadgeSummary,
  getWinterFfpPolicy,
} from '../../engine/budgetEngine';
import {
  computeClubDirectBuyPriceM,
  computeSaleNetProceeds,
  detectWeakSquadPositions,
  evaluateRealisticCashSellOffers,
  evaluateSellingClubStance,
  evaluateTransferNegotiation,
  generateQuickSaleDiscountOffer,
  getAllExplorableWorldClubs,
  getMaxCounterOfferPriceM,
  isPlayerMarkedNfs,
  isPopularHijackTarget,
  type SellingClubStance,
  type SellingClubStanceInfo,
  type TransferNegotiationResult,
} from '../../engine/cashTransferEngine';
import { formatKnownPlayerAge, isPlayerRetiringLocked } from '../../engine/dynastyAgingEngine';
import {
  createQuickChemEvaluator,
  type MarketPreviewSlotRef,
  simulateTransferSquadPreview,
} from '../../engine/marketPreviewEngine';
import {
  canReleaseOrSellFromUserSquad,
  FLUID_MAX_SQUAD_SIZE,
  FLUID_MIN_SQUAD_SIZE,
  isSoleClubGoalkeeper,
  OFFSEASON_MIN_SQUAD_SIZE,
  validateMarketCloseGate,
} from '../../engine/rosterIntegrity';
import { computePlayerMarketValueM } from '../../engine/transferEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape, useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { Club, LeagueId } from '../../types/league';
import {
  formatPlayerRecordName,
  LEAGUE_LABELS,
  type Player,
  type Position,
} from '../../types/player';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import {
  type CompareSquadOption,
  CompactFourStats,
  FormationSynergyPreviewPitch,
  type MarketInspectorMode,
  MarketInspectorModeSwitch,
  MarketPreviewSummaryStrip,
  MarketSellNegotiationDesk,
  StarterCompareStrip,
  StarterHeadToHeadCard,
} from './MarketSharedWidgets';
import { PriceTalkPanel } from '../club/PriceTalkPanel';
import { MarketSquadTacticsTab } from './MarketSquadTacticsTab';
import {
  type BudgetPreviewState,
  compareWithUserStarter,
  FA_FREE_SIGNING_TITLE,
  formatComparisonChip,
  getHeroOvrColor,
  MARKET_POS_CHIP_CLASS,
} from './marketUiUtils';
import { formatEuroM } from '../../utils/numberFormat';

interface TransferMarketModalProps {
  embedded?: boolean;
  mode?: 'season' | 'offseason';
  /** v12.61: the X only folds the popup into the season screen's transfer tab (the market stays open). */
  onMinimize?: () => void;
}

type CashMarketTab = 'featured' | 'explore' | 'sell' | 'squad';
type FeaturedSubTab = 'all' | 'deal' | 'loan' | 'scout' | 'fa';
type SellRoleFilter = 'ALL' | 'STARTER' | 'BENCH';
type LeagueFilter = 'ALL' | LeagueId;
type PosFilter = 'ALL' | Position;
type OvrFilter = 'ALL' | '75' | '80' | '84' | '87';
type BudgetFilter = 'ALL' | 'AFFORDABLE' | '30' | '60';

const TAB_ORDER: readonly CashMarketTab[] = ['featured', 'explore', 'sell', 'squad'];
const PAGE_SIZE = 20;

const LEAGUE_FILTER_LIST: readonly { id: LeagueFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'epl', label: 'EPL' },
  { id: 'laliga', label: '라리가' },
  { id: 'seriea', label: '세리에 A' },
  { id: 'bundesliga', label: '분데스' },
  { id: 'ligue1', label: '리그 1' },
];

const POS_FILTERS: readonly { id: PosFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'GK', label: 'GK' },
  { id: 'DF', label: 'DF' },
  { id: 'MF', label: 'MF' },
  { id: 'FW', label: 'FW' },
];

const STANCE_BADGE_CLASS: Record<SellingClubStance, string> = {
  negotiable: 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200',
  tough: 'border-amber-400/35 bg-amber-500/[0.12] text-amber-200',
  firm: 'border-rose-400/40 bg-rose-500/[0.12] text-rose-200',
};

interface ExplorerRow {
  player: Player;
  club: Club;
  leagueId: LeagueId;
  leagueLabel: string;
  clubRank: number;
  leagueSize: number;
  marketValueM: number;
  premiumPct: number;
  askingPriceM: number;
  isStarter: boolean;
  isSoleGk: boolean;
  isRetiring: boolean;
  isNfs: boolean;
  nfsReason?: string;
  isNegotiationFailed: boolean;
  stance: SellingClubStanceInfo;
  isPopularTarget: boolean;
  managerFitBonus: number;
  quickChemDelta: number;
}

type CashBuyPayload = Parameters<ReturnType<typeof useGame>['cashBuyPlayer']>[0];
type CashLoanPayload = Parameters<ReturnType<typeof useGame>['cashLoanPlayer']>[0];
type PendingTransferDeal =
  | { kind: 'buy'; payload: CashBuyPayload }
  | { kind: 'loan'; payload: CashLoanPayload };

/** v12.61: confirmation sheet for a signing or loan — fee, balance after, and squad size after. */
function TransferDealConfirmSheet({
  deal,
  availableCashM,
  squadCount,
  squadMax,
  onConfirm,
  onCancel,
}: {
  deal: PendingTransferDeal;
  availableCashM: number;
  squadCount: number;
  squadMax: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  const player = deal.payload.targetPlayer;
  const feeM = deal.kind === 'buy' ? deal.payload.feeM : deal.payload.loanFeeM;
  const fromClub = deal.kind === 'buy' ? deal.payload.sellingClub.name : deal.payload.originClub.name;
  const afterCashM = availableCashM - feeM;
  const afterCount = squadCount + 1;
  const overBy = Math.max(0, afterCount - squadMax);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-deal-confirm-title"
        className="w-full max-w-sm rounded-xl border border-line bg-panel p-4 shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[11px] font-semibold text-slate-400">
          {deal.kind === 'buy' ? '현금 영입' : '단기 임대'} · {fromClub}
        </p>
        <h3 id="transfer-deal-confirm-title" className="mt-0.5 text-base font-extrabold text-white truncate">
          {player.name} <span className="font-mono text-emerald-300">{player.ovr}</span>
        </h3>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
          <dt className="text-slate-400">{deal.kind === 'buy' ? '이적료' : '임대료'}</dt>
          <dd className="text-right font-mono font-bold text-white tabular-nums">€{feeM}M</dd>
          <dt className="text-slate-400">잔액</dt>
          <dd
            className={`text-right font-mono font-bold tabular-nums ${afterCashM < 0 ? 'text-rose-300' : 'text-slate-200'}`}
          >
            {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
          </dd>
          <dt className="text-slate-400">스쿼드</dt>
          <dd
            className={`text-right font-mono font-bold tabular-nums ${overBy > 0 ? 'text-amber-300' : 'text-slate-200'}`}
          >
            {squadCount}/{squadMax} → {afterCount}/{squadMax}
          </dd>
        </dl>
        {overBy > 0 && (
          <p className="mt-2 rounded-md border border-amber-400/30 bg-amber-500/8 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 break-keep">
            마감 전에 {overBy}명을 매각·방출해야 합니다
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="btn-ghost min-h-11 w-full text-sm">
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={afterCashM < 0}
            className="btn-primary min-h-11 w-full text-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deal.kind === 'buy' ? '영입 확정' : '임대 확정'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TransferMarketModal({
  embedded = false,
  mode = 'season',
  onMinimize,
}: TransferMarketModalProps) {
  const { state } = useGame();
  const season = state.season;

  if (mode === 'offseason') {
    const off = state.dynasty?.offseason ?? null;
    if (!season || !off) return null;
    return (
      <TransferMarketModalInner
        key={`offseason-s${off.targetSeasonNumber}`}
        embedded={embedded}
        mode="offseason"
      />
    );
  }

  const tm = season?.transferMarket ?? null;
  if (!season || !tm || !tm.isOpen) return null;

  return (
    <TransferMarketModalInner
      key={`winter-${tm.windowIndex}-${tm.triggerRound}`}
      embedded={embedded}
      mode="season"
      onMinimize={onMinimize}
    />
  );
}

function TransferMarketModalInner({
  embedded,
  mode,
  onMinimize,
}: {
  embedded: boolean;
  mode: 'season' | 'offseason';
  onMinimize?: () => void;
}) {
  const {
    state,
    activeTactic,
    transferCloseWindow,
    cashBuyPlayer: commitCashBuy,
    cashLoanPlayer: commitCashLoan,
    cashSellPlayer,
    recordFailedNegotiation,
    recordPitchedSale,
    cashDecideMegaOffer,
    cashReleasePlayer,
    cashSignFreeAgent,
    cashResolveHijack,
    offseasonDecideBigClubBid,
    offseasonSignBosman,
    offseasonTriggerBuyout,
    offseasonResolveHijack,
  } = useGame();

  // v12.61: every signing / loan goes through one confirmation sheet (fee, balance, squad size)
  const [pendingDeal, setPendingDeal] = useState<PendingTransferDeal | null>(null);
  const cashBuyPlayer = (payload: CashBuyPayload) => setPendingDeal({ kind: 'buy', payload });
  const cashLoanPlayer = (payload: CashLoanPayload) => setPendingDeal({ kind: 'loan', payload });
  const confirmPendingDeal = () => {
    if (!pendingDeal) return;
    if (pendingDeal.kind === 'buy') commitCashBuy(pendingDeal.payload);
    else commitCashLoan(pendingDeal.payload);
    setPendingDeal(null);
  };

  const [activeTab, setActiveTab] = useState<CashMarketTab>('featured');
  const [featuredSubTab, setFeaturedSubTab] = useState<FeaturedSubTab>('all');
  const [selectedFeaturedPlayerId, setSelectedFeaturedPlayerId] = useState<string | null>(null);
  const [featuredInspectorMode, setFeaturedInspectorMode] =
    useState<MarketInspectorMode>('preview');
  const [featuredCustomSlot, setFeaturedCustomSlot] =
    useState<MarketPreviewSlotRef | null>(null);
  const [featuredActiveBenchIdx, setFeaturedActiveBenchIdx] = useState<number | null>(
    null,
  );
  const [mobileFeaturedSheetOpen, setMobileFeaturedSheetOpen] = useState(false);

  // Explorer filters & Master-Detail selection
  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>('ALL');
  const [clubFilterId, setClubFilterId] = useState<string>('ALL');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [ovrFilter, setOvrFilter] = useState<OvrFilter>('ALL');
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('ALL');
  const [onlyManagerFit, setOnlyManagerFit] = useState(false);
  const [onlyChemBoost, setOnlyChemBoost] = useState(false);
  const [excludeNfs, setExcludeNfs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [explorePage, setExplorePage] = useState(1);
  const [selectedExploreKey, setSelectedExploreKey] = useState<string | null>(null);
  const [mobileExploreSheetOpen, setMobileExploreSheetOpen] = useState(false);
  const [mobileExploreFiltersOpen, setMobileExploreFiltersOpen] = useState(false);

  // v12.8.0: Compact 1~2 click inline buying negotiation state for Tab 2 Explorer
  const [negotiationTargetKey, setNegotiationTargetKey] = useState<string | null>(null);
  const [negotiationOfferM, setNegotiationOfferM] = useState<number>(0);
  const [negotiationResult, setNegotiationResult] =
    useState<TransferNegotiationResult | null>(null);

  // Right Inspector 2-Mode Switch (default: PitchBoard synergy preview) + interactive preview slot + quick 1:1 compare override
  const [exploreInspectorMode, setExploreInspectorMode] =
    useState<MarketInspectorMode>('preview');
  const [customPreviewSlot, setCustomPreviewSlot] =
    useState<MarketPreviewSlotRef | null>(null);
  const [exploreActiveBenchIdx, setExploreActiveBenchIdx] = useState<number | null>(
    null,
  );
  const [compareOverrideId, setCompareOverrideId] = useState<string | null>(null);
  const exploreRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const featuredScrollRef = useRef<HTMLDivElement | null>(null);
  const featuredLeftScrollRef = useRef<HTMLDivElement | null>(null);
  const exploreLeftScrollRef = useRef<HTMLDivElement | null>(null);

  // Sell tab filters & Incoming Love Calls desk
  const [sellRoleFilter, setSellRoleFilter] = useState<SellRoleFilter>('ALL');
  const [sellPosFilter, setSellPosFilter] = useState<PosFilter>('ALL');
  const [selectedSellPlayerId, setSelectedSellPlayerId] = useState<string | null>(null);
  const [sellInquiryNonce, setSellInquiryNonce] = useState(0);
  const [sellSkipScan, setSellSkipScan] = useState(false);
  const [mobileSellSheetOpen, setMobileSellSheetOpen] = useState(false);

  // Track Tailwind `lg:` (1024px) breakpoint so `lg:hidden` mobile bottom-sheets
  // NEVER stay invisibly open or lock document.body scroll on desktop viewports.
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      const desktop = mq.matches;
      setIsDesktopViewport(desktop);
      if (desktop) {
        setMobileFeaturedSheetOpen(false);
        setMobileExploreSheetOpen(false);
        setMobileSellSheetOpen(false);
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Always dismiss any mobile overlay sheet when switching tabs
  useEffect(() => {
    setMobileFeaturedSheetOpen(false);
    setMobileExploreSheetOpen(false);
    setMobileSellSheetOpen(false);
  }, [activeTab]);

  // Never lock body scroll during embedded offseason page flow unless a visible mobile bottom-sheet (<1024px) is open
  const hasVisibleMobileSheet =
    !isDesktopViewport &&
    ((mobileFeaturedSheetOpen && activeTab === 'featured') ||
      (mobileExploreSheetOpen && activeTab === 'explore') ||
      (mobileSellSheetOpen && activeTab === 'sell'));
  useBodyScrollLock(!embedded || hasVisibleMobileSheet);

  // Reset scroll containers to top when switching Featured sub-tabs or Explorer pages
  useEffect(() => {
    if (!embedded && featuredScrollRef.current) {
      featuredScrollRef.current.scrollTop = 0;
    }
    if (featuredLeftScrollRef.current) {
      featuredLeftScrollRef.current.scrollTop = 0;
    }
  }, [embedded, featuredSubTab]);

  useEffect(() => {
    if (exploreLeftScrollRef.current) {
      exploreLeftScrollRef.current.scrollTop = 0;
    }
  }, [explorePage]);

  // Live HUD budget preview + player detail modal + winter close confirmation + inline release confirm
  const [budgetPreview, setBudgetPreview] = useState<BudgetPreviewState | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [inlineReleaseConfirmId, setInlineReleaseConfirmId] = useState<string | null>(null);

  const season = state.season!;
  const isWinter = mode === 'season';
  const isStoryMode = Boolean(state.storyMode);
  const tm = season.transferMarket;
  const off = mode === 'offseason' ? (state.dynasty?.offseason ?? null) : null;
  const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
  const ffpChemPenalty = season.budgetState?.chemPenalty ?? 0;
  const adaptationMatches = season.playerAdaptationMatches ?? null;

  // v12.8.0: Window-scoped NFS, failed negotiation, pitched sale, and quick-sale registries
  const activeNfsIds = useMemo(
    () => (isWinter ? (tm.nfsPlayerIds ?? []) : (off?.nfsPlayerIds ?? [])),
    [isWinter, tm.nfsPlayerIds, off?.nfsPlayerIds],
  );
  const activeNfsReasons = useMemo(
    () =>
      isWinter
        ? (tm.nfsReasonByPlayerId ?? {})
        : (off?.nfsReasonByPlayerId ?? {}),
    [isWinter, tm.nfsReasonByPlayerId, off?.nfsReasonByPlayerId],
  );
  const activeFailedNegotiationIds = useMemo(
    () =>
      isWinter
        ? (tm.failedNegotiationIds ?? [])
        : (off?.failedNegotiationIds ?? []),
    [isWinter, tm.failedNegotiationIds, off?.failedNegotiationIds],
  );
  const activePitchedSaleIds = useMemo(
    () =>
      isWinter
        ? (tm.pitchedSalePlayerIds ?? [])
        : (off?.pitchedSalePlayerIds ?? []),
    [isWinter, tm.pitchedSalePlayerIds, off?.pitchedSalePlayerIds],
  );
  const activeQuickSaleUsedIds = useMemo(
    () =>
      isWinter
        ? (tm.quickSaleUsedPlayerIds ?? [])
        : (off?.quickSaleUsedPlayerIds ?? []),
    [isWinter, tm.quickSaleUsedPlayerIds, off?.quickSaleUsedPlayerIds],
  );

  const availableCashM = season.budgetState?.transferCashM ?? 0;
  const carryoverM =
    season.seasonNumber === 1
      ? (season.budgetState?.draftBudgetCarryover ?? 0)
      : 0;
  const ffpPolicy = getWinterFfpPolicy(season.budgetState, isStoryMode);
  const gate = validateMarketCloseGate(state.starters, state.bench, isStoryMode);

  const pendingHijack = isWinter
    ? (tm.pendingHijack ?? null)
    : (off?.pendingHijack ?? null);

  const loansSignedCount = tm.winterLoansSignedCount ?? 0;
  const winterUsedAcquisitions = Math.max(
    0,
    tm.maxAttempts - tm.attemptsRemaining,
  );
  const canBuyMoreWinter =
    !isWinter || (ffpPolicy.cashBuyAllowed && tm.attemptsRemaining > 0);
  const canLoanMoreWinter =
    isWinter &&
    tm.attemptsRemaining > 0 &&
    loansSignedCount < ffpPolicy.maxLoans;

  const squadEntries = useMemo(() => {
    const list: Array<{ player: Player; role: '선발' | '벤치' }> = [];
    state.starters.forEach((p) => {
      if (p) list.push({ player: p, role: '선발' });
    });
    state.bench.forEach((p) => {
      if (p) list.push({ player: p, role: '벤치' });
    });
    return list;
  }, [state.starters, state.bench]);

  const starterCount = useMemo(
    () => squadEntries.filter((e) => e.role === '선발').length,
    [squadEntries],
  );
  const benchCount = useMemo(
    () => squadEntries.filter((e) => e.role === '벤치').length,
    [squadEntries],
  );

  const userSquadPlayers = useMemo(
    () => squadEntries.map((e) => e.player),
    [squadEntries],
  );

  const filteredSellSquadEntries = useMemo(() => {
    return squadEntries.filter(({ player, role }) => {
      if (sellRoleFilter === 'STARTER' && role !== '선발') return false;
      if (sellRoleFilter === 'BENCH' && role !== '벤치') return false;
      if (sellPosFilter !== 'ALL' && player.position !== sellPosFilter) return false;
      return true;
    });
  }, [squadEntries, sellRoleFilter, sellPosFilter]);

  const weakAnalysis = useMemo(
    () => detectWeakSquadPositions(state.starters, state.bench),
    [state.starters, state.bench],
  );

  // All 95 European clubs (or Story Mode era clubs)
  const worldClubs = useMemo(
    () => getAllExplorableWorldClubs(season, state.storyMode),
    [season, state.storyMode],
  );

  const filteredClubsForDropdown = useMemo(() => {
    const base =
      leagueFilter === 'ALL'
        ? worldClubs
        : worldClubs.filter((c) => c.leagueId === leagueFilter);
    return [...base].sort((a, b) => a.club.name.localeCompare(b.club.name, 'ko'));
  }, [worldClubs, leagueFilter]);

  const quickChemEval = useMemo(
    () =>
      createQuickChemEvaluator({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: state.starters,
        tactic: activeTactic,
        managerTraitId: state.manager.traitId,
        staffCoachId,
        ffpChemPenalty,
        adaptationMatches,
      }),
    [
      state.userClub.name,
      state.formation,
      state.starters,
      activeTactic,
      state.manager.traitId,
      staffCoachId,
      ffpChemPenalty,
      adaptationMatches,
    ],
  );

  const compareSquadOptions = useMemo<CompareSquadOption[]>(() => {
    const list: CompareSquadOption[] = [];
    state.starters.forEach((p) => {
      if (p) list.push({ player: p, roleLabel: '선발', isStarter: true });
    });
    state.bench.forEach((p) => {
      if (p) list.push({ player: p, roleLabel: '벤치', isStarter: false });
    });
    return list.sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
      return b.player.ovr - a.player.ovr;
    });
  }, [state.starters, state.bench]);

  // Pre-index all 1,500+ European players once per squad/worldClubs change (zero pricing/chem recompute on filter/typing)
  const explorerBaseRows = useMemo<ExplorerRow[]>(() => {
    const nfsSet = new Set(activeNfsIds);
    const failedSet = new Set(activeFailedNegotiationIds);
    const rows: ExplorerRow[] = [];
    for (const entry of worldClubs) {
      entry.roster.forEach((player, idx) => {
        const isStarter = idx < 11;
        const pricing = computeClubDirectBuyPriceM({
          player,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isWinter,
          isStarter,
        });
        const syn = evaluateManagerPlayerSynergy(player, state.manager.traitId);
        const quickChemDelta = quickChemEval(player).chemDelta;
        const isNfs = nfsSet.has(player.id);
        const stance = evaluateSellingClubStance({
          player,
          club: entry.club,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isStarter,
          isWinter,
        });
        const isPopularTarget = isPopularHijackTarget({
          targetPlayer: player,
          season,
        });
        rows.push({
          player,
          club: entry.club,
          leagueId: entry.leagueId,
          leagueLabel: entry.leagueLabel,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          marketValueM: pricing.marketValueM,
          premiumPct: pricing.premiumPct,
          askingPriceM: pricing.askingPriceM,
          isStarter,
          isSoleGk: isSoleClubGoalkeeper(entry.roster, player.id),
          isRetiring: isPlayerRetiringLocked(player),
          isNfs,
          nfsReason: isNfs ? activeNfsReasons[player.id] : undefined,
          isNegotiationFailed: failedSet.has(player.id),
          stance,
          isPopularTarget,
          managerFitBonus: syn.bonus,
          quickChemDelta,
        });
      });
    }
    rows.sort((a, b) => b.player.ovr - a.player.ovr || a.askingPriceM - b.askingPriceM);
    return rows;
  }, [
    worldClubs,
    isWinter,
    state.manager.traitId,
    quickChemEval,
    activeNfsIds,
    activeNfsReasons,
    activeFailedNegotiationIds,
    season,
  ]);

  const explorerRows = useMemo<ExplorerRow[]>(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const minOvr = ovrFilter === 'ALL' ? 0 : Number(ovrFilter);
    const maxBudget =
      budgetFilter === 'AFFORDABLE'
        ? availableCashM
        : budgetFilter === '30'
          ? 30
          : budgetFilter === '60'
            ? 60
            : Number.POSITIVE_INFINITY;

    return explorerBaseRows.filter((row) => {
      if (leagueFilter !== 'ALL' && row.leagueId !== leagueFilter) return false;
      if (clubFilterId !== 'ALL' && row.club.id !== clubFilterId) return false;
      if (posFilter !== 'ALL' && row.player.position !== posFilter) return false;
      if (row.player.ovr < minOvr) return false;
      // v12.68.0: "within my budget" keeps only players still affordable after the worst counter-offer.
      if (
        budgetFilter === 'AFFORDABLE'
          ? getMaxCounterOfferPriceM(row.askingPriceM) > maxBudget
          : row.askingPriceM > maxBudget
      ) {
        return false;
      }
      // v12.88 "내 예산 내" means buyable: a retiring or not-for-sale player topped this list
      if (budgetFilter === 'AFFORDABLE' && (row.isRetiring || row.isNfs)) return false;
      if (onlyManagerFit && row.managerFitBonus <= 0) return false;
      if (onlyChemBoost && row.quickChemDelta <= 0) return false;
      if (excludeNfs && row.isNfs) return false;
      if (
        q &&
        !row.player.name.toLowerCase().includes(q) &&
        !row.club.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    explorerBaseRows,
    leagueFilter,
    clubFilterId,
    posFilter,
    ovrFilter,
    budgetFilter,
    onlyManagerFit,
    onlyChemBoost,
    excludeNfs,
    deferredSearchQuery,
    availableCashM,
  ]);

  const totalPages = Math.max(1, Math.ceil(explorerRows.length / PAGE_SIZE));
  const safePage = Math.min(explorePage, totalPages);
  const pagedExplorerRows = useMemo(
    () => explorerRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [explorerRows, safePage],
  );

  // Active Explorer Dossier target (defaults to first row on current page)
  const activeExploreRow = useMemo(() => {
    if (pagedExplorerRows.length === 0) return null;
    if (selectedExploreKey) {
      const found = pagedExplorerRows.find(
        (r) => `${r.club.id}-${r.player.id}` === selectedExploreKey,
      );
      if (found) return found;
    }
    // v12.88 open on the first buyable row instead of an NFS star
    return (
      pagedExplorerRows.find((r) => !r.isNfs && !r.isRetiring && !r.isSoleGk) ??
      pagedExplorerRows[0]
    );
  }, [pagedExplorerRows, selectedExploreKey]);

  const activeExploreKey = activeExploreRow
    ? `${activeExploreRow.club.id}-${activeExploreRow.player.id}`
    : null;

  // Reset per-player custom preview slot, 1:1 compare override & inline negotiation on target change
  useEffect(() => {
    setCustomPreviewSlot(null);
    setExploreActiveBenchIdx(null);
    setCompareOverrideId(null);
    setNegotiationTargetKey(null);
    setNegotiationResult(null);
  }, [activeExploreKey]);

  // PC Keyboard ↑ / ↓ explorer list navigation (immediately refreshes dossier & chem preview)
  useEffect(() => {
    if (
      activeTab !== 'explore' ||
      inspectedPlayer ||
      pendingHijack ||
      mobileExploreSheetOpen ||
      pagedExplorerRows.length <= 1
    ) {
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
      const curIdx = activeExploreKey
        ? pagedExplorerRows.findIndex(
            (r) => `${r.club.id}-${r.player.id}` === activeExploreKey,
          )
        : 0;
      const nextIdx =
        e.key === 'ArrowDown'
          ? (curIdx + 1) % pagedExplorerRows.length
          : (curIdx - 1 + pagedExplorerRows.length) % pagedExplorerRows.length;
      const nextRow = pagedExplorerRows[nextIdx];
      if (!nextRow) return;
      const nextKey = `${nextRow.club.id}-${nextRow.player.id}`;
      setSelectedExploreKey(nextKey);
      exploreRowRefs.current[nextKey]?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTab,
    inspectedPlayer,
    pendingHijack,
    mobileExploreSheetOpen,
    pagedExplorerRows,
    activeExploreKey,
  ]);

  const activeExplorePreview = useMemo(() => {
    if (!activeExploreRow) return null;
    return simulateTransferSquadPreview({
      userClubName: state.userClub.name,
      candidate: activeExploreRow.player,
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
    state.userClub.name,
    activeExploreRow,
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

  // Summer scout recommendations (computed live at regular 0% premium price, excluding NFS players)
  const summerScoutTargets = useMemo(() => {
    if (isWinter) return [];
    const weakSet = new Set(weakAnalysis.weakPositions);
    const list: ExplorerRow[] = [];
    for (const entry of worldClubs) {
      entry.roster.forEach((player, idx) => {
        if (!weakSet.has(player.position)) return;
        if (player.ovr < 79 || player.ovr > 88) return;
        if (isPlayerRetiringLocked(player)) return;
        if (isSoleClubGoalkeeper(entry.roster, player.id)) return;
        if (isPlayerMarkedNfs(player.id, activeNfsIds)) return;
        const pricing = computeClubDirectBuyPriceM({
          player,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isWinter: false,
        });
        const syn = evaluateManagerPlayerSynergy(player, state.manager.traitId);
        const stance = evaluateSellingClubStance({
          player,
          club: entry.club,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isStarter: idx < 11,
          isWinter: false,
        });
        list.push({
          player,
          club: entry.club,
          leagueId: entry.leagueId,
          leagueLabel: entry.leagueLabel,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          marketValueM: pricing.marketValueM,
          premiumPct: 0,
          askingPriceM: pricing.askingPriceM,
          isStarter: idx < 11,
          isSoleGk: false,
          isRetiring: false,
          isNfs: false,
          isNegotiationFailed: activeFailedNegotiationIds.includes(player.id),
          stance,
          isPopularTarget: isPopularHijackTarget({ targetPlayer: player, season }),
          managerFitBonus: syn.bonus,
          quickChemDelta: quickChemEval(player).chemDelta,
        });
      });
    }
    list.sort((a, b) => b.managerFitBonus - a.managerFitBonus || b.player.ovr - a.player.ovr);
    const seenClubs = new Set<string>();
    const picked: ExplorerRow[] = [];
    for (const row of list) {
      if (picked.length >= 6) break;
      if (seenClubs.has(row.club.id)) continue;
      seenClubs.add(row.club.id);
      picked.push(row);
    }
    return picked;
  }, [
    isWinter,
    worldClubs,
    weakAnalysis.weakPositions,
    state.manager.traitId,
    quickChemEval,
    activeNfsIds,
    activeFailedNegotiationIds,
    season,
  ]);

  // Selected user player's realistic sell demand evaluation + OVR 77+ quick-sale safety valve
  const selectedSellEntry = useMemo(
    () => squadEntries.find((e) => e.player.id === selectedSellPlayerId) ?? null,
    [squadEntries, selectedSellPlayerId],
  );
  const selectedSellEvaluation = useMemo(() => {
    if (!selectedSellEntry) return null;
    return evaluateRealisticCashSellOffers({
      player: selectedSellEntry.player,
      season,
      storyMode: state.storyMode,
      isWinter,
    });
  }, [selectedSellEntry, season, state.storyMode, isWinter]);
  const selectedSellOffers = selectedSellEvaluation?.offers ?? [];
  const selectedSellNoBidReason = selectedSellEvaluation?.noBidReason ?? null;
  const selectedSellQuickSaleUsed = selectedSellEntry
    ? activeQuickSaleUsedIds.includes(selectedSellEntry.player.id)
    : false;
  const selectedQuickSaleOffer = useMemo(() => {
    if (
      !selectedSellEntry ||
      !selectedSellEvaluation ||
      selectedSellEvaluation.offers.length > 0 ||
      !selectedSellEvaluation.canQuickSale ||
      selectedSellQuickSaleUsed
    ) {
      return null;
    }
    return generateQuickSaleDiscountOffer({
      player: selectedSellEntry.player,
      season,
      storyMode: state.storyMode,
    });
  }, [
    selectedSellEntry,
    selectedSellEvaluation,
    selectedSellQuickSaleUsed,
    season,
    state.storyMode,
  ]);

  const effectiveSellMinSquadSize = isWinter
    ? FLUID_MIN_SQUAD_SIZE
    : OFFSEASON_MIN_SQUAD_SIZE;

  const acquiredWindowIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...(season.acquiredInCurrentWindowIds ?? []),
          ...(off?.summerSignedPlayerIds ?? []),
        ]),
      ),
    [season.acquiredInCurrentWindowIds, off?.summerSignedPlayerIds],
  );

  const selectedSellGuard = useMemo(() => {
    if (!selectedSellEntry) return null;
    return canReleaseOrSellFromUserSquad(
      state.starters,
      state.bench,
      selectedSellEntry.player.id,
      {
        minSquadSize: effectiveSellMinSquadSize,
        forCashSale: true,
        acquiredInCurrentWindowIds: acquiredWindowIds,
      },
    );
  }, [
    selectedSellEntry,
    state.starters,
    state.bench,
    effectiveSellMinSquadSize,
    acquiredWindowIds,
  ]);

  const faListings = useMemo(
    () => getAlwaysFaMarketListings(season),
    [season],
  );
  const needsEmergencyFa =
    gate.totalCount < gate.minRequired &&
    (availableCashM < 15 ||
      gate.gkCount < 1 ||
      (isWinter && !canBuyMoreWinter && !canLoanMoreWinter));

  const pendingMegaOffer =
    isWinter && tm.winterMegaOffer?.status === 'pending'
      ? tm.winterMegaOffer
      : null;
  const pendingSummerBids =
    !isWinter && off
      ? off.bigClubBids.filter((b) => b.status === 'pending')
      : [];
  const sellTabAlertCount =
    (pendingMegaOffer ? 1 : 0) + pendingSummerBids.length;

  const lastMessage = isWinter ? tm.lastActionMessage : off?.summerLastMessage;

  // Featured sub-segment counts
  const bargainList = tm.winterBargainPool ?? [];
  const loanList = tm.winterLoanPool ?? [];
  const winterScoutList = tm.winterScoutTargets ?? [];
  const bosmanList = off?.bosmanPool ?? [];
  const buyoutList = off?.buyoutTargets ?? [];

  const featuredSubTabs = useMemo(() => {
    if (isWinter) {
      const items: Array<{ id: FeaturedSubTab; label: string; count?: number }> = [
        { id: 'all', label: '전체 요약' },
        { id: 'deal', label: '바겐세일', count: bargainList.length },
        { id: 'loan', label: '6개월 임대', count: loanList.length },
        { id: 'scout', label: '맞춤 추천', count: winterScoutList.length },
      ];
      if (faListings.length > 0) {
        items.push({ id: 'fa', label: 'FA 풀', count: faListings.length });
      }
      return items;
    }
    const items: Array<{ id: FeaturedSubTab; label: string; count?: number }> = [
      { id: 'all', label: '전체 요약' },
      { id: 'deal', label: '보스만 FA', count: bosmanList.length },
      { id: 'loan', label: '바이아웃', count: buyoutList.length },
      { id: 'scout', label: '맞춤 추천', count: summerScoutTargets.length },
    ];
    if (faListings.length > 0) {
      items.push({ id: 'fa', label: 'FA 풀', count: faListings.length });
    }
    return items;
  }, [
    isWinter,
    bargainList.length,
    loanList.length,
    winterScoutList.length,
    bosmanList.length,
    buyoutList.length,
    summerScoutTargets.length,
    faListings.length,
  ]);

  // Tab 1 (Featured) unified candidate registry for right-hand PitchBoard & synergy link preview
  const featuredCandidates = useMemo<
    Array<{
      player: Player;
      subtitle: string;
      priceLabel: string;
      badgeLabel: string;
      club?: Club;
    }>
  >(() => {
    const out: Array<{
      player: Player;
      subtitle: string;
      priceLabel: string;
      badgeLabel: string;
      club?: Club;
    }> = [];
    const seen = new Set<string>();
    const pushUnique = (item: {
      player: Player;
      subtitle: string;
      priceLabel: string;
      badgeLabel: string;
      club?: Club;
    }) => {
      if (seen.has(item.player.id)) return;
      seen.add(item.player.id);
      out.push(item);
    };

    if (isWinter) {
      for (const b of bargainList) {
        pushUnique({
          player: b.player,
          subtitle: `${b.sellingClub.name} · ${LEAGUE_LABELS[b.sellingLeagueId]}`,
          priceLabel: `€${b.askingPriceM}M (-${b.discountPct}%)`,
          badgeLabel: '바겐세일',
          club: b.sellingClub,
        });
      }
      for (const loan of loanList) {
        pushUnique({
          player: loan.player,
          subtitle: `${loan.originClub.name} · ${LEAGUE_LABELS[loan.originLeagueId]}`,
          priceLabel: `임대료 €${loan.loanFeeM}M`,
          badgeLabel: '6개월 임대',
          club: loan.originClub,
        });
      }
      for (const sc of winterScoutList) {
        const clubEntry = worldClubs.find(
          (e) =>
            e.club.name === sc.clubName &&
            e.roster.some((p) => p.id === sc.player.id),
        );
        pushUnique({
          player: sc.player,
          subtitle: sc.clubName,
          priceLabel: `€${sc.marketValueM}M`,
          badgeLabel: '스카우트 추천',
          club: clubEntry?.club,
        });
      }
    } else {
      for (const fa of bosmanList) {
        pushUnique({
          player: fa.player,
          subtitle: fa.archetypeLabel,
          priceLabel: `계약금 €${fa.signingBonusM}M`,
          badgeLabel: '보스만 FA',
        });
      }
      for (const b of buyoutList) {
        pushUnique({
          player: b.player,
          subtitle: `${b.club.name} (${b.leagueKoreanName} ${b.finalRank}위)`,
          priceLabel: `바이아웃 €${b.buyoutFeeM}M`,
          badgeLabel: '바이아웃',
          club: b.club,
        });
      }
      for (const row of summerScoutTargets) {
        pushUnique({
          player: row.player,
          subtitle: `${row.club.name} · 여름 정가`,
          priceLabel: `€${row.askingPriceM}M`,
          badgeLabel: '스카우트 추천',
          club: row.club,
        });
      }
    }
    for (const item of faListings.slice(0, 24)) {
      const badgeLabel = item.isDramaShock
        ? '라커룸 불화'
        : item.isRecentlyReleased
          ? '최근 방출'
          : item.isEmergencyFree
            ? '무료 영입'
            : item.isRareVeteran
              ? '베테랑 FA'
              : 'FA 풀';
      pushUnique({
        player: item.player,
        subtitle: item.isDramaShock
          ? `계약 해지 (${item.dramaOriginClubName ?? '자유계약'}) · 초기 사기 -2`
          : '무소속 자유계약(FA)',
        priceLabel: item.isEmergencyFree
          ? '€0 무료 영입'
          : `계약금 €${item.signingBonusM}M`,
        badgeLabel,
      });
    }
    return out;
  }, [
    isWinter,
    bargainList,
    loanList,
    winterScoutList,
    worldClubs,
    bosmanList,
    buyoutList,
    summerScoutTargets,
    faListings,
  ]);

  const activeFeaturedCandidate = useMemo(() => {
    if (featuredCandidates.length === 0) return null;
    if (selectedFeaturedPlayerId) {
      const found = featuredCandidates.find(
        (c) => c.player.id === selectedFeaturedPlayerId,
      );
      if (found) return found;
    }
    return featuredCandidates[0];
  }, [featuredCandidates, selectedFeaturedPlayerId]);

  const activeFeaturedPlayerId = activeFeaturedCandidate?.player.id ?? null;

  useEffect(() => {
    setFeaturedCustomSlot(null);
    setFeaturedActiveBenchIdx(null);
  }, [activeFeaturedPlayerId]);

  const activeFeaturedPreview = useMemo(() => {
    if (!activeFeaturedCandidate) return null;
    return simulateTransferSquadPreview({
      userClubName: state.userClub.name,
      candidate: activeFeaturedCandidate.player,
      formation: state.formation,
      starters: state.starters,
      bench: state.bench,
      tactic: activeTactic,
      managerTraitId: state.manager.traitId,
      staffCoachId,
      ffpChemPenalty,
      adaptationMatches,
      replaceSlot: featuredCustomSlot,
    });
  }, [
    state.userClub.name,
    activeFeaturedCandidate,
    state.formation,
    state.starters,
    state.bench,
    activeTactic,
    state.manager.traitId,
    staffCoachId,
    ffpChemPenalty,
    adaptationMatches,
    featuredCustomSlot,
  ]);

  const handleSelectFeaturedPreview = (playerId: string, openMobileSheet = false) => {
    setSelectedFeaturedPlayerId(playerId);
    if (openMobileSheet && !isDesktopViewport) {
      setMobileFeaturedSheetOpen(true);
    }
  };

  // Swipe & arrow-key navigation across 4 tabs
  const swipeHandlers = useTabSwipeAndKeys({
    tabs: TAB_ORDER,
    activeTab,
    onChangeTab: (nextTab) => {
      setActiveTab(nextTab);
      setBudgetPreview(null);
    },
    isModal: !embedded,
    enabled:
      !inspectedPlayer &&
      !pendingHijack &&
      !closeConfirmOpen &&
      !mobileFeaturedSheetOpen &&
      !mobileExploreSheetOpen &&
      !mobileSellSheetOpen,
  });

  useModalEscape(
    () => {
      if (closeConfirmOpen) {
        setCloseConfirmOpen(false);
        return;
      }
      if (mobileFeaturedSheetOpen) {
        setMobileFeaturedSheetOpen(false);
        return;
      }
      if (mobileExploreSheetOpen) {
        setMobileExploreSheetOpen(false);
        return;
      }
      if (mobileSellSheetOpen) {
        setMobileSellSheetOpen(false);
        return;
      }
      if (!embedded && onMinimize && !pendingHijack) {
        onMinimize();
        return;
      }
      if (!embedded && gate.canClose && !pendingHijack) {
        setCloseConfirmOpen(true);
      }
    },
    !inspectedPlayer && !pendingHijack,
  );

  const renderManagerFitTag = (player: Player) => {
    const syn = evaluateManagerPlayerSynergy(player, state.manager.traitId);
    if (syn.bonus <= 0) return null;
    const traitName = state.manager.traitId
      ? (MANAGER_TRAITS[state.manager.traitId]?.name ?? '감독 궁합')
      : '감독 궁합';
    return (
      <span
        title={`내 감독 궁합 일치 (${traitName})`}
        className="inline-flex items-center gap-0.5 rounded border border-amber-400/35 bg-amber-500/[0.12] px-1.5 py-px text-[9.5px] font-bold text-amber-200 whitespace-nowrap shrink-0"
      >
        ★ 궁합
      </span>
    );
  };

  const handleCloseMarket = () => {
    if (!gate.canClose || pendingHijack) return;
    setCloseConfirmOpen(true);
  };

  const handleConfirmCloseMarket = () => {
    if (!gate.canClose || pendingHijack) return;
    setCloseConfirmOpen(false);
    transferCloseWindow();
  };

  const ffpHelpItems = season.budgetState
    ? buildFfpPenaltyHelpItems(season.budgetState)
    : [];

  // Active HUD budget preview (hovering/focusing an action, or active explorer target when on explore tab)
  const effectiveBudgetPreview = useMemo<BudgetPreviewState | null>(() => {
    if (budgetPreview) return budgetPreview;
    // v12.88 no spend preview for a player who cannot be bought (NFS · retiring · sole GK)
    if (
      activeTab === 'explore' &&
      activeExploreRow &&
      !activeExploreRow.isNfs &&
      !activeExploreRow.isRetiring &&
      !activeExploreRow.isSoleGk
    ) {
      return {
        deltaM: -activeExploreRow.askingPriceM,
        label: activeExploreRow.player.name,
      };
    }
    return null;
  }, [budgetPreview, activeTab, activeExploreRow]);

  const handleTriggerLoveCallInquiry = (playerId: string) => {
    const wasAlreadyPitched = activePitchedSaleIds.includes(playerId);
    setSelectedSellPlayerId(playerId);
    setSellSkipScan(wasAlreadyPitched);
    if (!wasAlreadyPitched) {
      recordPitchedSale(playerId);
      setSellInquiryNonce((n) => n + 1);
    }
    if (!isDesktopViewport) {
      setMobileSellSheetOpen(true);
    }
  };

  const handleSelectExploreSlot = (slot: MarketPreviewSlotRef) => {
    if (slot.area === 'bench') {
      // Bench click NEVER alters the 11 starters on the pitch above.
      setExploreActiveBenchIdx((prev) =>
        prev === slot.index ? null : slot.index,
      );
      return;
    }
    if (
      customPreviewSlot?.area === 'starter' &&
      customPreviewSlot.index === slot.index
    ) {
      setCustomPreviewSlot(null);
      return;
    }
    setCustomPreviewSlot(slot);
  };

  const handleSelectFeaturedSlot = (slot: MarketPreviewSlotRef) => {
    if (slot.area === 'bench') {
      // Bench click NEVER alters the 11 starters on the pitch above.
      setFeaturedActiveBenchIdx((prev) =>
        prev === slot.index ? null : slot.index,
      );
      return;
    }
    if (
      featuredCustomSlot?.area === 'starter' &&
      featuredCustomSlot.index === slot.index
    ) {
      setFeaturedCustomSlot(null);
      return;
    }
    setFeaturedCustomSlot(slot);
  };

  // Reusable Explorer Live Scout Dossier renderer (used in PC Fit-to-View right pane & Mobile bottom sheet)
  const renderExploreDossier = (row: ExplorerRow, isMobileSheet = false) => {
    const rowKey = `${row.club.id}-${row.player.id}`;
    const isNegotiating = negotiationTargetKey === rowKey;
    const minOfferM = Math.max(2, Math.round(row.askingPriceM * 0.85));
    const maxOfferM = Math.max(row.askingPriceM + 5, Math.round(row.askingPriceM * 1.3));
    const effectiveOfferM = isNegotiating
      ? Math.max(minOfferM, Math.min(maxOfferM, negotiationOfferM))
      : row.askingPriceM;
    const canAffordBaseline = availableCashM >= row.askingPriceM;
    const canAffordOffer = availableCashM >= effectiveOfferM;
    const blockedByMarket =
      row.isSoleGk ||
      row.isRetiring ||
      row.isNfs ||
      row.isNegotiationFailed ||
      !canBuyMoreWinter ||
      gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
    const disabled = blockedByMarket || !canAffordBaseline;
    const afterCashM = availableCashM - effectiveOfferM;
    const comparison = compareWithUserStarter(
      row.player,
      state.starters,
      state.bench,
      compareOverrideId,
      state.formation,
    );

    const openInlineNegotiation = () => {
      setNegotiationTargetKey(rowKey);
      setNegotiationOfferM(row.askingPriceM);
      setNegotiationResult(null);
    };

    const submitNegotiationOffer = () => {
      if (blockedByMarket || !canAffordOffer) return;
      setBudgetPreview(null);
      const res = evaluateTransferNegotiation({
        player: row.player,
        club: row.club,
        clubRank: row.clubRank,
        leagueSize: row.leagueSize,
        isStarter: row.isStarter,
        isWinter,
        askingPriceM: row.askingPriceM,
        offeredPriceM: effectiveOfferM,
      });
      if (res.outcome === 'accepted') {
        setNegotiationTargetKey(null);
        setNegotiationResult(null);
        cashBuyPlayer({
          targetPlayer: row.player,
          sellingClub: row.club,
          sellingLeagueId: row.leagueId,
          feeM: effectiveOfferM,
          rollHijack: true,
          acceptedFromCounterOffer: false,
        });
        if (isMobileSheet) setMobileExploreSheetOpen(false);
        return;
      }
      if (res.outcome === 'counter') {
        setNegotiationResult(res);
        return;
      }
      // Rejected / breakdown -> persist lock for the rest of this window
      setNegotiationResult(res);
      recordFailedNegotiation(row.player.id, res.message);
    };

    const acceptCounterOffer = (counterPriceM: number) => {
      if (availableCashM < counterPriceM) return;
      setBudgetPreview(null);
      setNegotiationTargetKey(null);
      setNegotiationResult(null);
      // STRICT MUTUAL EXCLUSION: acceptedFromCounterOffer === true -> 0% hijack guaranteed!
      cashBuyPlayer({
        targetPlayer: row.player,
        sellingClub: row.club,
        sellingLeagueId: row.leagueId,
        feeM: counterPriceM,
        acceptedFromCounterOffer: true,
        skipHijackCheck: true,
      });
      if (isMobileSheet) setMobileExploreSheetOpen(false);
    };

    const quickOfferPresets = [
      { label: '-5%', priceM: Math.max(2, Math.round(row.askingPriceM * 0.95)) },
      { label: '기준가', priceM: row.askingPriceM },
      { label: '+10%', priceM: Math.round(row.askingPriceM * 1.1) },
      { label: '+20%', priceM: Math.round(row.askingPriceM * 1.2) },
    ];

    return (
      <div className="relative overflow-visible rounded-xl border border-white/[0.1] bg-[#101723] text-slate-100">
        {/* Club-toned 2px accent bar + Slim Candidate Header */}
        <div className="overflow-hidden rounded-t-xl">
        <div
          className="h-[2px] w-full"
          style={{
            background: `linear-gradient(90deg, ${row.club.primaryColor || '#10b981'} 0%, ${row.club.secondaryColor || '#38bdf8'} 100%)`,
          }}
        />

        {/* Slim Candidate Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0d1420] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <JerseySvg
              primaryColor={row.club.primaryColor}
              secondaryColor={row.club.secondaryColor}
              pattern={row.club.pattern}
              label={row.club.shortName}
              size={30}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className={`rounded border px-1 py-px text-[9px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[row.player.position]}`}
                >
                  {row.player.mainPositions[0] ?? row.player.position}
                </span>
                <CountryFlagSvg code={row.player.nationalityCode} size="xs" />
                <button
                  type="button"
                  onClick={() => setInspectedPlayer(row.player)}
                  className="text-left text-[13px] font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                >
                  {formatPlayerRecordName(row.player)}
                </button>
                {renderManagerFitTag(row.player)}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-400 tabular-nums">
                <span className="truncate">
                  {row.club.name} · {row.leagueLabel} {row.clubRank}위{formatKnownPlayerAge(row.player) ? ` · ${formatKnownPlayerAge(row.player)}` : ''}
                </span>
                {row.isNfs ? (
                  <span className="rounded border border-rose-400/50 bg-rose-500/[0.16] px-1.5 py-px text-[9px] font-black text-rose-200 whitespace-nowrap shrink-0">
                    🔒 NFS · 판매 불가
                  </span>
                ) : row.isNegotiationFailed ? (
                  <span className="rounded border border-slate-500/45 bg-slate-500/[0.18] px-1.5 py-px text-[9px] font-black text-slate-300 whitespace-nowrap shrink-0">
                    이번 시장 협상 결렬
                  </span>
                ) : (
                  <span
                    title={row.stance.reason}
                    className={`rounded border px-1.5 py-px text-[9px] font-extrabold whitespace-nowrap shrink-0 ${STANCE_BADGE_CLASS[row.stance.stance]}`}
                  >
                    {row.stance.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right tabular-nums">
              <div
                className={`font-display text-xl font-black leading-none ${getHeroOvrColor(row.player.ovr)}`}
              >
                {row.player.ovr}
              </div>
              <div className="text-[8.5px] font-bold tracking-wider text-slate-500">
                OVR
              </div>
            </div>
            {isMobileSheet && (
              <button
                type="button"
                onClick={() => setMobileExploreSheetOpen(false)}
                aria-label="도시에 닫기"
                className="modal-close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        </div>

        {/* Mode Switch */}
        {activeExplorePreview && (
          <div className="px-2.5 pt-1.5 pb-1">
            <MarketInspectorModeSwitch
              mode={exploreInspectorMode}
              onChange={setExploreInspectorMode}
              chemDelta={
                customPreviewSlot !== null ? activeExplorePreview.chemDelta : 0
              }
            />
          </div>
        )}

        {/* Center Body: Natural-Ratio Formation Pitch OR Detailed Analysis */}
        {exploreInspectorMode === 'preview' && activeExplorePreview ? (
          <div className="px-2.5 pb-2">
            <FormationSynergyPreviewPitch
              candidate={row.player}
              formation={state.formation}
              preview={activeExplorePreview}
              originalStarters={state.starters}
              originalBench={state.bench}
              previewActive={customPreviewSlot !== null}
              managerTraitId={state.manager.traitId}
              tactic={activeTactic}
              staffCoachId={staffCoachId}
              adaptationMatches={adaptationMatches}
              hasCustomSlot={customPreviewSlot !== null}
              activeBenchIndex={exploreActiveBenchIdx}
              onSelectSlot={handleSelectExploreSlot}
              onResetSlot={() => {
                setCustomPreviewSlot(null);
              }}
              onInspectPlayer={setInspectedPlayer}
              fitToView
            />
          </div>
        ) : (
          <div className="px-2.5 pb-2 space-y-2.5">
            {activeExplorePreview && (
              <MarketPreviewSummaryStrip
                preview={activeExplorePreview}
                managerTraitId={state.manager.traitId}
                previewActive={customPreviewSlot !== null}
              />
            )}
            <CompactFourStats player={row.player} />
            <StarterHeadToHeadCard
              target={row.player}
              comparison={comparison}
              squadOptions={compareSquadOptions}
              selectedComparePlayerId={compareOverrideId}
              onSelectComparePlayerId={setCompareOverrideId}
            />
          </div>
        )}

        {/* Compact Bottom Pricing, Negotiation Desk & Action CTA Footer */}
        <div className="rounded-b-xl border-t border-white/[0.07] bg-[#0d1420] px-2.5 py-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] tabular-nums">
            <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
              <span className="whitespace-nowrap">
                시장가 <strong className="text-slate-200">€{row.marketValueM}M</strong>
              </span>
              <span className="text-slate-600">·</span>
              {row.premiumPct > 0 ? (
                <span className="font-bold text-amber-300 whitespace-nowrap">
                  겨울 +{row.premiumPct}%
                </span>
              ) : (
                <span className="font-bold text-emerald-300 whitespace-nowrap">여름 정가</span>
              )}
              {row.isPopularTarget && !row.isNfs && !isStoryMode && (
                <span
                  title="인기 매물은 1차 협상 수락 시 경쟁 빅클럽 하이재킹(+8~15%) 확률이 높습니다. (역제안 수락 시 하이재킹 0%)"
                  className="rounded border border-amber-400/35 bg-amber-500/[0.10] px-1 py-px text-[9px] font-bold text-amber-200 whitespace-nowrap"
                >
                  🔥 인기 매물
                </span>
              )}
            </div>
            <div className="whitespace-nowrap text-slate-400">
              예산{' '}
              <span
                className={`font-extrabold ${
                  canAffordOffer ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
              </span>
            </div>
          </div>

          {/* NFS 1-line Lock Banner */}
          {row.isNfs && (
            <div className="rounded-lg border border-rose-400/35 bg-rose-500/[0.09] px-2.5 py-1.5 text-[10.5px] text-rose-100 break-keep leading-snug">
              <span className="font-black text-rose-200">🔒 NFS · 판매 불가:</span>{' '}
              {row.nfsReason ?? '원소속 구단의 핵심 프랜차이즈 자원으로 이번 시장 이적이 불가합니다.'}
            </div>
          )}

          {/* Negotiation Breakdown Banner */}
          {!row.isNfs && row.isNegotiationFailed && (
            <div className="rounded-lg border border-slate-500/35 bg-slate-500/[0.10] px-2.5 py-1.5 text-[10.5px] text-slate-300 break-keep leading-snug">
              {negotiationResult?.outcome === 'rejected'
                ? negotiationResult.message
                : '이번 이적시장에서 원소속 구단과의 협상이 결렬되어 다음 시장까지 재협상할 수 없습니다.'}
            </div>
          )}

          {/* Inline 1~2 Click Negotiation Desk */}
          {isNegotiating && !blockedByMarket && (
            <div className="rounded-lg border border-white/[0.1] bg-[#0a1019] p-2.5 space-y-2">
              {negotiationResult?.outcome === 'counter' && negotiationResult.counterPriceM ? (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-amber-400/45 bg-amber-500/[0.15] px-1.5 py-px text-[9px] font-black text-amber-200 whitespace-nowrap">
                          구단 역제안 +{negotiationResult.counterMarkupPct}%
                        </span>
                        <span className="rounded border border-emerald-400/40 bg-emerald-500/[0.12] px-1.5 py-px text-[9px] font-extrabold text-emerald-200 whitespace-nowrap">
                          하이재킹 0% 보장
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-200 break-keep leading-snug">
                        {negotiationResult.message}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-display text-lg font-black text-amber-300 leading-none">
                        €{negotiationResult.counterPriceM}M
                      </div>
                      <div className="text-[9px] text-slate-400 mt-0.5">최종 요구액</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNegotiationTargetKey(null);
                        setNegotiationResult(null);
                      }}
                      className="btn-ghost min-h-8 px-2.5 text-[11px] whitespace-nowrap"
                    >
                      협상 철수
                    </button>
                    <button
                      type="button"
                      disabled={availableCashM < negotiationResult.counterPriceM}
                      onClick={() => acceptCounterOffer(negotiationResult.counterPriceM!)}
                      className={`flex-1 min-h-8 rounded-lg border px-3 text-[11.5px] font-extrabold whitespace-nowrap tabular-nums transition-colors ${
                        availableCashM < negotiationResult.counterPriceM
                          ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                          : 'border-amber-400/55 bg-amber-500/[0.18] text-amber-100 hover:border-amber-300/80 hover:bg-amber-500/[0.28] hover:text-white cursor-pointer'
                      }`}
                    >
                      {availableCashM < negotiationResult.counterPriceM
                        ? `예산 부족 (€${negotiationResult.counterPriceM}M 필요)`
                        : `역제안 수락 · €${negotiationResult.counterPriceM}M`}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-extrabold text-slate-200 whitespace-nowrap">
                      제안가 선택{' '}
                      <span className="font-normal text-slate-400">
                        ({row.stance.label} · {row.stance.reason})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNegotiationTargetKey(null);
                        setNegotiationResult(null);
                      }}
                      className="text-[10px] font-bold text-slate-400 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      취소
                    </button>
                  </div>

                  {/* Quick Offer Presets (-5% / 기준가 / +10% / +20%) */}
                  <div className="grid grid-cols-4 gap-1 tabular-nums">
                    {quickOfferPresets.map((preset) => {
                      const active = effectiveOfferM === preset.priceM;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setNegotiationOfferM(preset.priceM)}
                          className={`rounded-md border px-1.5 py-1 text-center transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/[0.18] text-emerald-100'
                              : 'border-white/[0.08] bg-[#101723] text-slate-300 hover:border-white/[0.18]'
                          }`}
                        >
                          <div className="text-[9.5px] font-bold whitespace-nowrap">{preset.label}</div>
                          <div className="text-[10.5px] font-black whitespace-nowrap">€{preset.priceM}M</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Fine Adjust Stepper + Submit Bid */}
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <div className="inline-flex items-center rounded-lg border border-white/[0.1] bg-[#101723] overflow-hidden shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationOfferM((v) => Math.max(minOfferM, v - 1))
                        }
                        aria-label="제안가 1M 감소"
                        className="px-2 py-1 text-xs font-black text-slate-300 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                      >
                        -
                      </button>
                      <span className="px-2 text-[11px] font-black text-white whitespace-nowrap">
                        €{effectiveOfferM}M
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationOfferM((v) => Math.min(maxOfferM, v + 1))
                        }
                        aria-label="제안가 1M 증가"
                        className="px-2 py-1 text-xs font-black text-slate-300 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!canAffordOffer}
                      onMouseEnter={() =>
                        setBudgetPreview({ deltaM: -effectiveOfferM, label: row.player.name })
                      }
                      onMouseLeave={() => setBudgetPreview(null)}
                      onClick={submitNegotiationOffer}
                      className={`flex-1 min-h-8 rounded-lg border px-3 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                        !canAffordOffer
                          ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                          : 'border-emerald-400/55 bg-emerald-500/[0.18] text-emerald-100 hover:border-emerald-300/80 hover:bg-emerald-500/[0.28] hover:text-white cursor-pointer'
                      }`}
                    >
                      {!canAffordOffer
                        ? `예산 부족 (€${effectiveOfferM}M)`
                        : `공식 제안 발송 · €${effectiveOfferM}M`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!isNegotiating && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInspectedPlayer(row.player)}
                className="btn-ghost min-h-8 px-2.5 text-[11px] whitespace-nowrap"
              >
                상세
              </button>
              <button
                type="button"
                disabled={disabled}
                onMouseEnter={() =>
                  !disabled &&
                  setBudgetPreview({ deltaM: -row.askingPriceM, label: row.player.name })
                }
                onMouseLeave={() => setBudgetPreview(null)}
                onClick={() => {
                  setBudgetPreview(null);
                  openInlineNegotiation();
                }}
                className={`flex-1 min-h-8 rounded-lg border px-3 text-[11.5px] font-extrabold whitespace-nowrap transition-colors tabular-nums ${
                  disabled
                    ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                    : 'border-emerald-400/45 bg-emerald-500/[0.15] text-emerald-100 hover:border-emerald-300/75 hover:bg-emerald-500/[0.24] hover:text-white cursor-pointer'
                }`}
              >
                {row.isNfs ? (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    NFS · 판매 불가
                  </span>
                ) : row.isNegotiationFailed ? (
                  '이번 시장 협상 결렬'
                ) : row.isSoleGk ? (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    상대 구단 유일 GK 잠금
                  </span>
                ) : row.isRetiring ? (
                  '은퇴 예정 선수'
                ) : !ffpPolicy.cashBuyAllowed && isWinter ? (
                  'FFP 2단계 현금 영입 제한'
                ) : isWinter && tm.attemptsRemaining <= 0 ? (
                  '겨울 영입 한도 도달'
                ) : gate.totalCount >= FLUID_MAX_SQUAD_SIZE ? (
                  `스쿼드 최대(${FLUID_MAX_SQUAD_SIZE}명) 도달`
                ) : !canAffordBaseline ? (
                  `예산 부족 (€${row.askingPriceM}M 필요)`
                ) : (
                  `영입 협상 · 기준 €${row.askingPriceM}M`
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Tab 1 (Featured) Live PitchBoard & Synergy Preview Dossier
  const renderFeaturedPreviewDossier = (isMobileSheet = false) => {
    if (!activeFeaturedCandidate || !activeFeaturedPreview) {
      return (
        <div className="empty-state rounded-xl border border-white/[0.08] bg-[#101723] py-12 px-4 text-xs">
          특집 카드를 고르면 내 피치와 시너지 연결선이 표시됩니다.
        </div>
      );
    }

    const { player, subtitle, priceLabel, badgeLabel, club } = activeFeaturedCandidate;
    const comparison = compareWithUserStarter(
      player,
      state.starters,
      state.bench,
      compareOverrideId,
      state.formation,
    );

    return (
      <div className="relative overflow-visible rounded-xl border border-white/[0.1] bg-[#101723] text-slate-100">
        <div className="overflow-hidden rounded-t-xl">
        <div
          className="h-[2px] w-full"
          style={{
            background: club
              ? `linear-gradient(90deg, ${club.primaryColor || '#10b981'} 0%, ${club.secondaryColor || '#38bdf8'} 100%)`
              : 'linear-gradient(90deg, #10b981 0%, #f59e0b 100%)',
          }}
        />

        {/* Slim Candidate Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0d1420] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            {club && (
              <JerseySvg
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                pattern={club.pattern}
                label={club.shortName}
                size={30}
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="rounded border border-emerald-400/35 bg-emerald-500/[0.12] px-1 py-px text-[8.5px] font-black text-emerald-200 whitespace-nowrap shrink-0">
                  {badgeLabel}
                </span>
                <span
                  className={`rounded border px-1 py-px text-[9px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[player.position]}`}
                >
                  {player.mainPositions[0] ?? player.position}
                </span>
                <CountryFlagSvg code={player.nationalityCode} size="xs" />
                <button
                  type="button"
                  onClick={() => setInspectedPlayer(player)}
                  className="text-left text-[13px] font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                >
                  {formatPlayerRecordName(player)}
                </button>
                {renderManagerFitTag(player)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400 truncate tabular-nums">
                {subtitle} · <strong className="text-slate-200">{priceLabel}</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right tabular-nums">
              <div className={`font-display text-xl font-black leading-none ${getHeroOvrColor(player.ovr)}`}>
                {player.ovr}
              </div>
              <div className="text-[8.5px] font-bold text-slate-500">OVR</div>
            </div>
            {isMobileSheet && (
              <button
                type="button"
                onClick={() => setMobileFeaturedSheetOpen(false)}
                aria-label="프리뷰 닫기"
                className="modal-close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        </div>

        {/* Mode Switch */}
        <div className="px-2.5 pt-1.5 pb-1">
          <MarketInspectorModeSwitch
            mode={featuredInspectorMode}
            onChange={setFeaturedInspectorMode}
            chemDelta={
              featuredCustomSlot !== null ? activeFeaturedPreview.chemDelta : 0
            }
          />
        </div>

        {/* Center Body: Natural-Ratio Formation Pitch OR Detailed Analysis */}
        {featuredInspectorMode === 'preview' ? (
          <div className="px-2.5 pb-2.5">
            <FormationSynergyPreviewPitch
              candidate={player}
              formation={state.formation}
              preview={activeFeaturedPreview}
              originalStarters={state.starters}
              originalBench={state.bench}
              previewActive={featuredCustomSlot !== null}
              managerTraitId={state.manager.traitId}
              tactic={activeTactic}
              staffCoachId={staffCoachId}
              adaptationMatches={adaptationMatches}
              hasCustomSlot={featuredCustomSlot !== null}
              activeBenchIndex={featuredActiveBenchIdx}
              onSelectSlot={handleSelectFeaturedSlot}
              onResetSlot={() => {
                setFeaturedCustomSlot(null);
              }}
              onInspectPlayer={setInspectedPlayer}
              fitToView
            />
          </div>
        ) : (
          <div className="px-2.5 pb-2.5 space-y-2.5">
            <MarketPreviewSummaryStrip
              preview={activeFeaturedPreview}
              managerTraitId={state.manager.traitId}
              previewActive={featuredCustomSlot !== null}
            />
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
      </div>
    );
  };

  const innerContent = (
    <div
      className={
        embedded
          ? 'flex w-full flex-col h-auto max-h-none overflow-x-clip touch-pan-y rounded-xl border border-white/[0.08] bg-[#0b111b] text-slate-100 lg:h-[88dvh] lg:max-h-[92dvh] lg:min-h-0 lg:overflow-hidden'
          : 'modal-panel relative flex h-[92dvh] max-h-[94dvh] lg:h-[92dvh] lg:max-h-[94dvh] min-h-0 w-[96vw] max-w-[1440px] flex-col overflow-hidden touch-pan-y border-white/[0.1] bg-[#0b111b] text-slate-100'
      }
      {...swipeHandlers}
    >
      {/* ═══════════ SLIM 1-LINE PC BROADCAST HEADER HUD (Mobile keeps clean 2-row stack) ═══════════ */}
      <div className="shrink-0 rounded-t-xl border-b border-white/[0.08] bg-[#0e1522]">
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2">
          {/* Left: Title + Help + Integrated PC Center HUD */}
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 rounded-full bg-emerald-400 ring-4 ring-emerald-400/15 shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-sm sm:text-[15px] font-extrabold tracking-tight text-white truncate whitespace-nowrap">
              {isWinter
                ? `겨울 이적시장 · ${tm.triggerRound}R`
                : `여름 이적시장 · 시즌 ${off?.targetSeasonNumber ?? 2}`}
            </h2>
            <InfoHelpButton
              align="left"
              title={
                isStoryMode
                  ? '스토리 모드 이적시장 규칙 · NFS · 적응기'
                  : isWinter
                    ? '겨울 이적시장 규칙'
                    : '여름 프리시즌 이적시장 규칙'
              }
              items={
                isWinter
                  ? [
                      '현금 영입과 현금 매각이 완전 분리되어 운영됩니다. (1:1 트레이드 없음)',
                      `시장 진행 중 스쿼드는 ${FLUID_MIN_SQUAD_SIZE}~${FLUID_MAX_SQUAD_SIZE}명까지 유동 가능하며, 마감 시 ${gate.minRequired}${gate.maxAllowed > gate.minRequired ? `~${gate.maxAllowed}` : ''}명 · GK 1명 이상이어야 합니다.`,
                      `겨울 영입(현금+임대)은 최대 ${tm.maxAttempts}건, 6개월 단기 임대는 최대 ${ffpPolicy.maxLoans}건까지 가능합니다.`,
                      '타 구단 직접 영입 시 겨울 시즌 중 프리미엄(+15~25%)이 붙으며, OVR 84+ 영입 시 라이벌 하이재킹이 발생할 수 있습니다.',
                      isStoryMode
                        ? '방출한 선수는 삭제되지 않고 즉시 자유계약(FA) 풀에 등록됩니다.'
                        : '떠나보낸 선수는 곧바로 다른 구단으로 가며, 다음 시즌이 끝날 때까지 FA·바겐세일·임대로 다시 데려올 수 없습니다.',
                    ]
                  : [
                      '여름 오프시즌에는 겨울 프리미엄 없이 정가로 5대 리그 95개 구단 선수를 현금 영입할 수 있습니다.',
                      `시장 진행 중 스쿼드는 ${OFFSEASON_MIN_SQUAD_SIZE}~${FLUID_MAX_SQUAD_SIZE}명까지 유동 가능하며, 시즌 개막 전 16명 · GK 1명 이상을 맞춰야 합니다.`,
                      '보스만 FA · 강등권 바이아웃 · 방출 FA 풀 · 전 구단 탐색과 선수 현금 매각/방출 및 스쿼드·전술 정비를 자유롭게 활용하세요.',
                    ]
              }
            />

            {/* PC (lg+) Center Broadcast Metrics Strip integrated into same 1-line header */}
            <div className="hidden lg:flex items-center divide-x divide-white/[0.08] border-l border-white/[0.12] pl-2.5 ml-1 text-[11.5px] tabular-nums min-w-0">
              <div className="flex items-center gap-1.5 pr-2.5 whitespace-nowrap">
                <span className="text-slate-500 font-semibold">예산</span>
                <span className="font-extrabold text-white">€{availableCashM}M</span>
                {effectiveBudgetPreview ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-extrabold ${
                      effectiveBudgetPreview.deltaM >= 0
                        ? 'text-emerald-300'
                        : availableCashM + effectiveBudgetPreview.deltaM >= 0
                          ? 'text-sky-300'
                          : 'text-rose-300'
                    }`}
                  >
                    <ArrowRight className="w-3 h-3 opacity-70" />€
                    {availableCashM + effectiveBudgetPreview.deltaM}M
                  </span>
                ) : carryoverM > 0 ? (
                  <span className="text-[10px] font-semibold text-slate-400">
                    (이월 +€{carryoverM}M)
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1 px-2.5 whitespace-nowrap">
                <span className="text-slate-500 font-semibold">스쿼드</span>
                <span
                  className={`font-extrabold ${
                    gate.canClose ? 'text-slate-100' : 'text-rose-300'
                  }`}
                >
                  {gate.totalCount}/{gate.maxAllowed}
                </span>
                <span
                  className={`text-[10.5px] font-bold ${
                    gate.gkCount >= 1 ? 'text-slate-400' : 'text-rose-300'
                  }`}
                >
                  (GK {gate.gkCount})
                </span>
              </div>

              <div className="flex items-center gap-1.5 pl-2.5 whitespace-nowrap">
                {isWinter ? (
                  <>
                    <span className="text-slate-500 font-semibold">영입</span>
                    <span className="font-extrabold text-slate-100">
                      {winterUsedAcquisitions}/{tm.maxAttempts}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-500 font-semibold">임대</span>
                    <span className="font-extrabold text-sky-300">
                      {loansSignedCount}/{ffpPolicy.maxLoans}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-slate-500 font-semibold">시세</span>
                    <span className="font-bold text-emerald-300">
                      여름 정가 · 프리미엄 0%
                    </span>
                  </>
                )}
              </div>
            </div>

            {season.budgetState && season.budgetState.ffpTier >= 1 && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/[0.12] px-1.5 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap shrink-0">
                <ShieldAlert className="w-3 h-3 shrink-0" />
                <span className="hidden xl:inline">
                  {formatFfpBadgeSummary(season.budgetState.ffpTier, {
                    isEmbargo: !ffpPolicy.cashBuyAllowed,
                  })}
                </span>
                <span className="xl:hidden">FFP {season.budgetState.ffpTier}단계</span>
                <InfoHelpButton title="FFP 적용 상세" items={ffpHelpItems} />
              </span>
            )}
          </div>

          {(!embedded || mode === 'season') && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!gate.canClose || Boolean(pendingHijack)}
                onClick={handleCloseMarket}
                className={`inline-flex min-h-7 items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                  gate.canClose && !pendingHijack
                    ? 'border-white/[0.16] bg-[#162030] text-slate-100 hover:border-emerald-400/45 hover:bg-[#1b293d] hover:text-white cursor-pointer'
                    : 'border-rose-500/35 bg-rose-950/25 text-rose-200/80 opacity-75 cursor-not-allowed'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    gate.canClose && !pendingHijack
                      ? 'bg-emerald-400'
                      : 'bg-rose-400'
                  }`}
                />
                {gate.canClose
                  ? '시장 마감'
                  : `마감 불가 (${gate.totalCount}/${gate.maxAllowed})`}
              </button>
              {embedded ? null : onMinimize ? (
                <button
                  type="button"
                  disabled={Boolean(pendingHijack)}
                  onClick={onMinimize}
                  aria-label="이적시장 접기 (이적 탭에서 계속)"
                  title="이적시장 접기 — 이적 탭에서 계속"
                  className="modal-close h-7 w-7 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!gate.canClose || Boolean(pendingHijack)}
                  onClick={handleCloseMarket}
                  aria-label="닫기"
                  className="modal-close h-7 w-7 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile/Tablet (< lg) 2nd-row Instrument HUD (360px safe) */}
        <div className="lg:hidden flex flex-wrap items-center divide-x divide-white/[0.08] border-t border-white/[0.06] bg-[#090e17] px-1.5 sm:px-3.5 py-1 text-[11px] sm:text-xs tabular-nums">
          <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 whitespace-nowrap">
            <span className="text-slate-500 font-semibold">예산</span>
            <span className="font-extrabold text-white">€{availableCashM}M</span>
            {effectiveBudgetPreview ? (
              <span
                className={`inline-flex items-center gap-1 font-extrabold ${
                  effectiveBudgetPreview.deltaM >= 0
                    ? 'text-emerald-300'
                    : availableCashM + effectiveBudgetPreview.deltaM >= 0
                      ? 'text-sky-300'
                      : 'text-rose-300'
                }`}
              >
                <ArrowRight className="w-3 h-3 opacity-70" />€
                {availableCashM + effectiveBudgetPreview.deltaM}M
              </span>
            ) : carryoverM > 0 ? (
              <span className="hidden sm:inline text-[10px] font-semibold text-slate-400">
                (이월 +€{carryoverM}M)
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 whitespace-nowrap">
            <span className="text-slate-500 font-semibold">스쿼드</span>
            <span
              className={`font-extrabold ${
                gate.canClose ? 'text-slate-100' : 'text-rose-300'
              }`}
            >
              {gate.totalCount}/{gate.maxAllowed}
            </span>
            <span
              className={`text-[10.5px] font-bold ${
                gate.gkCount >= 1 ? 'text-slate-400 max-sm:hidden' : 'text-rose-300'
              }`}
            >
              (GK {gate.gkCount})
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 whitespace-nowrap">
            {isWinter ? (
              <>
                <span className="text-slate-500 font-semibold">영입</span>
                <span className="font-extrabold text-slate-100">
                  {winterUsedAcquisitions}/{tm.maxAttempts}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-500 font-semibold">임대</span>
                <span className="font-extrabold text-sky-300">
                  {loansSignedCount}/{ffpPolicy.maxLoans}
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-500 font-semibold">시세</span>
                <span className="font-bold text-emerald-300">
                  여름 정가 · 프리미엄 0%
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════ SLIM GATE / ACTION FEEDBACK BANNER WITH 1-CLICK JUMP (shrink-0) ═══════════ */}
      {(!gate.canClose || lastMessage) && (
        <div
          className={`shrink-0 flex flex-wrap items-center justify-between gap-2 border-b px-3.5 sm:px-4 py-1.5 text-[11px] ${
            !gate.canClose
              ? 'border-rose-500/30 bg-rose-950/30 text-rose-100'
              : 'border-emerald-500/25 bg-emerald-950/20 text-emerald-100'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5 break-keep">
            {!gate.canClose ? (
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="font-semibold">
              {!gate.canClose ? gate.reason : lastMessage}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">
            {!gate.canClose &&
              gate.totalCount > gate.maxAllowed &&
              activeTab !== 'sell' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('sell');
                    setBudgetPreview(null);
                  }}
                  className="inline-flex min-h-6 items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/[0.16] px-2 py-0.5 text-[10.5px] font-extrabold text-amber-100 hover:bg-amber-500/[0.26] whitespace-nowrap cursor-pointer"
                >
                  매각/방출 탭으로 이동 →
                </button>
              )}

            {!gate.canClose &&
              (gate.totalCount < gate.minRequired || gate.gkCount < 1) && (
                <button
                  type="button"
                  onClick={() => {
                    const nextTab: CashMarketTab =
                      activeTab === 'explore' ? 'featured' : 'explore';
                    setActiveTab(nextTab);
                    if (gate.gkCount < 1 && nextTab === 'explore') {
                      setPosFilter('GK');
                      setExplorePage(1);
                    }
                    setBudgetPreview(null);
                  }}
                  className="inline-flex min-h-6 items-center gap-1 rounded-md border border-sky-400/50 bg-sky-500/[0.16] px-2 py-0.5 text-[10.5px] font-extrabold text-sky-100 hover:bg-sky-500/[0.26] whitespace-nowrap cursor-pointer"
                >
                  영입/임대 탐색 →
                </button>
              )}

            {needsEmergencyFa && (
              <button
                type="button"
                onClick={() => cashSignFreeAgent({ emergencyFree: true })}
                className="inline-flex min-h-6 items-center rounded-md border border-emerald-400/50 bg-emerald-500/[0.18] px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-100 hover:bg-emerald-500/[0.26] whitespace-nowrap cursor-pointer"
              >
                €0 긴급 자유계약(FA) 영입
              </button>
            )}
          </div>
        </div>
      )}

      {/* ═══════════ SLIM SEGMENTED CONTROL 4-TAB BAR (shrink-0) ═══════════ */}
      <div className="shrink-0 border-b border-white/[0.08] bg-[#0c131f] px-3 sm:px-4 py-1.5">
        <div
          role="tablist"
          aria-label="이적시장 탭"
          className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.08] bg-[#070b12] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'featured'}
            onClick={() => {
              setActiveTab('featured');
              setBudgetPreview(null);
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1 sm:px-2 py-1 text-[10.5px] sm:text-[11.5px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'featured'
                ? 'border-white/[0.12] bg-[#182334] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0 text-emerald-400/90 hidden sm:block" />
            <span className="sm:hidden">특집</span>
            <span className="hidden sm:inline">마켓 특집</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'explore'}
            onClick={() => {
              setActiveTab('explore');
              setBudgetPreview(null);
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1 sm:px-2 py-1 text-[10.5px] sm:text-[11.5px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'explore'
                ? 'border-white/[0.12] bg-[#182334] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Search className="w-3 h-3 shrink-0 text-sky-400/90 hidden sm:block" />
            <span className="sm:hidden">리그 탐색</span>
            <span className="hidden sm:inline">5대 리그 탐색</span>
            <span className="hidden md:inline text-[10px] font-bold text-slate-400 tabular-nums">
              {worldClubs.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sell'}
            onClick={() => {
              setActiveTab('sell');
              setBudgetPreview(null);
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1 sm:px-2 py-1 text-[10.5px] sm:text-[11.5px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sell'
                ? 'border-white/[0.12] bg-[#182334] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Tag className="w-3 h-3 shrink-0 text-amber-400/90 hidden sm:block" />
            <span className="sm:hidden">매각</span>
            <span className="hidden sm:inline">매각 · 오퍼</span>
            {sellTabAlertCount > 0 && (
              <span className="rounded border border-amber-400/45 bg-amber-500/20 px-1 py-px text-[9px] font-black text-amber-200 tabular-nums leading-none">
                {sellTabAlertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'squad'}
            onClick={() => {
              setActiveTab('squad');
              setBudgetPreview(null);
            }}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1 sm:px-2 py-1 text-[10.5px] sm:text-[11.5px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'squad'
                ? 'border-white/[0.12] bg-[#182334] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0 text-violet-400/90 hidden sm:block" />
            <span className="sm:hidden">스쿼드</span>
            <span className="hidden sm:inline">스쿼드 · 전술</span>
          </button>
        </div>
      </div>

      <div data-swipe-body className={embedded ? 'flex flex-col lg:flex-1 lg:min-h-0' : 'flex min-h-0 flex-1 flex-col'}>
      {/* ═══════════ TAB 1: FEATURED & RECOMMENDATIONS (Slim Sub-Bar + Rebalanced 60/40 Split) ═══════════ */}
      {activeTab === 'featured' && (
        <>
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0b121e] px-3.5 sm:px-4 py-1.5">
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#080d16] p-0.5">
              {featuredSubTabs.map((st) => {
                const active = featuredSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setFeaturedSubTab(st.id)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap transition-colors tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[#1a2638] text-white border border-white/[0.12]'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st.label}
                    {st.count !== undefined && (
                      <span className="ml-1 opacity-65">{st.count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {activeFeaturedCandidate && (
                <button
                  type="button"
                  onClick={() => setMobileFeaturedSheetOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/[0.12] px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-200 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  피치 프리뷰
                </button>
              )}
              <span className="text-[10.5px] font-semibold text-emerald-300/85 break-keep">
                {weakAnalysis.summary}
              </span>
            </div>
          </div>

          <div
            ref={featuredScrollRef}
            className={
              embedded
                ? 'h-auto max-h-none overflow-visible touch-pan-y lg:flex-1 lg:min-h-0 lg:overflow-hidden lg:flex lg:flex-row lg:divide-x lg:divide-white/[0.08]'
                : 'modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y lg:overflow-hidden lg:flex lg:flex-row lg:divide-x lg:divide-white/[0.08]'
            }
          >
          <div
            ref={featuredLeftScrollRef}
            className={`px-3.5 sm:px-4 pt-3 pb-6 space-y-4 lg:flex-1 lg:min-w-0 lg:min-h-0 lg:h-full lg:overflow-y-auto ${
              embedded ? '' : 'lg:overscroll-contain'
            }`}
          >

            {isWinter ? (
              <>
                {/* 1. Winter Bargain Sale */}
                {(featuredSubTab === 'all' || featuredSubTab === 'deal') && (
                  <section className="space-y-2.5 pt-0.5 scroll-mt-14">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="hud-title hud-title--gold text-sm font-extrabold text-white">
                        바겐세일 급매 (20~30% 할인)
                      </h3>
                      <span className="text-[11px] text-slate-400 break-keep">
                        영입 시 사기 -1~-2
                      </span>
                    </div>

                    {bargainList.length === 0 ? (
                      <div className="empty-state py-5 text-xs">
                        이번 겨울 바겐세일 매물이 모두 마감되었습니다.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {bargainList.map((b) => {
                          const signed = b.status === 'signed';
                          const canAfford = availableCashM >= b.askingPriceM;
                          const disabled =
                            signed ||
                            !canBuyMoreWinter ||
                            !canAfford ||
                            gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                          const comparison = compareWithUserStarter(
                            b.player,
                            state.starters,
                            state.bench,
                            null,
                            state.formation,
                          );
                          const afterCashM = availableCashM - b.askingPriceM;
                          const isPreviewSelected =
                            activeFeaturedPlayerId === b.player.id;

                          return (
                            <article
                              key={b.id}
                              onClick={() => handleSelectFeaturedPreview(b.player.id)}
                              onMouseEnter={() =>
                                !signed &&
                                setBudgetPreview({
                                  deltaM: -b.askingPriceM,
                                  label: b.player.name,
                                })
                              }
                              onMouseLeave={() => setBudgetPreview(null)}
                              className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                                isPreviewSelected
                                  ? 'border-emerald-400/60 bg-[#131f30]'
                                  : 'border-white/[0.08] hover:border-white/[0.16]'
                              }`}
                            >
                              <div className="h-[2px] w-full bg-amber-400/80" />

                              <div className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <JerseySvg
                                      primaryColor={b.sellingClub.primaryColor}
                                      secondaryColor={b.sellingClub.secondaryColor}
                                      pattern={b.sellingClub.pattern}
                                      label={b.sellingClub.shortName}
                                      size={30}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span
                                          className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[b.player.position]}`}
                                        >
                                          {b.player.mainPositions[0] ?? b.player.position}
                                        </span>
                                        <CountryFlagSvg
                                          code={b.player.nationalityCode}
                                          size="xs"
                                        />
                                        {formatKnownPlayerAge(b.player) && (
                                          <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                            {formatKnownPlayerAge(b.player)}
                                          </span>
                                        )}
                                        {renderManagerFitTag(b.player)}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setInspectedPlayer(b.player)}
                                        className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                      >
                                        {formatPlayerRecordName(b.player)}
                                      </button>
                                      <div className="flex min-w-0 gap-1 text-[10.5px] text-slate-400">
                                        <span className="min-w-0 truncate">{b.sellingClub.name}</span>
                                        <span className="shrink-0">· {LEAGUE_LABELS[b.sellingLeagueId]}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 tabular-nums">
                                    <div
                                      className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(b.player.ovr)}`}
                                    >
                                      {b.player.ovr}
                                    </div>
                                    <div className="mt-1 rounded border border-amber-400/35 bg-amber-500/[0.12] px-1.5 py-px text-[9.5px] font-extrabold text-amber-200 whitespace-nowrap">
                                      -{b.discountPct}%
                                    </div>
                                  </div>
                                </div>

                                <CompactFourStats player={b.player} dense />
                                <StarterCompareStrip comparison={comparison} />

                                <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                                  <span className="truncate">{b.bargainReason}</span>
                                  <span className="shrink-0 font-bold text-rose-300/90 whitespace-nowrap">
                                    사기 {b.initialMoralePenalty}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                                <div className="tabular-nums leading-tight">
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-[10.5px] text-slate-500 line-through">
                                      €{b.marketValueM}M
                                    </span>
                                    <span className="font-display text-base font-black text-amber-200">
                                      €{b.askingPriceM}M
                                    </span>
                                  </div>
                                  {!signed && (
                                    <div
                                      className={`text-[10px] font-semibold ${
                                        canAfford ? 'text-slate-400' : 'text-rose-300'
                                      }`}
                                    >
                                      잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={disabled}
                                  onFocus={() =>
                                    !signed &&
                                    setBudgetPreview({
                                      deltaM: -b.askingPriceM,
                                      label: b.player.name,
                                    })
                                  }
                                  onBlur={() => setBudgetPreview(null)}
                                  onClick={() => {
                                    setBudgetPreview(null);
                                    cashBuyPlayer({
                                      targetPlayer: b.player,
                                      sellingClub: b.sellingClub,
                                      sellingLeagueId: b.sellingLeagueId,
                                      feeM: b.askingPriceM,
                                      bargainId: b.id,
                                      isBargainDeal: true,
                                      initialMoralePenalty: b.initialMoralePenalty,
                                    });
                                  }}
                                  className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                    signed
                                      ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-300 cursor-default'
                                      : disabled
                                        ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                        : 'border-amber-400/45 bg-amber-500/[0.14] text-amber-100 hover:border-amber-300/70 hover:bg-amber-500/[0.22] cursor-pointer'
                                  }`}
                                >
                                  {signed
                                    ? '영입 완료'
                                    : !ffpPolicy.cashBuyAllowed
                                      ? 'FFP 제한'
                                      : !canAfford
                                        ? '예산 부족'
                                        : '현금 영입'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* 2. Winter 6-Month Short-Term Loan */}
                {(featuredSubTab === 'all' || featuredSubTab === 'loan') && (
                  <section className="space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="hud-title hud-title--sky text-sm font-extrabold text-white">
                        6개월 단기 임대 (최대 {ffpPolicy.maxLoans}명)
                      </h3>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="break-keep">
                          후반기·UCL 즉시 전력 · 시즌 후 자동 복귀
                        </span>
                        {featuredSubTab === 'all' && loanList.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setFeaturedSubTab('loan')}
                            className="font-bold text-sky-300 hover:text-sky-200 whitespace-nowrap cursor-pointer"
                          >
                            전체 {loanList.length}명 →
                          </button>
                        )}
                      </div>
                    </div>

                    {loanList.length === 0 ? (
                      <div className="empty-state py-5 text-xs">
                        임대 가능한 선수가 없습니다.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(featuredSubTab === 'all'
                          ? loanList.slice(0, 4)
                          : loanList
                        ).map((loan) => {
                          const signed = loan.status === 'signed';
                          const canAfford = availableCashM >= loan.loanFeeM;
                          const disabled =
                            signed ||
                            !canLoanMoreWinter ||
                            !canAfford ||
                            gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                          const comparison = compareWithUserStarter(
                            loan.player,
                            state.starters,
                            state.bench,
                            null,
                            state.formation,
                          );
                          const afterCashM = availableCashM - loan.loanFeeM;
                          const isPreviewSelected =
                            activeFeaturedPlayerId === loan.player.id;

                          return (
                            <article
                              key={loan.id}
                              onClick={() => handleSelectFeaturedPreview(loan.player.id)}
                              onMouseEnter={() =>
                                !signed &&
                                setBudgetPreview({
                                  deltaM: -loan.loanFeeM,
                                  label: loan.player.name,
                                })
                              }
                              onMouseLeave={() => setBudgetPreview(null)}
                              className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                                isPreviewSelected
                                  ? 'border-emerald-400/60 bg-[#131f30]'
                                  : 'border-white/[0.08] hover:border-white/[0.16]'
                              }`}
                            >
                              <div className="h-[2px] w-full bg-sky-400/80" />

                              <div className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <JerseySvg
                                      primaryColor={loan.originClub.primaryColor}
                                      secondaryColor={loan.originClub.secondaryColor}
                                      pattern={loan.originClub.pattern}
                                      label={loan.originClub.shortName}
                                      size={30}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span
                                          className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[loan.player.position]}`}
                                        >
                                          {loan.player.mainPositions[0] ?? loan.player.position}
                                        </span>
                                        <CountryFlagSvg
                                          code={loan.player.nationalityCode}
                                          size="xs"
                                        />
                                        {formatKnownPlayerAge(loan.player) && (
                                          <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                            {formatKnownPlayerAge(loan.player)}
                                          </span>
                                        )}
                                        {renderManagerFitTag(loan.player)}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setInspectedPlayer(loan.player)}
                                        className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                      >
                                        {formatPlayerRecordName(loan.player)}
                                      </button>
                                      <div className="flex min-w-0 gap-1 text-[10.5px] text-slate-400">
                                        <span className="min-w-0 truncate">{loan.originClub.name}</span>
                                        <span className="shrink-0">· {LEAGUE_LABELS[loan.originLeagueId]}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 tabular-nums">
                                    <div
                                      className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(loan.player.ovr)}`}
                                    >
                                      {loan.player.ovr}
                                    </div>
                                    <div className="mt-1 inline-flex items-center gap-0.5 rounded border border-sky-400/35 bg-sky-500/[0.12] px-1.5 py-px text-[9.5px] font-extrabold text-sky-200 whitespace-nowrap">
                                      <Clock className="w-2.5 h-2.5" />
                                      임대 {loan.loanPct}%
                                    </div>
                                  </div>
                                </div>

                                <CompactFourStats player={loan.player} dense />
                                <StarterCompareStrip comparison={comparison} />
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                                <div className="tabular-nums leading-tight">
                                  <div className="font-display text-base font-black text-sky-200">
                                    €{loan.loanFeeM}M
                                    <span className="ml-1 font-sans text-[10px] font-semibold text-slate-500">
                                      임대료
                                    </span>
                                  </div>
                                  {!signed && (
                                    <div
                                      className={`text-[10px] font-semibold ${
                                        canAfford ? 'text-slate-400' : 'text-rose-300'
                                      }`}
                                    >
                                      잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={disabled}
                                  onFocus={() =>
                                    !signed &&
                                    setBudgetPreview({
                                      deltaM: -loan.loanFeeM,
                                      label: loan.player.name,
                                    })
                                  }
                                  onBlur={() => setBudgetPreview(null)}
                                  onClick={() => {
                                    setBudgetPreview(null);
                                    cashLoanPlayer({
                                      loanId: loan.id,
                                      targetPlayer: loan.player,
                                      originClub: loan.originClub,
                                      originLeagueId: loan.originLeagueId,
                                      loanFeeM: loan.loanFeeM,
                                    });
                                  }}
                                  className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                    signed
                                      ? 'border-sky-500/30 bg-sky-500/[0.08] text-sky-300 cursor-default'
                                      : disabled
                                        ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                        : 'border-sky-400/45 bg-sky-500/[0.14] text-sky-100 hover:border-sky-300/70 hover:bg-sky-500/[0.22] cursor-pointer'
                                  }`}
                                >
                                  {signed
                                    ? '임대 완료'
                                    : loansSignedCount >= ffpPolicy.maxLoans
                                      ? '임대 한도'
                                      : !canAfford
                                        ? '예산 부족'
                                        : '단기 임대'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* 3. Winter Weak-Position Scout Recommendations */}
                {(featuredSubTab === 'all' || featuredSubTab === 'scout') && (
                  <section className="space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="hud-title text-sm font-extrabold text-white">
                        스카우트 약점 포지션 맞춤 추천
                      </h3>
                      {featuredSubTab === 'all' && winterScoutList.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setFeaturedSubTab('scout')}
                          className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 whitespace-nowrap cursor-pointer"
                        >
                          전체 {winterScoutList.length}명 →
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(featuredSubTab === 'all'
                        ? winterScoutList.slice(0, 4)
                        : winterScoutList
                      ).map((t) => {
                        const clubEntry = worldClubs.find(
                          (e) =>
                            e.club.name === t.clubName &&
                            e.roster.some((p) => p.id === t.player.id),
                        );
                        const alreadySigned = tm.signedPlayerIds.includes(t.player.id);
                        const canAfford = availableCashM >= t.marketValueM;
                        const isSoleGk = clubEntry
                          ? isSoleClubGoalkeeper(clubEntry.roster, t.player.id)
                          : false;
                        const disabled =
                          !clubEntry ||
                          alreadySigned ||
                          isSoleGk ||
                          !canBuyMoreWinter ||
                          !canAfford ||
                          gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        const comparison = compareWithUserStarter(
                          t.player,
                          state.starters,
                          state.bench,
                          null,
                          state.formation,
                        );
                        const afterCashM = availableCashM - t.marketValueM;
                        const isPreviewSelected =
                          activeFeaturedPlayerId === t.player.id;

                        return (
                          <article
                            key={t.player.id}
                            onClick={() => handleSelectFeaturedPreview(t.player.id)}
                            onMouseEnter={() =>
                              !alreadySigned &&
                              setBudgetPreview({
                                deltaM: -t.marketValueM,
                                label: t.player.name,
                              })
                            }
                            onMouseLeave={() => setBudgetPreview(null)}
                            className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                              isPreviewSelected
                                ? 'border-emerald-400/60 bg-[#131f30]'
                                : 'border-white/[0.08] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="h-[2px] w-full bg-emerald-400/75" />

                            <div className="p-3.5 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {clubEntry && (
                                    <JerseySvg
                                      primaryColor={clubEntry.club.primaryColor}
                                      secondaryColor={clubEntry.club.secondaryColor}
                                      pattern={clubEntry.club.pattern}
                                      label={clubEntry.club.shortName}
                                      size={30}
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span
                                        className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[t.player.position]}`}
                                      >
                                        {t.player.mainPositions[0] ?? t.player.position}
                                      </span>
                                      <CountryFlagSvg
                                        code={t.player.nationalityCode}
                                        size="xs"
                                      />
                                      {formatKnownPlayerAge(t.player) && (
                                        <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                          {formatKnownPlayerAge(t.player)}
                                        </span>
                                      )}
                                      {renderManagerFitTag(t.player)}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setInspectedPlayer(t.player)}
                                      className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                    >
                                      {formatPlayerRecordName(t.player)}
                                    </button>
                                    <div className="text-[10.5px] text-slate-400 truncate">
                                      {t.clubName}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <div
                                    className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(t.player.ovr)}`}
                                  >
                                    {t.player.ovr}
                                  </div>
                                  <div className="mt-0.5 text-[9.5px] font-bold text-emerald-300/80">
                                    추천
                                  </div>
                                </div>
                              </div>

                              <CompactFourStats player={t.player} dense />
                              <StarterCompareStrip comparison={comparison} />
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                              <div className="tabular-nums leading-tight">
                                <div className="font-display text-base font-black text-white">
                                  €{t.marketValueM}M
                                </div>
                                {!alreadySigned && (
                                  <div
                                    className={`text-[10px] font-semibold ${
                                      canAfford ? 'text-slate-400' : 'text-rose-300'
                                    }`}
                                  >
                                    잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={disabled}
                                onFocus={() =>
                                  !alreadySigned &&
                                  setBudgetPreview({
                                    deltaM: -t.marketValueM,
                                    label: t.player.name,
                                  })
                                }
                                onBlur={() => setBudgetPreview(null)}
                                onClick={() => {
                                  if (!clubEntry) return;
                                  setBudgetPreview(null);
                                  cashBuyPlayer({
                                    targetPlayer: t.player,
                                    sellingClub: clubEntry.club,
                                    sellingLeagueId: clubEntry.leagueId,
                                    feeM: t.marketValueM,
                                  });
                                }}
                                className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                  alreadySigned
                                    ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-300 cursor-default'
                                    : disabled
                                      ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                      : 'border-emerald-400/45 bg-emerald-500/[0.14] text-emerald-100 hover:border-emerald-300/70 hover:bg-emerald-500/[0.22] cursor-pointer'
                                }`}
                              >
                                {alreadySigned
                                  ? '영입 완료'
                                  : isSoleGk
                                    ? '유일 GK'
                                    : !ffpPolicy.cashBuyAllowed
                                      ? 'FFP 제한'
                                      : !canAfford
                                        ? '예산 부족'
                                        : '현금 영입'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            ) : (
              /* ─────────── SUMMER OFFSEASON FEATURED ─────────── */
              <>
                {/* 1. Bosman Free Agents */}
                {(featuredSubTab === 'all' || featuredSubTab === 'deal') &&
                  bosmanList.length > 0 && (
                    <section className="space-y-2.5 pt-0.5 scroll-mt-14">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="hud-title text-sm font-extrabold text-white">
                          여름 보스만 자유계약(FA) 특집
                        </h3>
                        <span className="text-[11px] text-slate-400 break-keep">
                          이적료 €0 · 소액 계약금만으로 즉시 영입
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {bosmanList.map((fa) => {
                          const avail = fa.status === 'available';
                          const canAfford = availableCashM >= fa.signingBonusM;
                          const disabled =
                            !avail ||
                            !canAfford ||
                            gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                          const comparison = compareWithUserStarter(
                            fa.player,
                            state.starters,
                            state.bench,
                            null,
                            state.formation,
                          );
                          const afterCashM = availableCashM - fa.signingBonusM;
                          const isPreviewSelected =
                            activeFeaturedPlayerId === fa.player.id;

                          return (
                            <article
                              key={fa.id}
                              onClick={() => handleSelectFeaturedPreview(fa.player.id)}
                              onMouseEnter={() =>
                                avail &&
                                setBudgetPreview({
                                  deltaM: -fa.signingBonusM,
                                  label: fa.player.name,
                                })
                              }
                              onMouseLeave={() => setBudgetPreview(null)}
                              className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                                isPreviewSelected
                                  ? 'border-emerald-400/60 bg-[#131f30]'
                                  : 'border-white/[0.08] hover:border-white/[0.16]'
                              }`}
                            >
                              <div className="h-[2px] w-full bg-emerald-400/80" />

                              <div className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span
                                        className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[fa.player.position]}`}
                                      >
                                        {fa.player.mainPositions[0] ?? fa.player.position}
                                      </span>
                                      <CountryFlagSvg
                                        code={fa.player.nationalityCode}
                                        size="xs"
                                      />
                                      {formatKnownPlayerAge(fa.player) && (
                                        <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                          {formatKnownPlayerAge(fa.player)}
                                        </span>
                                      )}
                                      {renderManagerFitTag(fa.player)}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setInspectedPlayer(fa.player)}
                                      className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                    >
                                      {formatPlayerRecordName(fa.player)}
                                    </button>
                                    <div className="text-[10.5px] text-slate-400 truncate">
                                      {fa.archetypeLabel}
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 tabular-nums">
                                    <div
                                      className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(fa.player.ovr)}`}
                                    >
                                      {fa.player.ovr}
                                    </div>
                                    <div className="mt-0.5 text-[9.5px] font-bold text-emerald-300">
                                      이적료 €0
                                    </div>
                                  </div>
                                </div>

                                <CompactFourStats player={fa.player} dense />
                                <StarterCompareStrip comparison={comparison} />

                                <p className="text-[11px] text-slate-400 break-keep leading-snug">
                                  {fa.scoutPitch}
                                </p>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                                <div className="tabular-nums leading-tight">
                                  <div className="font-display text-base font-black text-emerald-300">
                                    €{fa.signingBonusM}M
                                    <span className="ml-1 font-sans text-[10px] font-semibold text-slate-500">
                                      계약금
                                    </span>
                                  </div>
                                  {avail && (
                                    <div
                                      className={`text-[10px] font-semibold ${
                                        canAfford ? 'text-slate-400' : 'text-rose-300'
                                      }`}
                                    >
                                      잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => {
                                    setBudgetPreview(null);
                                    offseasonSignBosman(fa.id);
                                  }}
                                  className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                    !avail
                                      ? 'border-white/[0.08] bg-white/[0.03] text-slate-400 cursor-default'
                                      : disabled
                                        ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                        : 'border-emerald-400/45 bg-emerald-500/[0.14] text-emerald-100 hover:border-emerald-300/70 hover:bg-emerald-500/[0.22] cursor-pointer'
                                  }`}
                                >
                                  {fa.status === 'signed'
                                    ? '영입 완료'
                                    : fa.status === 'lost'
                                      ? '타 구단행'
                                      : 'FA 영입'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}

                {/* 2. Relegation Buyout Targets */}
                {(featuredSubTab === 'all' || featuredSubTab === 'loan') &&
                  buyoutList.length > 0 && (
                    <section className="space-y-2.5 pt-0.5 scroll-mt-14">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="hud-title hud-title--gold text-sm font-extrabold text-white">
                          강등권 바이아웃 특가
                        </h3>
                        <span className="text-[11px] text-slate-400 break-keep">
                          하위권 구단 핵심 선수를 할인 바이아웃으로 영입
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {buyoutList.map((b) => {
                          const avail = b.status === 'available';
                          const canAfford = availableCashM >= b.buyoutFeeM;
                          const disabled =
                            !avail ||
                            !canAfford ||
                            gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                          const comparison = compareWithUserStarter(
                            b.player,
                            state.starters,
                            state.bench,
                            null,
                            state.formation,
                          );
                          const afterCashM = availableCashM - b.buyoutFeeM;
                          const isPreviewSelected =
                            activeFeaturedPlayerId === b.player.id;

                          return (
                            <article
                              key={b.id}
                              onClick={() => handleSelectFeaturedPreview(b.player.id)}
                              onMouseEnter={() =>
                                avail &&
                                setBudgetPreview({
                                  deltaM: -b.buyoutFeeM,
                                  label: b.player.name,
                                })
                              }
                              onMouseLeave={() => setBudgetPreview(null)}
                              className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                                isPreviewSelected
                                  ? 'border-emerald-400/60 bg-[#131f30]'
                                  : 'border-white/[0.08] hover:border-white/[0.16]'
                              }`}
                            >
                              <div className="h-[2px] w-full bg-amber-400/80" />

                              <div className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <JerseySvg
                                      primaryColor={b.club.primaryColor}
                                      secondaryColor={b.club.secondaryColor}
                                      pattern={b.club.pattern}
                                      label={b.club.shortName}
                                      size={30}
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span
                                          className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[b.player.position]}`}
                                        >
                                          {b.player.mainPositions[0] ?? b.player.position}
                                        </span>
                                        <CountryFlagSvg
                                          code={b.player.nationalityCode}
                                          size="xs"
                                        />
                                        {formatKnownPlayerAge(b.player) && (
                                          <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                            {formatKnownPlayerAge(b.player)}
                                          </span>
                                        )}
                                        {renderManagerFitTag(b.player)}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setInspectedPlayer(b.player)}
                                        className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                      >
                                        {formatPlayerRecordName(b.player)}
                                      </button>
                                      <div className="text-[10.5px] text-slate-400 truncate">
                                        {b.club.name} ({b.leagueKoreanName} {b.finalRank}위)
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 tabular-nums">
                                    <div
                                      className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(b.player.ovr)}`}
                                    >
                                      {b.player.ovr}
                                    </div>
                                    <div className="mt-0.5 text-[9.5px] font-bold text-amber-300">
                                      바이아웃
                                    </div>
                                  </div>
                                </div>

                                <CompactFourStats player={b.player} dense />
                                <StarterCompareStrip comparison={comparison} />
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                                <div className="tabular-nums leading-tight">
                                  <div className="flex items-baseline gap-1.5">
                                    <span className="text-[10.5px] text-slate-500 line-through">
                                      €{b.marketValueM}M
                                    </span>
                                    <span className="font-display text-base font-black text-amber-200">
                                      €{b.buyoutFeeM}M
                                    </span>
                                  </div>
                                  {avail && (
                                    <div
                                      className={`text-[10px] font-semibold ${
                                        canAfford ? 'text-slate-400' : 'text-rose-300'
                                      }`}
                                    >
                                      잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => {
                                    setBudgetPreview(null);
                                    offseasonTriggerBuyout(b.id);
                                  }}
                                  className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                    !avail
                                      ? 'border-white/[0.08] bg-white/[0.03] text-slate-400 cursor-default'
                                      : disabled
                                        ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                        : 'border-amber-400/45 bg-amber-500/[0.14] text-amber-100 hover:border-amber-300/70 hover:bg-amber-500/[0.22] cursor-pointer'
                                  }`}
                                >
                                  {b.status === 'signed'
                                    ? '영입 완료'
                                    : b.status === 'lost'
                                      ? '타 구단행'
                                      : '바이아웃 발동'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}

                {/* 3. Summer Scout Recommendations (Regular Price) */}
                {(featuredSubTab === 'all' || featuredSubTab === 'scout') && (
                  <section className="space-y-2.5 pt-0.5 scroll-mt-14">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="hud-title hud-title--sky text-sm font-extrabold text-white">
                        스카우트 약점 포지션 추천 (여름 정가)
                      </h3>
                      {featuredSubTab === 'all' && summerScoutTargets.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setFeaturedSubTab('scout')}
                          className="text-[11px] font-bold text-sky-300 hover:text-sky-200 whitespace-nowrap cursor-pointer"
                        >
                          전체 {summerScoutTargets.length}명 →
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(featuredSubTab === 'all'
                        ? summerScoutTargets.slice(0, 4)
                        : summerScoutTargets
                      ).map((row) => {
                        const canAfford = availableCashM >= row.askingPriceM;
                        const disabled =
                          !canAfford || gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        const comparison = compareWithUserStarter(
                          row.player,
                          state.starters,
                          state.bench,
                          null,
                          state.formation,
                        );
                        const afterCashM = availableCashM - row.askingPriceM;
                        const isPreviewSelected =
                          activeFeaturedPlayerId === row.player.id;

                        return (
                          <article
                            key={row.player.id}
                            onClick={() => handleSelectFeaturedPreview(row.player.id)}
                            onMouseEnter={() =>
                              setBudgetPreview({
                                deltaM: -row.askingPriceM,
                                label: row.player.name,
                              })
                            }
                            onMouseLeave={() => setBudgetPreview(null)}
                            className={`relative overflow-hidden rounded-xl border bg-[#101723] transition-colors flex flex-col justify-between cursor-pointer ${
                              isPreviewSelected
                                ? 'border-emerald-400/60 bg-[#131f30]'
                                : 'border-white/[0.08] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="h-[2px] w-full bg-emerald-400/75" />

                            <div className="p-3.5 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <JerseySvg
                                    primaryColor={row.club.primaryColor}
                                    secondaryColor={row.club.secondaryColor}
                                    pattern={row.club.pattern}
                                    label={row.club.shortName}
                                    size={30}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span
                                        className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[row.player.position]}`}
                                      >
                                        {row.player.mainPositions[0] ?? row.player.position}
                                      </span>
                                      <CountryFlagSvg
                                        code={row.player.nationalityCode}
                                        size="xs"
                                      />
                                      {formatKnownPlayerAge(row.player) && (
                                        <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                                          {formatKnownPlayerAge(row.player)}
                                        </span>
                                      )}
                                      {renderManagerFitTag(row.player)}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setInspectedPlayer(row.player)}
                                      className="mt-0.5 block max-w-full text-left text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer"
                                    >
                                      {formatPlayerRecordName(row.player)}
                                    </button>
                                    <div className="text-[10.5px] text-slate-400 truncate">
                                      {row.club.name} · 정가
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <div
                                    className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(row.player.ovr)}`}
                                  >
                                    {row.player.ovr}
                                  </div>
                                </div>
                              </div>

                              <CompactFourStats player={row.player} dense />
                              <StarterCompareStrip comparison={comparison} />
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0c121d] px-3.5 py-2.5">
                              <div className="tabular-nums leading-tight">
                                <div className="font-display text-base font-black text-white">
                                  €{row.askingPriceM}M
                                </div>
                                <div
                                  className={`text-[10px] font-semibold ${
                                    canAfford ? 'text-slate-400' : 'text-rose-300'
                                  }`}
                                >
                                  잔액 {formatEuroM(availableCashM)} → {formatEuroM(afterCashM)}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => {
                                  setBudgetPreview(null);
                                  cashBuyPlayer({
                                    targetPlayer: row.player,
                                    sellingClub: row.club,
                                    sellingLeagueId: row.leagueId,
                                    feeM: row.askingPriceM,
                                    skipHijackCheck: true,
                                  });
                                }}
                                className={`min-h-8 rounded-md border px-3 py-1 text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                                  disabled
                                    ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                    : 'border-emerald-400/45 bg-emerald-500/[0.14] text-emerald-100 hover:border-emerald-300/70 hover:bg-emerald-500/[0.22] cursor-pointer'
                                }`}
                              >
                                {!canAfford ? '예산 부족' : '현금 영입'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* 4. Free Agent Pool (Unified Always-On FA Market Rules) */}
            {faListings.length > 0 &&
              (featuredSubTab === 'all' || featuredSubTab === 'fa') && (
                <section className="space-y-2.5 pt-0.5 scroll-mt-14">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="hud-title hud-title--mono text-sm font-extrabold text-white">
                      자유계약(FA) 풀 ({faListings.length}명)
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>상시 FA 풀 동일 규격 · 무료 영입(OVR ≤76)만 €0</span>
                      {featuredSubTab === 'all' && faListings.length > 6 && (
                        <button
                          type="button"
                          onClick={() => setFeaturedSubTab('fa')}
                          className="font-bold text-emerald-300 hover:text-emerald-200 whitespace-nowrap cursor-pointer"
                        >
                          전체 {faListings.length}명 →
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(featuredSubTab === 'all'
                      ? faListings.slice(0, 6)
                      : faListings.slice(0, 24)
                    ).map((item) => {
                      const fa = item.player;
                      const canAfford = availableCashM >= item.signingBonusM;
                      const squadFull = gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                      const disabled = squadFull || !canAfford;
                      const comparison = compareWithUserStarter(
                        fa,
                        state.starters,
                        state.bench,
                        null,
                        state.formation,
                      );
                      const isPreviewSelected = activeFeaturedPlayerId === fa.id;
                      return (
                        <div
                          key={fa.id}
                          onClick={() => handleSelectFeaturedPreview(fa.id)}
                          className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isPreviewSelected
                              ? 'border-emerald-400/60 bg-[#131f30]'
                              : item.isDramaShock
                                ? 'border-rose-400/40 bg-[#18121f] hover:border-rose-300/60'
                                : 'border-white/[0.08] bg-[#101723] hover:border-white/[0.15]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedPlayer(fa);
                            }}
                            className="min-w-0 text-left cursor-pointer group"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.isDramaShock && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/55 bg-rose-500/[0.18] px-1.5 py-px text-[9px] font-black text-amber-200 whitespace-nowrap shrink-0">
                                  <Flame className="w-2.5 h-2.5 text-rose-300 shrink-0" />
                                  라커룸 불화 · 계약 해지
                                </span>
                              )}
                              {!item.isDramaShock && item.isRecentlyReleased && (
                                <span className="rounded border border-amber-400/45 bg-amber-500/[0.15] px-1.5 py-px text-[9px] font-black text-amber-200 whitespace-nowrap shrink-0">
                                  최근 방출
                                </span>
                              )}
                              {item.isEmergencyFree && (
                                <span
                                  title={FA_FREE_SIGNING_TITLE}
                                  className="rounded border border-emerald-400/45 bg-emerald-500/[0.15] px-1.5 py-px text-[9px] font-black text-emerald-200 whitespace-nowrap shrink-0"
                                >
                                  무료 영입
                                </span>
                              )}
                              {item.isRareVeteran && (
                                <span className="rounded border border-sky-400/40 bg-sky-500/[0.14] px-1.5 py-px text-[9px] font-black text-sky-200 whitespace-nowrap shrink-0">
                                  베테랑 FA
                                </span>
                              )}
                              <span
                                className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[fa.position]}`}
                              >
                                {fa.mainPositions[0] ?? fa.position}
                              </span>
                              <CountryFlagSvg
                                code={fa.nationalityCode}
                                nationality={fa.nationality}
                                size="xs"
                              />
                              <span className="text-xs font-extrabold text-white truncate group-hover:underline">
                                {formatPlayerRecordName(fa)}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-400 tabular-nums">
                              <strong className="text-slate-200">OVR {fa.ovr}</strong>
                              {formatKnownPlayerAge(fa) && (
                                <>
                                  <span>·</span>
                                  <span>{formatKnownPlayerAge(fa)}</span>
                                </>
                              )}
                              <span>·</span>
                              <span
                                className={
                                  comparison.verdict === 'upgrade'
                                    ? 'text-emerald-300 font-bold'
                                    : 'text-slate-400'
                                }
                              >
                                {formatComparisonChip(comparison)}
                              </span>
                              {item.isDramaShock && (
                                <span className="text-[9.5px] font-bold text-rose-300">
                                  · 사기 -2
                                </span>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              cashSignFreeAgent({
                                playerId: fa.id,
                                feeM: item.signingBonusM,
                                emergencyFree: item.isEmergencyFree,
                              });
                            }}
                            className={`min-h-7 rounded-md border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                              disabled
                                ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                : item.isEmergencyFree
                                  ? 'border-emerald-400/40 bg-emerald-500/[0.12] text-emerald-200 hover:bg-emerald-500/[0.2] cursor-pointer'
                                  : item.isDramaShock
                                    ? 'border-rose-400/50 bg-rose-500/[0.16] text-amber-100 hover:bg-rose-500/[0.24] cursor-pointer'
                                    : 'border-sky-400/40 bg-sky-500/[0.14] text-sky-100 hover:bg-sky-500/[0.22] cursor-pointer'
                            }`}
                          >
                            {squadFull
                              ? '정원 마감'
                              : !canAfford
                                ? `€${item.signingBonusM}M 부족`
                                : item.isEmergencyFree
                                  ? '€0 영입'
                                  : `€${item.signingBonusM}M 영입`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
          </div>

          {/* PC Right Fixed-Width (400~430px) Independent Scroll PitchBoard & Synergy Preview Pane */}
          <div
            className={`hidden lg:block lg:w-[400px] xl:w-[430px] lg:shrink-0 lg:min-h-0 lg:h-full lg:overflow-y-auto p-2.5 pb-6 bg-[#0b111c] ${
              embedded ? '' : 'lg:overscroll-contain'
            }`}
          >
            {renderFeaturedPreviewDossier(false)}
          </div>
          </div>

          {/* Mobile Featured PitchBoard Bottom Sheet */}
          {mobileFeaturedSheetOpen && activeFeaturedCandidate && (
            <div
              className="modal-backdrop lg:hidden fixed inset-0 z-[92] flex items-end justify-center p-2"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setMobileFeaturedSheetOpen(false);
                }
              }}
            >
              <div className="modal-scroll w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain touch-pan-y">
                {renderFeaturedPreviewDossier(true)}
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══════════ TAB 2: 5-LEAGUE EXPLORER — FIXED APP-SHELL MASTER-DETAIL DESK ═══════════ */}
      {activeTab === 'explore' && (() => {
        const activeExploreFilterCount =
          (leagueFilter !== 'ALL' ? 1 : 0) +
          (clubFilterId !== 'ALL' ? 1 : 0) +
          (posFilter !== 'ALL' ? 1 : 0) +
          (ovrFilter !== 'ALL' ? 1 : 0) +
          (budgetFilter !== 'ALL' ? 1 : 0) +
          (onlyManagerFit ? 1 : 0) +
          (onlyChemBoost ? 1 : 0) +
          (excludeNfs ? 1 : 0);

        const resetExploreFilters = () => {
          setLeagueFilter('ALL');
          setClubFilterId('ALL');
          setPosFilter('ALL');
          setOvrFilter('ALL');
          setBudgetFilter('ALL');
          setOnlyManagerFit(false);
          setOnlyChemBoost(false);
          setExcludeNfs(false);
          setSearchQuery('');
          setExplorePage(1);
        };

        return (
        <>
          {/* Mobile (< lg): Razor-slim 1-row Search + Filter Toggle + Pagination bar so player list gets 2.5x more viewport */}
          <div className="shrink-0 border-b border-white/[0.08] bg-[#0d1421] px-3 sm:px-4 py-1.5">
            <div className="lg:hidden space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setExplorePage(1);
                    }}
                    placeholder="선수·구단 검색..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#090e17] pl-8 pr-2 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setMobileExploreFiltersOpen((v) => !v)}
                  aria-expanded={mobileExploreFiltersOpen}
                  className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    mobileExploreFiltersOpen || activeExploreFilterCount > 0
                      ? 'border-emerald-400/50 bg-emerald-500/[0.14] text-emerald-100'
                      : 'border-white/[0.1] bg-[#090e17] text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>필터</span>
                  {activeExploreFilterCount > 0 && (
                    <span className="rounded bg-emerald-400/25 px-1 py-px text-[9.5px] font-black text-emerald-100 tabular-nums leading-none">
                      {activeExploreFilterCount}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-1 shrink-0 text-[10.5px] text-slate-400 tabular-nums">
                  <span className="hidden sm:inline">
                    <strong className="text-slate-200">{explorerRows.length}</strong>명
                  </span>
                  {totalPages > 1 ? (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setExplorePage((p) => Math.max(1, p - 1))}
                        aria-label="이전 페이지"
                        className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-0.5 font-bold text-slate-200 whitespace-nowrap">
                        {safePage}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setExplorePage((p) => Math.min(totalPages, p + 1))
                        }
                        aria-label="다음 페이지"
                        className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="sm:hidden font-bold text-slate-200">
                      {explorerRows.length}명
                    </span>
                  )}
                </div>
              </div>

              {mobileExploreFiltersOpen && (
                <div className="space-y-2 border-t border-white/[0.06] pt-2 max-h-[46dvh] overflow-y-auto overscroll-contain">
                  {/* League Pills */}
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#080d16] p-0.5">
                    {LEAGUE_FILTER_LIST.map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => {
                          setLeagueFilter(lg.id);
                          setClubFilterId('ALL');
                          setExplorePage(1);
                        }}
                        className={`rounded-md px-2 py-1 text-[10.5px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          leagueFilter === lg.id
                            ? 'bg-[#1a2638] text-white border border-white/[0.12]'
                            : 'border border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lg.label}
                      </button>
                    ))}
                  </div>

                  {/* Quick Toggles + Position Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetFilter((prev) =>
                          prev === 'AFFORDABLE' ? 'ALL' : 'AFFORDABLE',
                        );
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        budgetFilter === 'AFFORDABLE'
                          ? 'border-sky-400/50 bg-sky-500/[0.16] text-sky-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400'
                      }`}
                      title="역제안(최대 +20%)까지 감당할 수 있는 선수만"
                    >
                      내 예산 내
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyManagerFit((v) => !v);
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        onlyManagerFit
                          ? 'border-amber-400/50 bg-amber-500/[0.16] text-amber-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400'
                      }`}
                    >
                      ★ 감독 궁합
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyChemBoost((v) => !v);
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        onlyChemBoost
                          ? 'border-emerald-400/50 bg-emerald-500/[0.16] text-emerald-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400'
                      }`}
                    >
                      케미 상승
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExcludeNfs((v) => !v);
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        excludeNfs
                          ? 'border-rose-400/50 bg-rose-500/[0.16] text-rose-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400'
                      }`}
                    >
                      NFS 제외
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-0.5 rounded-lg border border-white/[0.08] bg-[#090e17] p-0.5">
                    {POS_FILTERS.map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        onClick={() => {
                          setPosFilter(pf.id);
                          setExplorePage(1);
                        }}
                        className={`rounded-md py-1 text-[10.5px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          posFilter === pf.id
                            ? 'bg-[#1a2638] text-emerald-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>

                  {/* Compact 2-col Selects */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      aria-label="구단 선택"
                      value={clubFilterId}
                      onChange={(e) => {
                        setClubFilterId(e.target.value);
                        setExplorePage(1);
                      }}
                      className="col-span-2 rounded-lg border border-white/[0.08] bg-[#090e17] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      <option value="ALL">
                        전체 구단 ({filteredClubsForDropdown.length})
                      </option>
                      {filteredClubsForDropdown.map((c) => (
                        <option key={c.club.id} value={c.club.id}>
                          {c.club.name} ({c.leagueLabel} {c.clubRank}위)
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="최소 OVR 필터"
                      value={ovrFilter}
                      onChange={(e) => {
                        setOvrFilter(e.target.value as OvrFilter);
                        setExplorePage(1);
                      }}
                      className="rounded-lg border border-white/[0.08] bg-[#090e17] px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      <option value="ALL">OVR 전체</option>
                      <option value="75">OVR 75+</option>
                      <option value="80">OVR 80+</option>
                      <option value="84">OVR 84+</option>
                      <option value="87">OVR 87+</option>
                    </select>

                    <select
                      aria-label="예산 필터"
                      value={budgetFilter}
                      onChange={(e) => {
                        setBudgetFilter(e.target.value as BudgetFilter);
                        setExplorePage(1);
                      }}
                      className="rounded-lg border border-white/[0.08] bg-[#090e17] px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      <option value="ALL">가격 전체</option>
                      <option value="AFFORDABLE">예산 이내 · 역제안 포함 (€{availableCashM}M)</option>
                      <option value="30">€30M 이하</option>
                      <option value="60">€60M 이하</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] tabular-nums">
                    <span className="text-slate-400">
                      검색 결과 <strong className="text-white">{explorerRows.length}</strong>명
                    </span>
                    <div className="flex items-center gap-1.5">
                      {activeExploreFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetExploreFilters}
                          className="rounded-md border border-white/[0.1] bg-[#090e17] px-2.5 py-1 text-[10.5px] font-bold text-slate-300 cursor-pointer"
                        >
                          필터 초기화
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setMobileExploreFiltersOpen(false)}
                        className="rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-100 cursor-pointer"
                      >
                        목록 보기
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* PC (lg:+): Slim Fixed Compact Filter & Smart Quick-Filter Bar */}
            <div className="hidden lg:block space-y-1.5">
              {/* Row 1: League Segmented Bar + 4 Smart Quick Toggles + Results & Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#080d16] p-0.5">
                    {LEAGUE_FILTER_LIST.map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => {
                          setLeagueFilter(lg.id);
                          setClubFilterId('ALL');
                          setExplorePage(1);
                        }}
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          leagueFilter === lg.id
                            ? 'bg-[#1a2638] text-white border border-white/[0.12]'
                            : 'border border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lg.label}
                      </button>
                    ))}
                  </div>

                  {/* 4 One-Click Smart Quick Filters */}
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBudgetFilter((prev) =>
                          prev === 'AFFORDABLE' ? 'ALL' : 'AFFORDABLE',
                        );
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        budgetFilter === 'AFFORDABLE'
                          ? 'border-sky-400/50 bg-sky-500/[0.16] text-sky-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                      }`}
                      title="역제안(최대 +20%)까지 감당할 수 있는 선수만"
                    >
                      내 예산 내
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyManagerFit((v) => !v);
                        setExplorePage(1);
                      }}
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
                      onClick={() => {
                        setOnlyChemBoost((v) => !v);
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        onlyChemBoost
                          ? 'border-emerald-400/50 bg-emerald-500/[0.16] text-emerald-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                      }`}
                    >
                      케미 상승
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExcludeNfs((v) => !v);
                        setExplorePage(1);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        excludeNfs
                          ? 'border-rose-400/50 bg-rose-500/[0.16] text-rose-100'
                          : 'border-white/[0.08] bg-[#090e17] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
                      }`}
                    >
                      NFS 제외
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[10.5px] text-slate-400 tabular-nums">
                  <span className="hidden xl:inline text-[10px] text-slate-500">
                    ↑/↓ 키 탐색
                  </span>
                  <span>
                    <strong className="text-slate-200">{explorerRows.length}</strong>명
                  </span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setExplorePage((p) => Math.max(1, p - 1))}
                        aria-label="이전 페이지"
                        className="btn-ghost h-6 w-6 p-0 disabled:opacity-35"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1 font-bold text-slate-200">
                        {safePage}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setExplorePage((p) => Math.min(totalPages, p + 1))
                        }
                        aria-label="다음 페이지"
                        className="btn-ghost h-6 w-6 p-0 disabled:opacity-35"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Row 2: Club + Position + OVR + Budget + Search */}
              <div className="grid grid-cols-[1.15fr_1.1fr_0.75fr_0.85fr_1.25fr] gap-1.5">
                <select
                  aria-label="구단 선택"
                  value={clubFilterId}
                  onChange={(e) => {
                    setClubFilterId(e.target.value);
                    setExplorePage(1);
                  }}
                  className="rounded-lg border border-white/[0.08] bg-[#090e17] px-2 py-1 text-[11.5px] text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <option value="ALL">
                    전체 구단 ({filteredClubsForDropdown.length})
                  </option>
                  {filteredClubsForDropdown.map((c) => (
                    <option key={c.club.id} value={c.club.id}>
                      {c.club.name} ({c.leagueLabel} {c.clubRank}위)
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-5 gap-0.5 rounded-lg border border-white/[0.08] bg-[#090e17] p-0.5">
                  {POS_FILTERS.map((pf) => (
                    <button
                      key={pf.id}
                      type="button"
                      onClick={() => {
                        setPosFilter(pf.id);
                        setExplorePage(1);
                      }}
                      className={`rounded-md py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        posFilter === pf.id
                          ? 'bg-[#1a2638] text-emerald-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {pf.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="최소 OVR 필터"
                  value={ovrFilter}
                  onChange={(e) => {
                    setOvrFilter(e.target.value as OvrFilter);
                    setExplorePage(1);
                  }}
                  className="rounded-lg border border-white/[0.08] bg-[#090e17] px-2 py-1 text-[11.5px] text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <option value="ALL">OVR 전체</option>
                  <option value="75">OVR 75+</option>
                  <option value="80">OVR 80+</option>
                  <option value="84">OVR 84+</option>
                  <option value="87">OVR 87+</option>
                </select>

                <select
                  aria-label="예산 필터"
                  value={budgetFilter}
                  onChange={(e) => {
                    setBudgetFilter(e.target.value as BudgetFilter);
                    setExplorePage(1);
                  }}
                  className="rounded-lg border border-white/[0.08] bg-[#090e17] px-2 py-1 text-[11.5px] text-slate-100 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <option value="ALL">가격 전체</option>
                  <option value="AFFORDABLE">예산 이내 · 역제안 포함 (€{availableCashM}M)</option>
                  <option value="30">€30M 이하</option>
                  <option value="60">€60M 이하</option>
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setExplorePage(1);
                    }}
                    placeholder="선수·구단 검색..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#090e17] pl-8 pr-2 py-1 text-[11.5px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Rebalanced Master-Detail Split (Desktop flex-1 list + fixed 400~430px Fit-to-View pitch; Mobile single scroll + sheet) */}
          {pagedExplorerRows.length === 0 ? (
            <div
              className={
                embedded
                  ? 'py-10 px-4 flex items-center justify-center lg:flex-1 lg:min-h-0'
                  : 'flex-1 min-h-0 flex items-center justify-center px-4'
              }
            >
              <div className="empty-state py-10 text-xs max-w-md w-full">
                조건에 맞는 선수가 없습니다. 필터를 조정해보세요.
              </div>
            </div>
          ) : (
            <div
              className={
                embedded
                  ? 'h-auto max-h-none overflow-visible touch-pan-y lg:flex-1 lg:min-h-0 lg:overflow-hidden lg:flex lg:flex-row lg:divide-x lg:divide-white/[0.08]'
                  : 'modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y lg:overflow-hidden lg:flex lg:flex-row lg:divide-x lg:divide-white/[0.08]'
              }
            >
              {/* Left (flex-1 ~60%): 2-Column Scannable Player Grid on PC, 1-Column on Mobile */}
              <div
                ref={exploreLeftScrollRef}
                className={`px-3.5 sm:px-4 pt-3 pb-6 lg:flex-1 lg:min-w-0 lg:min-h-0 lg:h-full lg:overflow-y-auto ${
                  embedded ? '' : 'lg:overscroll-contain'
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
                {pagedExplorerRows.map((row) => {
                  const rowKey = `${row.club.id}-${row.player.id}`;
                  const isSelected =
                    activeExploreRow !== null &&
                    `${activeExploreRow.club.id}-${activeExploreRow.player.id}` ===
                      rowKey;
                  const canAfford = availableCashM >= row.askingPriceM;
                  const comparison = compareWithUserStarter(
                    row.player,
                    state.starters,
                    state.bench,
                    null,
                    state.formation,
                  );

                  return (
                    <button
                      key={rowKey}
                      ref={(el) => {
                        exploreRowRefs.current[rowKey] = el;
                      }}
                      type="button"
                      onClick={() => {
                        setSelectedExploreKey(rowKey);
                        if (!isDesktopViewport) {
                          setMobileExploreSheetOpen(true);
                        }
                      }}
                      onMouseEnter={() =>
                        setBudgetPreview({
                          deltaM: -row.askingPriceM,
                          label: row.player.name,
                        })
                      }
                      onMouseLeave={() => setBudgetPreview(null)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-emerald-400/55 bg-[#152133]'
                          : 'border-white/[0.07] bg-[#101723] hover:border-white/[0.15] hover:bg-[#131c2b]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <JerseySvg
                          primaryColor={row.club.primaryColor}
                          secondaryColor={row.club.secondaryColor}
                          pattern={row.club.pattern}
                          size={22}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className={`rounded border px-1 py-px text-[9px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[row.player.position]}`}
                            >
                              {row.player.mainPositions[0] ?? row.player.position}
                            </span>
                            <CountryFlagSvg
                              code={row.player.nationalityCode}
                              size="xs"
                            />
                            <span className="text-xs font-extrabold text-white truncate">
                              {formatPlayerRecordName(row.player)}
                            </span>
                            {row.managerFitBonus > 0 && (
                              <span
                                title="감독 궁합"
                                className="text-[9.5px] font-black text-amber-300 shrink-0"
                              >
                                ★
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400 tabular-nums truncate">
                            <span className="truncate">
                              {row.club.name} · {row.leagueLabel} {row.clubRank}위
                            </span>
                            {formatKnownPlayerAge(row.player) && (
                              <>
                                <span>·</span>
                                <span className="shrink-0">{formatKnownPlayerAge(row.player)}</span>
                              </>
                            )}
                            {!row.isNfs && !row.isNegotiationFailed && !row.isSoleGk && !row.isRetiring && (
                              <span
                                title={row.stance.reason}
                                className={`hidden sm:inline-block shrink-0 rounded border px-1 py-px text-[8.5px] font-extrabold whitespace-nowrap ${STANCE_BADGE_CLASS[row.stance.stance]}`}
                              >
                                {row.stance.label}
                              </span>
                            )}
                            {row.quickChemDelta !== 0 && (
                              <span
                                className={`shrink-0 rounded border px-1 py-px text-[8.5px] font-extrabold whitespace-nowrap ${
                                  row.quickChemDelta > 0
                                    ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-300'
                                    : 'border-white/[0.07] bg-white/[0.02] text-slate-500'
                                }`}
                              >
                                케미{' '}
                                {row.quickChemDelta > 0
                                  ? `+${row.quickChemDelta}`
                                  : row.quickChemDelta}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        {/* Starter Delta Chip */}
                        <span
                          className={`hidden sm:inline-block lg:hidden xl:inline-block rounded border px-1 py-px text-[9.5px] font-extrabold whitespace-nowrap ${
                            comparison.verdict === 'upgrade'
                              ? 'border-emerald-400/30 bg-emerald-500/[0.10] text-emerald-300'
                              : comparison.verdict === 'even'
                                ? 'border-sky-400/30 bg-sky-500/[0.10] text-sky-300'
                                : 'border-white/[0.06] bg-white/[0.02] text-slate-500'
                          }`}
                        >
                          {comparison.deltaBadge}
                        </span>

                        {/* OVR */}
                        <span
                          className={`font-display text-base font-black w-6 text-right ${getHeroOvrColor(row.player.ovr)}`}
                        >
                          {row.player.ovr}
                        </span>

                        {/* Asking Price / Lock Status */}
                        <div className="text-right min-w-[48px]">
                          <div
                            className={`text-[11.5px] font-black whitespace-nowrap ${
                              row.isNfs
                                ? 'text-rose-300'
                                : row.isNegotiationFailed || row.isSoleGk || row.isRetiring
                                  ? 'text-slate-500'
                                  : canAfford
                                    ? 'text-white'
                                    : 'text-rose-300/90'
                            }`}
                          >
                            {row.isNfs
                              ? '🔒NFS'
                              : row.isNegotiationFailed
                                ? '결렬'
                                : row.isSoleGk
                                  ? '🔒GK'
                                  : row.isRetiring
                                    ? '은퇴'
                                    : `€${row.askingPriceM}M`}
                          </div>
                          {row.premiumPct > 0 &&
                            !row.isNfs &&
                            !row.isNegotiationFailed &&
                            !row.isSoleGk &&
                            !row.isRetiring && (
                            <div className="text-[9px] font-semibold text-amber-300/80 whitespace-nowrap">
                              +{row.premiumPct}%
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
                </div>
              </div>

              {/* Right (Fixed 400~430px Desktop): Independent Vertical Scroll Live Scout Dossier & Squad Chem Preview */}
              <div
                className={`hidden lg:block lg:w-[400px] xl:w-[430px] lg:shrink-0 lg:min-h-0 lg:h-full lg:overflow-y-auto p-2.5 pb-6 bg-[#0a1019]/50 ${
                  embedded ? '' : 'lg:overscroll-contain'
                }`}
              >
                {activeExploreRow && renderExploreDossier(activeExploreRow, false)}
              </div>
            </div>
          )}
        </>
        );
      })()}

      {/* ═══════════ TAB 3: SELL & INCOMING LOVE CALLS (Slim Filter Strip + Independent Split) ═══════════ */}
      {activeTab === 'sell' && (
        <>
          {/* Fixed Squad Role & Position Filter Strip (shrink-0) */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0d1421] px-3.5 sm:px-4 py-1.5">
            <h3 className="hud-title text-xs sm:text-sm font-extrabold text-white">
              내 스쿼드 매각 · 러브콜 타진 ({squadEntries.length}명)
            </h3>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#080d16] p-0.5 text-[10.5px] font-bold tabular-nums">
                {(
                  [
                    { id: 'ALL', label: `전체 ${squadEntries.length}` },
                    { id: 'STARTER', label: `선발 ${starterCount}` },
                    { id: 'BENCH', label: `벤치 ${benchCount}` },
                  ] as const
                ).map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setSellRoleFilter(rf.id)}
                    className={`rounded-md px-2 py-0.5 whitespace-nowrap transition-colors cursor-pointer ${
                      sellRoleFilter === rf.id
                        ? 'bg-[#1a2638] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#080d16] p-0.5 text-[10px] font-bold">
                {POS_FILTERS.map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setSellPosFilter(pf.id)}
                    className={`rounded-md px-2 py-0.5 whitespace-nowrap transition-colors cursor-pointer ${
                      sellPosFilter === pf.id
                        ? 'bg-[#1a2638] text-emerald-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            className={
              embedded
                ? 'h-auto max-h-none overflow-visible touch-pan-y lg:flex-1 lg:min-h-0 lg:overflow-y-auto'
                : 'modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y'
            }
          >
            <div className="lg:flex lg:flex-row lg:items-start lg:divide-x lg:divide-white/[0.08]">
            {/* Left (flex-1 ~60%): VIP Offers + Compact Squad List */}
            <div className="px-3.5 sm:px-4 pt-3 pb-6 space-y-4 lg:flex-1 lg:min-w-0">
              {/* VIP Big-Club Surprise Mega Offer (Winter) */}
              {pendingMegaOffer && (() => {
                const megaProceeds = computeSaleNetProceeds(pendingMegaOffer.offerCashM);
                return (
                <section
                  onMouseEnter={() =>
                    setBudgetPreview({
                      deltaM: megaProceeds.netProceedsM,
                      label: `${pendingMegaOffer.player.name} 거액 오퍼 (실수령)`,
                    })
                  }
                  onMouseLeave={() => setBudgetPreview(null)}
                  className="relative overflow-hidden rounded-xl border border-amber-400/35 bg-[#101723]"
                >
                  <div className="h-[2.5px] w-full bg-gradient-to-r from-amber-400 via-emerald-400/85 to-amber-300" />
                  <div className="p-3.5 space-y-3 bg-gradient-to-b from-amber-500/[0.06] to-transparent">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-[10.5px] font-black tracking-wider text-amber-300 whitespace-nowrap">
                          VIP 공식 영입 브리핑
                        </span>
                        <span className="rounded border border-amber-400/40 bg-amber-500/[0.15] px-1.5 py-px text-[10px] font-black text-amber-200 tabular-nums whitespace-nowrap">
                          +{pendingMegaOffer.premiumPct}% 프리미엄
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                        시장가 €{pendingMegaOffer.marketValueM}M
                      </span>
                    </div>

                    <div className="flex items-center gap-3 min-w-0">
                      <JerseySvg
                        primaryColor={pendingMegaOffer.buyingClub.primaryColor}
                        secondaryColor={pendingMegaOffer.buyingClub.secondaryColor}
                        pattern={pendingMegaOffer.buyingClub.pattern}
                        label={pendingMegaOffer.buyingClub.shortName}
                        size={38}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <h4 className="text-sm font-black text-white break-keep">
                          {pendingMegaOffer.headline}
                        </h4>
                        <p className="text-xs text-slate-300 break-keep leading-relaxed">
                          {pendingMegaOffer.pitch}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-white/[0.07] bg-[#070d16] px-3 py-1.5 text-[11px] text-slate-300 tabular-nums break-keep">
                      합의 이적료 <strong className="text-white">€{megaProceeds.grossFeeM}M</strong> · 수수료(-15%){' '}
                      <strong className="text-rose-300">-€{megaProceeds.commissionFeeM}M</strong> → 실수령{' '}
                      <strong className="text-emerald-300">€{megaProceeds.netProceedsM}M</strong>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#0a1019] px-3 py-2">
                      <div className="space-y-0.5 tabular-nums">
                        <div className="text-[10px] font-bold text-slate-500">
                          수락 시 구단 예산 변화 (수수료 15% 차감 실수령)
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-black">
                          <span className="text-slate-300">€{availableCashM}M</span>
                          <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                          <span className="font-display text-base text-emerald-300">
                            €{availableCashM + megaProceeds.netProceedsM}M
                          </span>
                          <span className="rounded border border-emerald-400/35 bg-emerald-500/[0.12] px-1.5 py-px text-[10px] font-extrabold text-emerald-200">
                            +€{megaProceeds.netProceedsM}M
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setBudgetPreview(null);
                            cashDecideMegaOffer('rejected');
                          }}
                          className="btn-ghost min-h-8 px-3 text-xs whitespace-nowrap"
                        >
                          오퍼 거절
                        </button>
                        <button
                          type="button"
                          disabled={gate.totalCount <= FLUID_MIN_SQUAD_SIZE}
                          onClick={() => {
                            setBudgetPreview(null);
                            cashDecideMegaOffer('accepted');
                          }}
                          className="min-h-8 rounded-lg border border-amber-400/50 bg-amber-500/[0.18] px-3 text-xs font-extrabold text-amber-100 hover:border-amber-300/75 hover:bg-amber-500/[0.26] hover:text-white whitespace-nowrap disabled:opacity-45 cursor-pointer tabular-nums"
                        >
                          매각 수락 (실수령 +€{megaProceeds.netProceedsM}M)
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
                );
              })()}

              {/* Summer Big-Club Bids */}
              {pendingSummerBids.length > 0 && (
                <section className="space-y-2">
                  <h4 className="hud-title hud-title--gold text-xs sm:text-sm font-extrabold text-white">
                    빅클럽 공식 영입 제안 ({pendingSummerBids.length}건)
                  </h4>
                  <div className="space-y-2">
                    {pendingSummerBids.map((bid) => {
                      const bidProceeds = computeSaleNetProceeds(bid.offerCashM);
                      return (
                      <div
                        key={bid.id}
                        onMouseEnter={() =>
                          setBudgetPreview({
                            deltaM: bidProceeds.netProceedsM,
                            label: `${bid.player.name} 오퍼 (실수령)`,
                          })
                        }
                        onMouseLeave={() => setBudgetPreview(null)}
                        className="relative overflow-hidden rounded-xl border border-amber-400/30 bg-[#101723]"
                      >
                        <div className="h-[2px] w-full bg-gradient-to-r from-amber-400/85 to-emerald-400/75" />
                        <div className="p-3 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <JerseySvg
                              primaryColor={bid.buyingClub.primaryColor}
                              secondaryColor={bid.buyingClub.secondaryColor}
                              pattern={bid.buyingClub.pattern}
                              label={bid.buyingClub.shortName}
                              size={32}
                            />
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs sm:text-sm font-black text-white">
                                {bid.buyingClub.name} → {bid.player.name} (
                                {bid.player.position} {bid.player.ovr})
                              </div>
                              <div className="text-[11px] text-slate-400 break-keep">
                                {bid.pitch}
                              </div>
                              <div className="text-[10.5px] text-slate-300 tabular-nums break-keep">
                                합의 €{bidProceeds.grossFeeM}M · 수수료(-15%) -€{bidProceeds.commissionFeeM}M →{' '}
                                <span className="font-bold text-emerald-300">
                                  실수령 €{bidProceeds.netProceedsM}M
                                </span>{' '}
                                (예산 {formatEuroM(availableCashM)} → {formatEuroM(availableCashM + bidProceeds.netProceedsM)})
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 ml-auto shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setBudgetPreview(null);
                                offseasonDecideBigClubBid(bid.id, 'rejected');
                              }}
                              className="btn-ghost min-h-8 px-2.5 text-xs whitespace-nowrap"
                            >
                              거절
                            </button>
                            <button
                              type="button"
                              disabled={gate.totalCount <= effectiveSellMinSquadSize}
                              onClick={() => {
                                setBudgetPreview(null);
                                offseasonDecideBigClubBid(bid.id, 'accepted');
                              }}
                              className="min-h-8 rounded-md border border-amber-400/45 bg-amber-500/[0.16] px-3 text-xs font-extrabold text-amber-100 hover:bg-amber-500/[0.24] whitespace-nowrap disabled:opacity-45 cursor-pointer tabular-nums"
                            >
                              수락 (실수령 +€{bidProceeds.netProceedsM}M)
                            </button>
                          </div>
                          <PriceTalkPanel
                            talkId={bid.id}
                            kind="sale"
                            playerId={bid.player.id}
                            basePriceM={bid.offerCashM}
                          />
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Compact Squad List */}
              <div className="space-y-1.5">
                {filteredSellSquadEntries.length === 0 ? (
                  <div className="empty-state py-8 text-xs">
                    선택한 필터에 해당하는 스쿼드 선수가 없습니다.
                  </div>
                ) : (
                  filteredSellSquadEntries.map(({ player, role }) => {
                    const guard = canReleaseOrSellFromUserSquad(
                      state.starters,
                      state.bench,
                      player.id,
                      {
                        minSquadSize: effectiveSellMinSquadSize,
                        forCashSale: true,
                        acquiredInCurrentWindowIds: acquiredWindowIds,
                      },
                    );
                    const releaseOnlyGuard = guard.blockedByCurrentWindowResale
                      ? canReleaseOrSellFromUserSquad(
                          state.starters,
                          state.bench,
                          player.id,
                          {
                            minSquadSize: effectiveSellMinSquadSize,
                            forCashSale: false,
                          },
                        )
                      : null;
                    const isSoleGk = isSoleClubGoalkeeper(
                      userSquadPlayers,
                      player.id,
                    );
                    const isSelected = selectedSellPlayerId === player.id;
                    const marketValueM = computePlayerMarketValueM(player);
                    const st = season.allPlayerStats?.[player.id];
                    const isConfirmingInlineRelease =
                      inlineReleaseConfirmId === player.id;

                    return (
                      <div
                        key={player.id}
                        className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'border-emerald-400/50 bg-[#152133]'
                            : 'border-white/[0.07] bg-[#101723] hover:border-white/[0.14]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap shrink-0 ${MARKET_POS_CHIP_CLASS[player.position]}`}
                            >
                              {player.mainPositions[0] ?? player.position}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap shrink-0 ${
                                role === '선발'
                                  ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-300'
                                  : 'border-white/[0.08] text-slate-400'
                              }`}
                            >
                              {role}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectedPlayer(player)}
                              className="text-xs sm:text-[13px] font-extrabold text-white truncate hover:underline underline-offset-2 cursor-pointer text-left"
                            >
                              {formatPlayerRecordName(player)}
                            </button>
                            {guard.blockedByCurrentWindowResale && (
                              <span className="rounded border border-amber-400/40 bg-amber-500/[0.12] px-1.5 py-px text-[9.5px] font-extrabold text-amber-200 whitespace-nowrap shrink-0">
                                이번 시장 영입 · 재매각 불가
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-400 tabular-nums">
                            <span className="font-bold text-slate-200">
                              OVR {player.ovr}
                            </span>
                            <span>·</span>
                            <span>추정 €{marketValueM}M</span>
                            {formatKnownPlayerAge(player) && (
                              <>
                                <span>·</span>
                                <span>{formatKnownPlayerAge(player)}</span>
                              </>
                            )}
                            {st && st.appearances > 0 && (
                              <>
                                <span>·</span>
                                <span>
                                  {st.appearances}G 평점 {st.avgRating.toFixed(2)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {guard.blockedByCurrentWindowResale ? (
                            isConfirmingInlineRelease ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setInlineReleaseConfirmId(null)}
                                  className="rounded border border-white/[0.12] bg-[#141d2b] px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                                >
                                  취소
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineReleaseConfirmId(null);
                                    cashReleasePlayer(player.id);
                                  }}
                                  className="rounded border border-rose-400/55 bg-rose-500/20 px-2 py-1 text-[10px] font-extrabold text-rose-100 hover:bg-rose-500/30 whitespace-nowrap cursor-pointer"
                                >
                                  €0 방출 확정
                                </button>
                              </div>
                            ) : (
                              <>
                                <span
                                  title={guard.reason}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/[0.08] px-2 py-1.5 text-[10px] font-bold text-amber-200/90 whitespace-nowrap"
                                >
                                  <Lock className="w-3 h-3 shrink-0" />
                                  매각 잠금
                                </span>
                                {releaseOnlyGuard?.allowed && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInlineReleaseConfirmId(player.id)
                                    }
                                    title="현금 매각은 불가하지만 16명 정원 조정을 위한 €0 자유계약 방출은 가능합니다"
                                    className="inline-flex min-h-8 items-center rounded-md border border-rose-400/35 bg-rose-500/[0.10] px-2 py-1 text-[10.5px] font-extrabold text-rose-200 hover:border-rose-400/60 hover:bg-rose-500/[0.20] whitespace-nowrap cursor-pointer"
                                  >
                                    €0 방출
                                  </button>
                                )}
                              </>
                            )
                          ) : !guard.allowed ? (
                            <span
                              title={guard.reason}
                              className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-400 whitespace-nowrap"
                            >
                              <Lock className="w-3 h-3 text-amber-300/80" />
                              {player.isLoanedIn
                                ? '임대 잠금'
                                : isSoleGk
                                  ? '유일 GK'
                                  : '잠금'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleTriggerLoveCallInquiry(player.id)
                              }
                              className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-emerald-400/55 bg-emerald-500/[0.18] text-emerald-100'
                                  : activePitchedSaleIds.includes(player.id)
                                    ? 'border-sky-400/35 bg-sky-500/[0.10] text-sky-200 hover:border-sky-300/60'
                                    : 'border-white/[0.12] bg-[#162030] text-slate-200 hover:border-emerald-400/45 hover:text-emerald-200'
                              }`}
                            >
                              <Radio
                                className={`w-3 h-3 ${
                                  activePitchedSaleIds.includes(player.id)
                                    ? 'text-sky-300'
                                    : 'text-emerald-400/85'
                                }`}
                              />
                              {activePitchedSaleIds.includes(player.id)
                                ? '타진 완료 · 확인'
                                : '오퍼 타진'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right (Fixed 400~430px Desktop): Sticky Incoming Love Calls Negotiation Desk inside unified Tab 3 scroll */}
            <div className="hidden lg:block lg:w-[400px] xl:w-[430px] lg:shrink-0 lg:sticky lg:top-0 p-3 pb-6 bg-[#0a1019]/50">
              <MarketSellNegotiationDesk
                player={selectedSellEntry?.player ?? null}
                roleLabel={selectedSellEntry?.role}
                marketValueM={
                  selectedSellEntry
                    ? computePlayerMarketValueM(selectedSellEntry.player)
                    : 0
                }
                playerStats={
                  selectedSellEntry
                    ? season.allPlayerStats?.[selectedSellEntry.player.id]
                    : undefined
                }
                offers={selectedSellOffers}
                noBidReason={selectedSellNoBidReason}
                alreadyPitched={sellSkipScan}
                quickSaleOffer={selectedQuickSaleOffer}
                quickSaleUsed={selectedSellQuickSaleUsed}
                availableCashM={availableCashM}
                inquiryNonce={sellInquiryNonce}
                isSoleGk={
                  selectedSellEntry
                    ? isSoleClubGoalkeeper(
                        userSquadPlayers,
                        selectedSellEntry.player.id,
                      )
                    : false
                }
                isLoanedIn={Boolean(selectedSellEntry?.player.isLoanedIn)}
                canSellOrRelease={Boolean(selectedSellGuard?.allowed)}
                blockReason={selectedSellGuard?.reason}
                onAcceptOffer={(payload) => {
                  cashSellPlayer(payload);
                  setSelectedSellPlayerId(null);
                  setMobileSellSheetOpen(false);
                }}
                onReleasePlayer={(playerId) => {
                  cashReleasePlayer(playerId);
                  setSelectedSellPlayerId(null);
                  setMobileSellSheetOpen(false);
                }}
                onDismiss={() => {
                  setSelectedSellPlayerId(null);
                  setMobileSellSheetOpen(false);
                }}
                onInspectPlayer={setInspectedPlayer}
                onPreviewBudget={setBudgetPreview}
              />
            </div>
            </div>
          </div>
        </>
      )}

      {/* ═══════════ TAB 4: IN-MARKET SQUAD & TACTICS (WINTER & OFFSEASON SUMMER) ═══════════ */}
      {activeTab === 'squad' && (
        <MarketSquadTacticsTab
          embedded={embedded}
          onInspectPlayer={(p) => setInspectedPlayer(p)}
        />
      )}
      </div>

      {/* ═══════════ MOBILE BOTTOM-SHEET: EXPLORER LIVE SCOUT DOSSIER ═══════════ */}
      {mobileExploreSheetOpen && activeTab === 'explore' && activeExploreRow && (
        <div
          className="modal-backdrop fixed inset-0 z-[65] flex items-end justify-center p-2.5 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileExploreSheetOpen(false);
          }}
        >
          <div className="modal-scroll w-full max-w-lg max-h-[84dvh] overflow-y-auto overscroll-contain touch-pan-y">
            {renderExploreDossier(activeExploreRow, true)}
          </div>
        </div>
      )}

      {/* ═══════════ MOBILE BOTTOM-SHEET: INCOMING LOVE CALLS DESK ═══════════ */}
      {mobileSellSheetOpen && activeTab === 'sell' && selectedSellEntry && (
        <div
          className="modal-backdrop fixed inset-0 z-[65] flex items-end justify-center p-2.5 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSellSheetOpen(false);
          }}
        >
          <div className="modal-scroll w-full max-w-lg max-h-[84dvh] overflow-y-auto overscroll-contain touch-pan-y">
            <MarketSellNegotiationDesk
              player={selectedSellEntry.player}
              roleLabel={selectedSellEntry.role}
              marketValueM={computePlayerMarketValueM(selectedSellEntry.player)}
              playerStats={season.allPlayerStats?.[selectedSellEntry.player.id]}
              offers={selectedSellOffers}
              noBidReason={selectedSellNoBidReason}
              alreadyPitched={sellSkipScan}
              quickSaleOffer={selectedQuickSaleOffer}
              quickSaleUsed={selectedSellQuickSaleUsed}
              availableCashM={availableCashM}
              inquiryNonce={sellInquiryNonce}
              isSoleGk={isSoleClubGoalkeeper(
                userSquadPlayers,
                selectedSellEntry.player.id,
              )}
              isLoanedIn={Boolean(selectedSellEntry.player.isLoanedIn)}
              canSellOrRelease={Boolean(selectedSellGuard?.allowed)}
              blockReason={selectedSellGuard?.reason}
              onAcceptOffer={(payload) => {
                cashSellPlayer(payload);
                setSelectedSellPlayerId(null);
                setMobileSellSheetOpen(false);
              }}
              onReleasePlayer={(playerId) => {
                cashReleasePlayer(playerId);
                setSelectedSellPlayerId(null);
                setMobileSellSheetOpen(false);
              }}
              onDismiss={() => {
                setSelectedSellPlayerId(null);
                setMobileSellSheetOpen(false);
              }}
              onInspectPlayer={setInspectedPlayer}
              onPreviewBudget={setBudgetPreview}
              compactMobile
            />
          </div>
        </div>
      )}

      {/* ═══════════ RIVAL HIJACKING SHOWDOWN OVERLAY ═══════════ */}
      {pendingHijack && (
        <div className="modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="modal-panel relative w-full max-w-md overflow-hidden border-amber-400/45 bg-[#101723]">
            <div className="h-[2.5px] w-full bg-gradient-to-r from-amber-400 via-rose-400/80 to-amber-300" />
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <JerseySvg
                  primaryColor={pendingHijack.hijackingClub.primaryColor}
                  secondaryColor={pendingHijack.hijackingClub.secondaryColor}
                  pattern={pendingHijack.hijackingClub.pattern}
                  label={pendingHijack.hijackingClub.shortName}
                  size={38}
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-black tracking-wider text-amber-300">
                    라이벌 하이재킹 경보
                  </div>
                  <h3 className="mt-0.5 text-sm sm:text-base font-extrabold text-white break-keep">
                    {pendingHijack.headline}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300 break-keep leading-relaxed">
                    {pendingHijack.detail}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">영입 대상</span>
                  <span className="font-extrabold text-white">
                    {pendingHijack.targetPlayer.name} (
                    {pendingHijack.targetPlayer.position}{' '}
                    {pendingHijack.targetPlayer.ovr})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">경쟁 구단</span>
                  <span className="font-bold text-amber-300">
                    {pendingHijack.hijackingClub.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">기존 제시액</span>
                  <span className="text-slate-200">
                    €{pendingHijack.originalCashOfferM}M
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">추가 필요 금액</span>
                  <span className="font-black text-rose-300">
                    +€{pendingHijack.matchCashRequiredM}M
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-white/[0.07]">
                  <span className="text-slate-300 font-bold">
                    총 영입 비용 / 보유 예산
                  </span>
                  <span className="font-black text-emerald-300">
                    €
                    {pendingHijack.originalCashOfferM +
                      pendingHijack.matchCashRequiredM}
                    M / €{availableCashM}M
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isWinter) cashResolveHijack('fold');
                    else offseasonResolveHijack(false);
                  }}
                  className="btn-ghost min-h-9 px-3.5 text-xs whitespace-nowrap"
                >
                  영입 포기
                </button>
                <button
                  type="button"
                  disabled={
                    availableCashM <
                    pendingHijack.originalCashOfferM +
                      pendingHijack.matchCashRequiredM
                  }
                  onClick={() => {
                    if (isWinter) cashResolveHijack('match');
                    else offseasonResolveHijack(true);
                  }}
                  className="min-h-9 rounded-lg border border-amber-400/50 bg-amber-500/[0.18] px-4 text-xs font-extrabold text-amber-100 hover:border-amber-300/75 hover:bg-amber-500/[0.26] hover:text-white whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer tabular-nums"
                >
                  +€{pendingHijack.matchCashRequiredM}M 추가 지불 후 영입
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {closeConfirmOpen && (!embedded || mode === 'season') && (
        <div
          className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCloseConfirmOpen(false);
          }}
        >
          <div className="modal-panel w-full max-w-md border-white/[0.14] bg-[#0e1522] p-4 sm:p-5 space-y-4 text-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-sm sm:text-base font-extrabold text-white">
                    겨울 이적시장 마감 확인
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed break-keep">
                  겨울 이적시장을 마감하고 후반기를 진행하시겠습니까? 마감 후에는 이번 시즌 이적시장을 다시 열 수 없습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCloseConfirmOpen(false)}
                aria-label="확인 모달 닫기"
                className="modal-close shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="rounded-lg border border-white/[0.08] bg-[#090f18] px-2 py-2">
                <div className="text-[10px] font-bold text-slate-400">남은 예산</div>
                <div className="mt-0.5 text-sm font-black text-emerald-300">
                  €{availableCashM}M
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#090f18] px-2 py-2">
                {/* v12.68.0: same used/limit format as the header counter */}
                <div className="text-[10px] font-bold text-slate-400">영입 사용</div>
                <div className="mt-0.5 text-sm font-black text-white">
                  {winterUsedAcquisitions}/{tm.maxAttempts}건
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#090f18] px-2 py-2">
                <div className="text-[10px] font-bold text-slate-400">임대 사용</div>
                <div className="mt-0.5 text-sm font-black text-sky-300">
                  {loansSignedCount}/{ffpPolicy.maxLoans}건
                </div>
              </div>
            </div>

            {pendingMegaOffer && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.10] px-3 py-2 text-[11.5px] font-semibold text-amber-100 break-keep">
                ⚠️ 미응답 거액 오퍼가 남아 있습니다: <strong className="text-white">{pendingMegaOffer.player.name}</strong> ({pendingMegaOffer.buyingClub.name} · €{pendingMegaOffer.offerCashM}M). 마감 시 오퍼가 자동 거절됩니다.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCloseConfirmOpen(false)}
                className="btn-ghost min-h-9 px-3.5 text-xs font-bold whitespace-nowrap"
              >
                돌아가기
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseMarket}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/[0.18] px-4 text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/[0.28] hover:text-white whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                이적시장 마감 확정
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectedPlayer && (
        <PlayerDetailModal
          player={inspectedPlayer}
          onClose={() => setInspectedPlayer(null)}
        />
      )}

      {pendingDeal && (
        <TransferDealConfirmSheet
          deal={pendingDeal}
          availableCashM={availableCashM}
          squadCount={gate.totalCount}
          squadMax={gate.maxAllowed}
          onConfirm={confirmPendingDeal}
          onCancel={() => setPendingDeal(null)}
        />
      )}
    </div>
  );

  if (embedded) {
    return innerContent;
  }

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {innerContent}
    </div>
  );
}
