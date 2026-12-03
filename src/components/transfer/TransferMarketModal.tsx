import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Flame,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
  TrendingUp,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import {
  buildFfpPenaltyHelpItems,
  formatFfpBadgeSummary,
  getWinterFfpPolicy,
} from '../../engine/budgetEngine';
import {
  computeClubDirectBuyPriceM,
  detectWeakSquadPositions,
  generateInstantCashSellOffers,
  getAllExplorableWorldClubs,
} from '../../engine/cashTransferEngine';
import { getPlayerAge, isPlayerRetiringLocked } from '../../engine/dynastyAgingEngine';
import {
  canReleaseOrSellFromUserSquad,
  FLUID_MAX_SQUAD_SIZE,
  FLUID_MIN_SQUAD_SIZE,
  isSoleClubGoalkeeper,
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

interface TransferMarketModalProps {
  embedded?: boolean;
  mode?: 'season' | 'offseason';
}

type CashMarketTab = 'featured' | 'explore' | 'sell';
type LeagueFilter = 'ALL' | LeagueId;
type PosFilter = 'ALL' | Position;
type OvrFilter = 'ALL' | '75' | '80' | '84' | '87';
type BudgetFilter = 'ALL' | 'AFFORDABLE' | '30' | '60';

const TAB_ORDER: readonly CashMarketTab[] = ['featured', 'explore', 'sell'];
const PAGE_SIZE = 24;

const LEAGUE_FILTER_LIST: { id: LeagueFilter; label: string }[] = [
  { id: 'ALL', label: '전체 5대 리그' },
  { id: 'epl', label: 'EPL' },
  { id: 'laliga', label: '라리가' },
  { id: 'seriea', label: '세리에 A' },
  { id: 'bundesliga', label: '분데스리가' },
  { id: 'ligue1', label: '리그 1' },
];

const POS_FILTERS: { id: PosFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'GK', label: 'GK' },
  { id: 'DF', label: 'DF' },
  { id: 'MF', label: 'MF' },
  { id: 'FW', label: 'FW' },
];

export function TransferMarketModal({
  embedded = false,
  mode = 'season',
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
    />
  );
}

function TransferMarketModalInner({
  embedded,
  mode,
}: {
  embedded: boolean;
  mode: 'season' | 'offseason';
}) {
  useBodyScrollLock(!embedded);
  const {
    state,
    transferCloseWindow,
    cashBuyPlayer,
    cashLoanPlayer,
    cashSellPlayer,
    cashDecideMegaOffer,
    cashReleasePlayer,
    cashSignFreeAgent,
    cashResolveHijack,
    offseasonDecideBigClubBid,
    offseasonSignBosman,
    offseasonTriggerBuyout,
    offseasonResolveHijack,
  } = useGame();

  const [activeTab, setActiveTab] = useState<CashMarketTab>('featured');
  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>('ALL');
  const [clubFilterId, setClubFilterId] = useState<string>('ALL');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [ovrFilter, setOvrFilter] = useState<OvrFilter>('ALL');
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [explorePage, setExplorePage] = useState(1);
  const [selectedSellPlayerId, setSelectedSellPlayerId] = useState<string | null>(
    null,
  );
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);

  const season = state.season!;
  const isWinter = mode === 'season';
  const isStoryMode = Boolean(state.storyMode);
  const tm = season.transferMarket;
  const off = mode === 'offseason' ? (state.dynasty?.offseason ?? null) : null;

  const availableCashM = season.budgetState?.transferCashM ?? 0;
  const ffpPolicy = getWinterFfpPolicy(season.budgetState, isStoryMode);
  const gate = validateMarketCloseGate(state.starters, state.bench, isStoryMode);

  const pendingHijack = isWinter
    ? (tm.pendingHijack ?? null)
    : (off?.pendingHijack ?? null);

  const loansSignedCount = tm.winterLoansSignedCount ?? 0;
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

  const userSquadPlayers = useMemo(
    () => squadEntries.map((e) => e.player),
    [squadEntries],
  );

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
    isSoleGk: boolean;
    isRetiring: boolean;
    managerFitBonus: number;
  }

  const explorerRows = useMemo<ExplorerRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const minOvr = ovrFilter === 'ALL' ? 0 : Number(ovrFilter);
    const maxBudget =
      budgetFilter === 'AFFORDABLE'
        ? availableCashM
        : budgetFilter === '30'
          ? 30
          : budgetFilter === '60'
            ? 60
            : Number.POSITIVE_INFINITY;

    const rows: ExplorerRow[] = [];
    for (const entry of worldClubs) {
      if (leagueFilter !== 'ALL' && entry.leagueId !== leagueFilter) continue;
      if (clubFilterId !== 'ALL' && entry.club.id !== clubFilterId) continue;

      entry.roster.forEach((player, idx) => {
        if (posFilter !== 'ALL' && player.position !== posFilter) return;
        if (player.ovr < minOvr) return;
        if (q && !player.name.toLowerCase().includes(q) && !entry.club.name.toLowerCase().includes(q)) {
          return;
        }
        const pricing = computeClubDirectBuyPriceM({
          player,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isWinter,
          isStarter: idx < 11,
        });
        if (pricing.askingPriceM > maxBudget) return;
        const syn = evaluateManagerPlayerSynergy(player, state.manager.traitId);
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
          isSoleGk: isSoleClubGoalkeeper(entry.roster, player.id),
          isRetiring: isPlayerRetiringLocked(player),
          managerFitBonus: syn.bonus,
        });
      });
    }

    rows.sort((a, b) => b.player.ovr - a.player.ovr || a.askingPriceM - b.askingPriceM);
    return rows;
  }, [
    worldClubs,
    leagueFilter,
    clubFilterId,
    posFilter,
    ovrFilter,
    budgetFilter,
    searchQuery,
    availableCashM,
    isWinter,
    state.manager.traitId,
  ]);

  const totalPages = Math.max(1, Math.ceil(explorerRows.length / PAGE_SIZE));
  const safePage = Math.min(explorePage, totalPages);
  const pagedExplorerRows = useMemo(
    () => explorerRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [explorerRows, safePage],
  );

  // Summer scout recommendations (computed live at regular 0% premium price)
  const summerScoutTargets = useMemo(() => {
    if (isWinter) return [];
    const weakSet = new Set(weakAnalysis.weakPositions);
    const list: ExplorerRow[] = [];
    for (const entry of worldClubs) {
      for (const player of entry.roster) {
        if (!weakSet.has(player.position)) continue;
        if (player.ovr < 79 || player.ovr > 88) continue;
        if (isPlayerRetiringLocked(player)) continue;
        if (isSoleClubGoalkeeper(entry.roster, player.id)) continue;
        const pricing = computeClubDirectBuyPriceM({
          player,
          clubRank: entry.clubRank,
          leagueSize: entry.leagueSize,
          isWinter: false,
        });
        const syn = evaluateManagerPlayerSynergy(player, state.manager.traitId);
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
          isSoleGk: false,
          isRetiring: false,
          managerFitBonus: syn.bonus,
        });
      }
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
  }, [isWinter, worldClubs, weakAnalysis.weakPositions, state.manager.traitId]);

  // Selected user player's instant cash sell offers
  const selectedSellPlayer = useMemo(
    () => userSquadPlayers.find((p) => p.id === selectedSellPlayerId) ?? null,
    [userSquadPlayers, selectedSellPlayerId],
  );
  const selectedSellOffers = useMemo(() => {
    if (!selectedSellPlayer) return [];
    return generateInstantCashSellOffers({
      player: selectedSellPlayer,
      season,
      storyMode: state.storyMode,
    });
  }, [selectedSellPlayer, season, state.storyMode]);

  const freeAgentPool = season.freeAgentPool ?? [];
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

  // Swipe & arrow-key navigation across 3 tabs
  const swipeHandlers = useTabSwipeAndKeys({
    tabs: TAB_ORDER,
    activeTab,
    onChangeTab: (nextTab) => setActiveTab(nextTab),
    isModal: !embedded,
    enabled: !inspectedPlayer && !pendingHijack,
  });

  useModalEscape(
    () => {
      if (!embedded && gate.canClose && !pendingHijack) {
        transferCloseWindow();
      }
    },
    !embedded && !inspectedPlayer && !pendingHijack,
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
        className="inline-flex items-center gap-0.5 rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap shrink-0"
      >
        ★ 궁합
      </span>
    );
  };

  const handleCloseMarket = () => {
    if (!gate.canClose || pendingHijack) return;
    transferCloseWindow();
  };

  const ffpHelpItems = season.budgetState
    ? buildFfpPenaltyHelpItems(season.budgetState)
    : [];

  const innerContent = (
    <div
      className={
        embedded
          ? 'w-full rounded-xl border border-line bg-panel text-slate-100 overflow-hidden'
          : 'modal-panel relative flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden bg-panel text-slate-100'
      }
      {...swipeHandlers}
    >
      {/* ═══════════ HEADER ═══════════ */}
      <div className="modal-header flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="h-5 w-1 rounded-sm bg-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="modal-title text-base sm:text-lg font-extrabold tracking-tight text-white break-keep">
                {isWinter
                  ? `겨울 이적시장 · ${tm.triggerRound}R 반환점`
                  : `여름 프리시즌 이적시장 · 시즌 ${off?.targetSeasonNumber ?? 2}`}
              </h2>
              <InfoHelpButton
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
                        '방출한 선수는 삭제되지 않고 즉시 자유계약(FA) 풀에 등록됩니다.',
                      ]
                    : [
                        '여름 오프시즌에는 겨울 프리미엄 없이 정가로 5대 리그 95개 구단 선수를 현금 영입할 수 있습니다.',
                        `시장 진행 중 스쿼드는 ${FLUID_MIN_SQUAD_SIZE}~${FLUID_MAX_SQUAD_SIZE}명까지 유동 가능하며, 시즌 개막 전 16명 · GK 1명 이상을 맞춰야 합니다.`,
                        '보스만 FA · 강등권 바이아웃 · 방출 FA 풀 · 전 구단 탐색과 선수 현금 매각/방출을 자유롭게 활용하세요.',
                      ]
                }
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="hud-chip border-emerald-500/35 bg-emerald-500/12 text-emerald-200 font-extrabold tabular-nums whitespace-nowrap">
                <Coins className="w-3.5 h-3.5 inline mr-1" />
                예산 €{availableCashM}M
              </span>
              {season.seasonNumber === 1 && (season.budgetState?.openingGrantM ?? 0) > 0 && (
                <span className="hud-chip border-line bg-raised text-slate-300 text-[10px] tabular-nums whitespace-nowrap">
                  기본 €{season.budgetState?.openingGrantM}M + 드래프트 이월 +€
                  {season.budgetState?.draftBudgetCarryover ?? 0}M
                </span>
              )}
              <span
                className={`hud-chip font-extrabold tabular-nums whitespace-nowrap ${
                  gate.canClose
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                }`}
              >
                <Users className="w-3.5 h-3.5 inline mr-1" />
                스쿼드 {gate.totalCount}/{gate.maxAllowed}명 · GK {gate.gkCount}
              </span>
              {isWinter && (
                <span className="hud-chip border-sky-500/35 bg-sky-500/12 text-sky-200 font-bold tabular-nums whitespace-nowrap">
                  영입 한도 {tm.attemptsRemaining}/{tm.maxAttempts}건 · 임대 {loansSignedCount}/
                  {ffpPolicy.maxLoans}
                </span>
              )}
              {season.budgetState && season.budgetState.ffpTier >= 1 && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 whitespace-nowrap">
                  <ShieldAlert className="w-3 h-3 shrink-0" />
                  {formatFfpBadgeSummary(season.budgetState.ffpTier, {
                    isEmbargo: !ffpPolicy.cashBuyAllowed,
                  })}
                  <InfoHelpButton title="FFP 적용 상세" items={ffpHelpItems} />
                </span>
              )}
            </div>
          </div>
        </div>

        {!embedded && (
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={!gate.canClose || Boolean(pendingHijack)}
              onClick={handleCloseMarket}
              className={`px-4 py-2 text-xs font-extrabold whitespace-nowrap ${
                gate.canClose && !pendingHijack
                  ? 'btn-primary'
                  : 'btn-ghost opacity-50 cursor-not-allowed'
              }`}
            >
              {gate.canClose ? '시장 마감' : `마감 불가 (${gate.totalCount}/${gate.maxAllowed})`}
            </button>
            <button
              type="button"
              disabled={!gate.canClose || Boolean(pendingHijack)}
              onClick={handleCloseMarket}
              aria-label="이적시장 닫기"
              className="modal-close disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ═══════════ SQUAD GATE & FEEDBACK BANNER ═══════════ */}
      {(!gate.canClose || lastMessage) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs ${
            !gate.canClose
              ? 'border-rose-500/35 bg-rose-950/35 text-rose-100'
              : 'border-emerald-500/30 bg-emerald-950/25 text-emerald-100'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2 break-keep">
            {!gate.canClose ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="font-semibold">
              {!gate.canClose ? gate.reason : lastMessage}
            </span>
          </div>

          {needsEmergencyFa && (
            <button
              type="button"
              onClick={() => cashSignFreeAgent({ emergencyFree: true })}
              className="btn-primary px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              €0 긴급 자유계약(FA) 영입
            </button>
          )}
        </div>
      )}

      {/* ═══════════ 3-TAB BAR ═══════════ */}
      <div className="grid grid-cols-3 border-b border-line bg-canvas px-2 sm:px-4 pt-2 gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('featured')}
          className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2.5 text-xs sm:text-[13px] font-extrabold transition-colors whitespace-nowrap ${
            activeTab === 'featured'
              ? 'border-emerald-400 bg-panel text-emerald-300'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-raised/60'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>마켓 특집 & 추천</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('explore')}
          className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2.5 text-xs sm:text-[13px] font-extrabold transition-colors whitespace-nowrap ${
            activeTab === 'explore'
              ? 'border-emerald-400 bg-panel text-emerald-300'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-raised/60'
          }`}
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>5대 리그 탐색 ({worldClubs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sell')}
          className={`flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-2 py-2.5 text-xs sm:text-[13px] font-extrabold transition-colors whitespace-nowrap ${
            activeTab === 'sell'
              ? 'border-emerald-400 bg-panel text-emerald-300'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-raised/60'
          }`}
        >
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span>매각 · 수신 오퍼</span>
          {sellTabAlertCount > 0 && (
            <span className="rounded bg-amber-500/25 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-black text-amber-200 tabular-nums">
              {sellTabAlertCount}
            </span>
          )}
        </button>
      </div>

      {/* ═══════════ BODY CONTENT ═══════════ */}
      <div
        className={
          embedded
            ? 'p-4 space-y-5'
            : 'modal-scroll flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-5'
        }
      >
        {/* ─────────── TAB 1: FEATURED & SCOUT ─────────── */}
        {activeTab === 'featured' && (
          <div className="space-y-6">
            {isWinter ? (
              <>
                {/* 1. Bargain Sale (2~3 dissatisfied stars, 20~30% off) */}
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="hud-title text-sm font-extrabold text-amber-200">
                      불만 / 방출 명단 바겐세일 (20~30% 할인)
                    </h3>
                    <span className="text-[11px] text-slate-400 break-keep">
                      저렴하게 영입 가능하지만 초기 사기 패널티(-1~-2)가 적용됩니다.
                    </span>
                  </div>
                  {(tm.winterBargainPool ?? []).length === 0 ? (
                    <div className="empty-state py-5 text-xs text-slate-400">
                      이번 겨울 바겐세일 매물이 모두 마감되었습니다.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(tm.winterBargainPool ?? []).map((b) => {
                        const signed = b.status === 'signed';
                        const canAfford = availableCashM >= b.askingPriceM;
                        const disabled =
                          signed ||
                          !canBuyMoreWinter ||
                          !canAfford ||
                          gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        return (
                          <div
                            key={b.id}
                            className="rounded-lg border border-amber-500/30 bg-raised p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedPlayer(b.player)}
                                  className="text-left min-w-0 hover:underline cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <CountryFlagSvg
                                      code={b.player.nationalityCode}
                                      className="w-4 h-3 shrink-0"
                                    />
                                    <span className="font-extrabold text-sm text-white truncate">
                                      {formatPlayerRecordName(b.player)}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                                    {b.sellingClub.name} · {LEAGUE_LABELS[b.sellingLeagueId]} ·{' '}
                                    {getPlayerAge(b.player)}세
                                  </div>
                                </button>
                                <div className="text-right shrink-0">
                                  <span className="inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-emerald-300 tabular-nums">
                                    {b.player.position} {b.player.ovr}
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-200 whitespace-nowrap">
                                  -{b.discountPct}% 할인
                                </span>
                                <span className="rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 font-bold text-rose-200 whitespace-nowrap">
                                  초기 사기 {b.initialMoralePenalty}
                                </span>
                                {renderManagerFitTag(b.player)}
                              </div>

                              <p className="text-[11px] text-slate-300 break-keep">
                                {b.bargainReason}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                              <div className="tabular-nums">
                                <span className="text-[11px] text-slate-500 line-through mr-1.5">
                                  €{b.marketValueM}M
                                </span>
                                <span className="text-sm font-black text-amber-300">
                                  €{b.askingPriceM}M
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  cashBuyPlayer({
                                    targetPlayer: b.player,
                                    sellingClub: b.sellingClub,
                                    sellingLeagueId: b.sellingLeagueId,
                                    feeM: b.askingPriceM,
                                    bargainId: b.id,
                                    initialMoralePenalty: b.initialMoralePenalty,
                                  })
                                }
                                className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                                  signed
                                    ? 'btn-ghost text-emerald-300 border-emerald-500/40'
                                    : disabled
                                      ? 'btn-ghost opacity-45 cursor-not-allowed'
                                      : 'btn-primary'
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
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 2. 6-Month Short-Term Loan (OVR 82~86, €6~14M, max 2) */}
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="hud-title hud-title--sky text-sm font-extrabold text-sky-200">
                      6개월 단기 임대 (겨울 전용 · 최대 {ffpPolicy.maxLoans}명)
                    </h3>
                    <span className="text-[11px] text-slate-400 break-keep">
                      후반기·UCL 즉시 전력 임대(12~15%) · 매각 불가 · 시즌 종료 후 원소속 자동 복귀
                    </span>
                  </div>
                  {(tm.winterLoanPool ?? []).length === 0 ? (
                    <div className="empty-state py-5 text-xs text-slate-400">
                      임대 가능한 선수가 없습니다.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(tm.winterLoanPool ?? []).map((loan) => {
                        const signed = loan.status === 'signed';
                        const canAfford = availableCashM >= loan.loanFeeM;
                        const disabled =
                          signed ||
                          !canLoanMoreWinter ||
                          !canAfford ||
                          gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        return (
                          <div
                            key={loan.id}
                            className="rounded-lg border border-sky-500/30 bg-raised p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedPlayer(loan.player)}
                                  className="text-left min-w-0 hover:underline cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <CountryFlagSvg
                                      code={loan.player.nationalityCode}
                                      className="w-4 h-3 shrink-0"
                                    />
                                    <span className="font-extrabold text-sm text-white truncate">
                                      {formatPlayerRecordName(loan.player)}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                                    원소속: {loan.originClub.name} ·{' '}
                                    {LEAGUE_LABELS[loan.originLeagueId]}
                                  </div>
                                </button>
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-sky-300 tabular-nums shrink-0">
                                  {loan.player.position} {loan.player.ovr}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                <span className="inline-flex items-center gap-1 rounded border border-sky-400/45 bg-sky-500/15 px-1.5 py-0.5 font-bold text-sky-200 whitespace-nowrap">
                                  <Clock className="w-3 h-3" />
                                  6개월 임대 ({loan.loanPct}%)
                                </span>
                                {renderManagerFitTag(loan.player)}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                              <div className="tabular-nums">
                                <span className="text-[11px] text-slate-400 mr-1">
                                  임대료
                                </span>
                                <span className="text-sm font-black text-sky-300">
                                  €{loan.loanFeeM}M
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  cashLoanPlayer({
                                    loanId: loan.id,
                                    targetPlayer: loan.player,
                                    originClub: loan.originClub,
                                    originLeagueId: loan.originLeagueId,
                                    loanFeeM: loan.loanFeeM,
                                  })
                                }
                                className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                                  signed
                                    ? 'btn-ghost text-sky-300 border-sky-500/40'
                                    : disabled
                                      ? 'btn-ghost opacity-45 cursor-not-allowed'
                                      : 'btn-ghost border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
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
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 3. Scout Weak-Position Recommendations */}
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="hud-title text-sm font-extrabold text-emerald-200">
                      스카우트 약점 포지션 추천
                    </h3>
                    <span className="text-[11px] font-semibold text-emerald-300/90 break-keep">
                      {weakAnalysis.summary}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(tm.winterScoutTargets ?? []).map((t) => {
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

                      return (
                        <div
                          key={t.player.id}
                          className="rounded-lg border border-line bg-raised p-3 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setInspectedPlayer(t.player)}
                            className="min-w-0 text-left hover:underline cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                                {t.player.position} {t.player.ovr}
                              </span>
                              <span className="text-xs font-extrabold text-white truncate">
                                {formatPlayerRecordName(t.player)}
                              </span>
                              {renderManagerFitTag(t.player)}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-400 truncate">
                              {t.clubName} · €{t.marketValueM}M
                            </div>
                          </button>

                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              if (!clubEntry) return;
                              cashBuyPlayer({
                                targetPlayer: t.player,
                                sellingClub: clubEntry.club,
                                sellingLeagueId: clubEntry.leagueId,
                                feeM: t.marketValueM,
                              });
                            }}
                            className={`px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                              alreadySigned
                                ? 'btn-ghost text-emerald-300'
                                : disabled
                                  ? 'btn-ghost opacity-45 cursor-not-allowed'
                                  : 'btn-ghost border-emerald-500/45 text-emerald-200 hover:bg-emerald-500/15'
                            }`}
                          >
                            {alreadySigned
                              ? '영입됨'
                              : isSoleGk
                                ? '유일 GK'
                                : `€${t.marketValueM}M`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            ) : (
              /* ─────────── SUMMER OFFSEASON FEATURED ─────────── */
              <>
                {/* 1. Bosman Free Agents */}
                {off && (off.bosmanPool ?? []).length > 0 && (
                  <section className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="hud-title text-sm font-extrabold text-emerald-200">
                        여름 보스만 자유계약(FA) 특집
                      </h3>
                      <span className="text-[11px] text-slate-400 break-keep">
                        이적료 €0 · 소액 계약금만으로 즉시 영입
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(off.bosmanPool ?? []).map((fa) => {
                        const avail = fa.status === 'available';
                        const canAfford = availableCashM >= fa.signingBonusM;
                        const disabled =
                          !avail || !canAfford || gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        return (
                          <div
                            key={fa.id}
                            className="rounded-lg border border-emerald-500/30 bg-raised p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedPlayer(fa.player)}
                                  className="min-w-0 text-left hover:underline cursor-pointer"
                                >
                                  <div className="font-extrabold text-sm text-white truncate">
                                    {formatPlayerRecordName(fa.player)}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {fa.archetypeLabel} · {getPlayerAge(fa.player)}세
                                  </div>
                                </button>
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-emerald-300 tabular-nums shrink-0">
                                  {fa.player.position} {fa.player.ovr}
                                </span>
                              </div>
                              <p className="mt-1.5 text-[11px] text-slate-300 break-keep">
                                {fa.scoutPitch}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                              <span className="text-xs font-black text-emerald-300 tabular-nums">
                                계약금 €{fa.signingBonusM}M
                              </span>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => offseasonSignBosman(fa.id)}
                                className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                                  !avail
                                    ? 'btn-ghost opacity-50'
                                    : disabled
                                      ? 'btn-ghost opacity-45 cursor-not-allowed'
                                      : 'btn-primary'
                                }`}
                              >
                                {fa.status === 'signed'
                                  ? '영입 완료'
                                  : fa.status === 'lost'
                                    ? '타 구단행'
                                    : 'FA 영입'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 2. Relegation Buyout Targets */}
                {off && (off.buyoutTargets ?? []).length > 0 && (
                  <section className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="hud-title text-sm font-extrabold text-amber-200">
                        강등권 바이아웃 특가
                      </h3>
                      <span className="text-[11px] text-slate-400 break-keep">
                        하위권 구단 핵심 선수를 할인된 바이아웃 금액으로 영입
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(off.buyoutTargets ?? []).map((b) => {
                        const avail = b.status === 'available';
                        const canAfford = availableCashM >= b.buyoutFeeM;
                        const disabled =
                          !avail || !canAfford || gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                        return (
                          <div
                            key={b.id}
                            className="rounded-lg border border-amber-500/30 bg-raised p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setInspectedPlayer(b.player)}
                                className="min-w-0 text-left hover:underline cursor-pointer"
                              >
                                <div className="font-extrabold text-sm text-white truncate">
                                  {formatPlayerRecordName(b.player)}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {b.club.name} ({b.leagueKoreanName} {b.finalRank}위)
                                </div>
                              </button>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-amber-300 tabular-nums shrink-0">
                                {b.player.position} {b.player.ovr}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                              <div className="tabular-nums">
                                <span className="text-[11px] text-slate-500 line-through mr-1">
                                  €{b.marketValueM}M
                                </span>
                                <span className="text-xs font-black text-amber-300">
                                  €{b.buyoutFeeM}M
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => offseasonTriggerBuyout(b.id)}
                                className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                                  !avail
                                    ? 'btn-ghost opacity-50'
                                    : disabled
                                      ? 'btn-ghost opacity-45 cursor-not-allowed'
                                      : 'btn-primary'
                                }`}
                              >
                                {b.status === 'signed'
                                  ? '영입 완료'
                                  : b.status === 'lost'
                                    ? '타 구단행'
                                    : '바이아웃 발동'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 3. Summer Scout Recommendations (Regular Price) */}
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="hud-title text-sm font-extrabold text-sky-200">
                      스카우트 약점 포지션 추천 (여름 정가)
                    </h3>
                    <span className="text-[11px] text-sky-300/90 break-keep">
                      {weakAnalysis.summary}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {summerScoutTargets.map((row) => {
                      const canAfford = availableCashM >= row.askingPriceM;
                      const disabled =
                        !canAfford || gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                      return (
                        <div
                          key={row.player.id}
                          className="rounded-lg border border-line bg-raised p-3 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setInspectedPlayer(row.player)}
                            className="min-w-0 text-left hover:underline cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                                {row.player.position} {row.player.ovr}
                              </span>
                              <span className="text-xs font-extrabold text-white truncate">
                                {formatPlayerRecordName(row.player)}
                              </span>
                              {renderManagerFitTag(row.player)}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-400 truncate">
                              {row.club.name} · 정가 €{row.askingPriceM}M
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              cashBuyPlayer({
                                targetPlayer: row.player,
                                sellingClub: row.club,
                                sellingLeagueId: row.leagueId,
                                feeM: row.askingPriceM,
                                skipHijackCheck: true,
                              })
                            }
                            className={`px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                              disabled
                                ? 'btn-ghost opacity-45 cursor-not-allowed'
                                : 'btn-ghost border-emerald-500/45 text-emerald-200 hover:bg-emerald-500/15'
                            }`}
                          >
                            €{row.askingPriceM}M 영입
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {/* 4. Free Agent Pool (Released / Surplus FA players) */}
            {freeAgentPool.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title text-sm font-extrabold text-slate-200">
                    자유계약(FA) 풀 ({freeAgentPool.length}명)
                  </h3>
                  <span className="text-[11px] text-slate-400 break-keep">
                    방출·계약 만료·잉여 정리로 등록된 무소속 실존 선수 (€0 즉시 합류)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {freeAgentPool.slice(0, 12).map((fa) => {
                    const disabled = gate.totalCount >= FLUID_MAX_SQUAD_SIZE;
                    return (
                      <div
                        key={fa.id}
                        className="rounded-lg border border-line bg-canvas p-2.5 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => setInspectedPlayer(fa)}
                          className="min-w-0 text-left hover:underline cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                              {fa.position} {fa.ovr}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {formatPlayerRecordName(fa)}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            자유계약 · {getPlayerAge(fa)}세
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            cashSignFreeAgent({
                              playerId: fa.id,
                              feeM: 0,
                              emergencyFree: gate.totalCount < gate.minRequired,
                            })
                          }
                          className="btn-ghost border-emerald-500/40 text-emerald-200 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 disabled:opacity-40"
                        >
                          €0 영입
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ─────────── TAB 2: ALL 95 CLUBS EXPLORER ─────────── */}
        {activeTab === 'explore' && (
          <div className="space-y-3.5">
            {/* Filter Controls */}
            <div className="rounded-lg border border-line bg-canvas p-3 space-y-2.5">
              {/* League Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {LEAGUE_FILTER_LIST.map((lg) => (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => {
                      setLeagueFilter(lg.id);
                      setClubFilterId('ALL');
                      setExplorePage(1);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      leagueFilter === lg.id
                        ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200'
                        : 'border-line bg-panel text-slate-300 hover:bg-hover'
                    }`}
                  >
                    {lg.label}
                  </button>
                ))}
              </div>

              {/* Club Dropdown + Position + OVR + Budget + Name Search */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <select
                  aria-label="구단 선택"
                  value={clubFilterId}
                  onChange={(e) => {
                    setClubFilterId(e.target.value);
                    setExplorePage(1);
                  }}
                  className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="ALL">
                    전체 구단 ({filteredClubsForDropdown.length}개)
                  </option>
                  {filteredClubsForDropdown.map((c) => (
                    <option key={c.club.id} value={c.club.id}>
                      {c.club.name} ({c.leagueLabel} {c.clubRank}위)
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  {POS_FILTERS.map((pf) => (
                    <button
                      key={pf.id}
                      type="button"
                      onClick={() => {
                        setPosFilter(pf.id);
                        setExplorePage(1);
                      }}
                      className={`flex-1 rounded-md border py-1.5 text-[11px] font-bold whitespace-nowrap ${
                        posFilter === pf.id
                          ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200'
                          : 'border-line bg-panel text-slate-300 hover:bg-hover'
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
                  className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="ALL">OVR 전체</option>
                  <option value="75">OVR 75+</option>
                  <option value="80">OVR 80+</option>
                  <option value="84">OVR 84+ (핵심)</option>
                  <option value="87">OVR 87+ (월드클래스)</option>
                </select>

                <select
                  aria-label="예산 필터"
                  value={budgetFilter}
                  onChange={(e) => {
                    setBudgetFilter(e.target.value as BudgetFilter);
                    setExplorePage(1);
                  }}
                  className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="ALL">가격 전체</option>
                  <option value="AFFORDABLE">내 예산 이내 (€{availableCashM}M)</option>
                  <option value="30">€30M 이하</option>
                  <option value="60">€60M 이하</option>
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setExplorePage(1);
                    }}
                    placeholder="선수/구단 이름 검색..."
                    className="w-full rounded-md border border-line bg-panel pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  검색 결과{' '}
                  <strong className="text-slate-200 tabular-nums">
                    {explorerRows.length}명
                  </strong>
                  {isWinter
                    ? ' · 겨울 직접 영입 프리미엄(+15~25%) 적용 · OVR 84+ 하이재킹 주의'
                    : ' · 여름 오프시즌 정가 적용 (프리미엄 0%)'}
                </span>
                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setExplorePage((p) => Math.max(1, p - 1))}
                      className="btn-ghost px-2 py-1 text-[11px] disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="tabular-nums font-bold text-slate-200">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setExplorePage((p) => Math.min(totalPages, p + 1))
                      }
                      className="btn-ghost px-2 py-1 text-[11px] disabled:opacity-40"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Player List */}
            {pagedExplorerRows.length === 0 ? (
              <div className="empty-state py-8 text-xs text-slate-400">
                조건에 맞는 선수가 없습니다. 필터를 조정해보세요.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {pagedExplorerRows.map((row) => {
                  const canAfford = availableCashM >= row.askingPriceM;
                  const disabled =
                    row.isSoleGk ||
                    row.isRetiring ||
                    !canBuyMoreWinter ||
                    !canAfford ||
                    gate.totalCount >= FLUID_MAX_SQUAD_SIZE;

                  return (
                    <div
                      key={`${row.club.id}-${row.player.id}`}
                      className="rounded-lg border border-line bg-raised px-3 py-2.5 flex items-center justify-between gap-2.5 hover:border-line-strong transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10.5px] font-black text-emerald-300 tabular-nums shrink-0">
                            {row.player.position} {row.player.ovr}
                          </span>
                          <CountryFlagSvg
                            code={row.player.nationalityCode}
                            className="w-3.5 h-2.5 shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => setInspectedPlayer(row.player)}
                            className="text-xs sm:text-[13px] font-extrabold text-white truncate hover:underline cursor-pointer"
                          >
                            {formatPlayerRecordName(row.player)}
                          </button>
                          {renderManagerFitTag(row.player)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                          <span className="truncate">
                            {row.club.name} · {row.leagueLabel} {row.clubRank}위
                          </span>
                          <span className="tabular-nums">{getPlayerAge(row.player)}세</span>
                          {row.premiumPct > 0 ? (
                            <span className="text-amber-300/90 tabular-nums whitespace-nowrap">
                              겨울 +{row.premiumPct}%
                            </span>
                          ) : (
                            <span className="text-emerald-300/80 whitespace-nowrap">
                              여름 정가
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-xs font-black text-white">
                            €{row.askingPriceM}M
                          </div>
                          {row.premiumPct > 0 && (
                            <div className="text-[10px] text-slate-500">
                              시장가 €{row.marketValueM}M
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            cashBuyPlayer({
                              targetPlayer: row.player,
                              sellingClub: row.club,
                              sellingLeagueId: row.leagueId,
                              feeM: row.askingPriceM,
                            })
                          }
                          className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                            row.isSoleGk || row.isRetiring
                              ? 'btn-ghost opacity-45 cursor-not-allowed'
                              : disabled
                                ? 'btn-ghost opacity-45 cursor-not-allowed'
                                : 'btn-primary'
                          }`}
                        >
                          {row.isSoleGk ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              유일 GK
                            </span>
                          ) : row.isRetiring ? (
                            '은퇴 예정'
                          ) : !ffpPolicy.cashBuyAllowed && isWinter ? (
                            'FFP 제한'
                          ) : !canAfford ? (
                            '예산 부족'
                          ) : (
                            '현금 영입'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ─────────── TAB 3: SELL & INCOMING BIG-CLUB OFFERS ─────────── */}
        {activeTab === 'sell' && (
          <div className="space-y-5">
            {/* Big-Club Surprise Mega Offer (Winter) */}
            {pendingMegaOffer && (
              <section className="rounded-lg border border-amber-400/50 bg-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                    <h3 className="text-sm font-extrabold text-amber-200 break-keep">
                      {pendingMegaOffer.headline}
                    </h3>
                  </div>
                  <span className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-200 tabular-nums whitespace-nowrap">
                    +{pendingMegaOffer.premiumPct}% 프리미엄
                  </span>
                </div>

                <p className="text-xs text-slate-200 break-keep">
                  {pendingMegaOffer.pitch}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-panel px-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <JerseySvg
                      primaryColor={pendingMegaOffer.buyingClub.primaryColor}
                      secondaryColor={pendingMegaOffer.buyingClub.secondaryColor}
                      pattern={pendingMegaOffer.buyingClub.pattern}
                      className="w-7 h-7 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {pendingMegaOffer.player.name} ({pendingMegaOffer.player.position}{' '}
                        {pendingMegaOffer.player.ovr}) → {pendingMegaOffer.buyingClub.name}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        시장가 €{pendingMegaOffer.marketValueM}M → 제시액{' '}
                        <strong className="text-amber-300">
                          €{pendingMegaOffer.offerCashM}M
                        </strong>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => cashDecideMegaOffer('rejected')}
                      className="btn-ghost px-3 py-1.5 text-xs whitespace-nowrap"
                    >
                      거절
                    </button>
                    <button
                      type="button"
                      disabled={gate.totalCount <= FLUID_MIN_SQUAD_SIZE}
                      onClick={() => cashDecideMegaOffer('accepted')}
                      className="btn-primary px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
                    >
                      수락 (+€{pendingMegaOffer.offerCashM}M)
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Summer Big-Club Bids */}
            {pendingSummerBids.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="hud-title text-sm font-extrabold text-amber-200">
                  빅클럽 현금 영입 제안 ({pendingSummerBids.length}건)
                </h3>
                <div className="space-y-2">
                  {pendingSummerBids.map((bid) => (
                    <div
                      key={bid.id}
                      className="rounded-lg border border-amber-500/35 bg-raised p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white">
                          {bid.buyingClub.name} → {bid.player.name} ({bid.player.position}{' '}
                          {bid.player.ovr})
                        </div>
                        <div className="text-[11px] text-slate-400 break-keep">
                          {bid.pitch} (제시액 €{bid.offerCashM}M)
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => offseasonDecideBigClubBid(bid.id, 'rejected')}
                          className="btn-ghost px-3 py-1.5 text-xs whitespace-nowrap"
                        >
                          거절
                        </button>
                        <button
                          type="button"
                          disabled={gate.totalCount <= FLUID_MIN_SQUAD_SIZE}
                          onClick={() => offseasonDecideBigClubBid(bid.id, 'accepted')}
                          className="btn-primary px-3 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
                        >
                          수락 (+€{bid.offerCashM}M)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* User Squad Cash Sale & Release to FA */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="hud-title text-sm font-extrabold text-slate-100">
                  내 스쿼드 현금 매각 & 자유계약 방출 ({squadEntries.length}명)
                </h3>
                <span className="text-[11px] text-slate-400 break-keep">
                  선수 선택 시 즉시 현금 오퍼(1~2건) 확인 · 방출 시 자유계약(FA) 풀 이동 (유일 GK·임대 잠금)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {squadEntries.map(({ player, role }) => {
                  const guard = canReleaseOrSellFromUserSquad(
                    state.starters,
                    state.bench,
                    player.id,
                  );
                  const isSoleGk = isSoleClubGoalkeeper(userSquadPlayers, player.id);
                  const isSelected = selectedSellPlayerId === player.id;
                  const marketValueM = computePlayerMarketValueM(player);
                  const st = season.allPlayerStats?.[player.id];

                  return (
                    <div
                      key={player.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        isSelected
                          ? 'border-emerald-400/60 bg-hover/50'
                          : 'border-line bg-raised'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                              {player.position} {player.ovr}
                            </span>
                            <span className="rounded border border-line bg-panel px-1.5 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap">
                              {role}
                            </span>
                            {player.isLoanedIn && (
                              <span className="rounded border border-sky-400/50 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200 whitespace-nowrap">
                                임대
                              </span>
                            )}
                            {isSoleGk && (
                              <span className="rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                                🔒 유일 GK
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setInspectedPlayer(player)}
                              className="text-xs font-extrabold text-white truncate hover:underline cursor-pointer"
                            >
                              {formatPlayerRecordName(player)}
                            </button>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                            <span>추정가 €{marketValueM}M</span>
                            <span>{getPlayerAge(player)}세</span>
                            {st && st.appearances > 0 && (
                              <span>
                                {st.appearances}경기 · 평점 {st.avgRating.toFixed(2)}
                                {st.goals > 0 ? ` · ${st.goals}골` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!guard.allowed}
                          onClick={() => {
                            setConfirmReleaseId(null);
                            setSelectedSellPlayerId((prev) =>
                              prev === player.id ? null : player.id,
                            );
                          }}
                          className={`px-3 py-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 ${
                            !guard.allowed
                              ? 'btn-ghost opacity-40 cursor-not-allowed'
                              : isSelected
                                ? 'btn-primary'
                                : 'btn-ghost border-line-strong text-slate-200'
                          }`}
                        >
                          {player.isLoanedIn
                            ? '매각 불가'
                            : isSoleGk
                              ? '유일 GK'
                              : isSelected
                                ? '닫기'
                                : '매각 / 방출'}
                        </button>
                      </div>

                      {/* Expanded Instant Offers + Release Panel */}
                      {isSelected && guard.allowed && (
                        <div className="mt-3 pt-3 border-t border-line space-y-2.5">
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                              <TrendingUp className="w-3.5 h-3.5" />
                              즉시 수신 현금 오퍼 ({selectedSellOffers.length}건)
                            </div>
                            {selectedSellOffers.map((offer) => (
                              <div
                                key={offer.id}
                                className="rounded-md border border-line bg-panel px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-white">
                                    {offer.buyingClub.name}{' '}
                                    <span className="text-[10.5px] font-normal text-slate-400">
                                      ({offer.leagueLabel})
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] text-slate-400 break-keep">
                                    {offer.pitch} (시장가 대비{' '}
                                    {offer.deltaPct >= 0
                                      ? `+${offer.deltaPct}%`
                                      : `${offer.deltaPct}%`}
                                    )
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    cashSellPlayer({
                                      playerId: player.id,
                                      buyingClub: offer.buyingClub,
                                      buyingLeagueId: offer.buyingLeagueId,
                                      cashM: offer.offerCashM,
                                    });
                                    setSelectedSellPlayerId(null);
                                  }}
                                  className="btn-primary px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                                >
                                  +€{offer.offerCashM}M 매각
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            {confirmReleaseId === player.id ? (
                              <div className="flex flex-wrap items-center gap-2 w-full justify-between rounded-md border border-rose-500/40 bg-rose-950/30 px-2.5 py-2">
                                <span className="text-[11px] text-rose-200 font-semibold break-keep">
                                  정말 방출하시겠습니까? 자유계약(FA) 풀에 등록됩니다.
                                </span>
                                <div className="flex items-center gap-1.5 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmReleaseId(null)}
                                    className="btn-ghost px-2.5 py-1 text-[11px]"
                                  >
                                    취소
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      cashReleasePlayer(player.id);
                                      setConfirmReleaseId(null);
                                      setSelectedSellPlayerId(null);
                                    }}
                                    className="rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-extrabold text-white whitespace-nowrap"
                                  >
                                    방출 확정
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmReleaseId(player.id)}
                                className="btn-ghost border-rose-500/35 text-rose-300 hover:bg-rose-500/15 px-2.5 py-1 text-[11px] inline-flex items-center gap-1 ml-auto whitespace-nowrap"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                자유계약(FA) 방출 (€0)
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* ═══════════ RIVAL HIJACKING SHOWDOWN OVERLAY ═══════════ */}
      {pendingHijack && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(4,7,12,0.82)] p-4">
          <div className="modal-panel w-full max-w-md border-amber-400/50 bg-panel p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-6 w-1 rounded-sm bg-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-amber-200 break-keep">
                  {pendingHijack.headline}
                </h3>
                <p className="mt-1 text-xs text-slate-300 break-keep">
                  {pendingHijack.detail}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-400">영입 대상</span>
                <span className="font-extrabold text-white">
                  {pendingHijack.targetPlayer.name} ({pendingHijack.targetPlayer.position}{' '}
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
              <div className="flex justify-between pt-1.5 border-t border-line">
                <span className="text-slate-300 font-bold">총 영입 비용 / 보유 예산</span>
                <span className="font-black text-emerald-300">
                  €{pendingHijack.originalCashOfferM + pendingHijack.matchCashRequiredM}M / €
                  {availableCashM}M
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
                className="btn-ghost px-3.5 py-2 text-xs whitespace-nowrap"
              >
                포기
              </button>
              <button
                type="button"
                disabled={
                  availableCashM <
                  pendingHijack.originalCashOfferM + pendingHijack.matchCashRequiredM
                }
                onClick={() => {
                  if (isWinter) cashResolveHijack('match');
                  else offseasonResolveHijack(true);
                }}
                className="btn-primary px-4 py-2 text-xs whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                €{pendingHijack.matchCashRequiredM}M 추가 지불하고 영입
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
