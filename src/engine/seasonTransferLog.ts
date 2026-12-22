import type { GameState, SeasonState } from '../types/game';
import type { SeasonTransferLogEntry, SeasonTransferLogKind } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';

/**
 * v12.91 Every player who joined or left the user's club this season, one line each
 * (cash deal, loan, free agent, swap, release). The market state only ever kept swaps, so the
 * season transfer list used to read "0" after a sale or a free signing.
 *
 * Written by comparing the squad before and after a transfer action, so no path can forget to log.
 */

type ActionLike = { type: string; payload?: unknown };

/** Agreed fee is what the news and the market talk about; the club receives 85% of it. */
const SALE_NET_RATIO = 0.85;

const SELL_ACTIONS = new Set([
  'CASH_SELL_PLAYER',
  'CASH_DECIDE_MEGA_OFFER',
  'OFFSEASON_DECIDE_BIG_CLUB_BID',
  'OFFSEASON_SELL_LISTED_PLAYER',
]);

const SWAP_ACTIONS = new Set([
  'TRADE_SUBMIT_PACKAGE',
  'TRADE_ACCEPT_INCOMING',
  'TRANSFER_SUBMIT_OFFER',
  'TRANSFER_RESOLVE_HIJACK',
  'OFFSEASON_ATTEMPT_SUMMER_TRADE',
]);

/** Turning a renewal down is not a release: his contract ran out. */
const EXPIRY_ACTIONS = new Set(['OFFSEASON_DECIDE_CLASSIC', 'OFFSEASON_DECIDE_EXPIRING_CONTRACT']);

const OTHER_ACTIONS = new Set([
  'CASH_BUY_PLAYER',
  'CASH_LOAN_PLAYER',
  'CASH_SIGN_FREE_AGENT',
  'CASH_RELEASE_PLAYER',
  'CASH_RESOLVE_HIJACK',
  'SIGN_ALWAYS_FA_PLAYER',
  'CALL_UP_ACADEMY_YOUTH',
  'OFFSEASON_DECIDE_CLASSIC',
  'OFFSEASON_DECIDE_EXPIRING_CONTRACT',
  'OFFSEASON_DECIDE_YOUTH',
  'OFFSEASON_SIGN_BOSMAN',
  'OFFSEASON_TRIGGER_BUYOUT',
  'OFFSEASON_ATTEMPT_CASH_SIGNING',
  'OFFSEASON_RESOLVE_HIJACK',
  'OFFSEASON_EMERGENCY_FILL',
]);

function squadOf(state: Pick<GameState, 'starters' | 'bench'>): Player[] {
  return [...(state.starters ?? []), ...(state.bench ?? [])].filter(
    (p): p is Player => p !== null && p !== undefined,
  );
}

function clubNameHolding(state: GameState, playerId: string): string | undefined {
  const season = state.season;
  if (!season) return undefined;
  for (const club of season.clubs) {
    if (!club.isUser && season.aiRosters?.[club.id]?.some((p) => p.id === playerId)) return club.name;
  }
  for (const bg of Object.values(season.otherLeagues ?? {})) {
    for (const club of bg?.clubs ?? []) {
      if (bg?.aiRosters?.[club.id]?.some((p) => p.id === playerId)) return club.name;
    }
  }
  return state.storyMode?.transferPoolClubs?.find((e) => e.roster.some((p) => p.id === playerId))
    ?.club.name;
}

/** Fee and buyer of a sale, read from the deal the action refers to. */
function saleTerms(prev: GameState, action: ActionLike): { clubName?: string; feeM?: number } {
  const payload = (action.payload ?? {}) as {
    buyingClub?: Club;
    cashM?: number;
    offerCashM?: number;
    bidId?: string;
  };
  if (action.type === 'CASH_DECIDE_MEGA_OFFER') {
    const mega = prev.season?.transferMarket.winterMegaOffer;
    return { clubName: mega?.buyingClub.name, feeM: mega?.offerCashM };
  }
  if (action.type === 'OFFSEASON_DECIDE_BIG_CLUB_BID') {
    const bid = prev.dynasty?.offseason?.bigClubBids.find((b) => b.id === payload.bidId);
    return { clubName: bid?.buyingClub.name, feeM: bid?.offerCashM };
  }
  return { clubName: payload.buyingClub?.name, feeM: payload.cashM ?? payload.offerCashM };
}

function signingKind(player: Player, isSwap: boolean): SeasonTransferLogKind {
  if (isSwap) return 'swap';
  if (player.isLoanedIn) return 'loan';
  if (player.acquiredVia === 'fa' || player.acquiredVia === 'bosman') return 'free';
  return 'buy';
}

/**
 * Appends the deals of one action to `season.transferLog`.
 * `cashAfterM` is the transfer cash right after the deal, before sponsor or debt settlements.
 */
export function recordSeasonTransfers(
  prev: GameState,
  next: GameState,
  action: ActionLike,
  cashAfterM?: number,
): GameState {
  if (!prev.season || !next.season || prev === next) return next;
  const isSell = SELL_ACTIONS.has(action.type);
  const isSwap =
    SWAP_ACTIONS.has(action.type) ||
    (action.type === 'OFFSEASON_RESOLVE_HIJACK' &&
      Boolean(prev.dynasty?.offseason?.pendingHijack?.userSentPlayerIds?.length) &&
      !prev.dynasty?.offseason?.pendingHijack?.releaseUserPlayerId);
  if (!isSell && !isSwap && !OTHER_ACTIONS.has(action.type)) return next;

  const before = squadOf(prev);
  const after = squadOf(next);
  const beforeIds = new Set(before.map((p) => p.id));
  const afterIds = new Set(after.map((p) => p.id));
  const academyIds = new Set((prev.season.academyYouth ?? []).map((p) => p.id));
  const joined = after.filter(
    (p) => !beforeIds.has(p.id) && !academyIds.has(p.id) && !(p.isHomegrownYouth || p.isYouthAcademy),
  );
  const left = before.filter((p) => !afterIds.has(p.id));
  if (joined.length === 0 && left.length === 0) return next;

  const inOffseason = next.phase === 'offseason';
  const seasonNumber = inOffseason
    ? next.dynasty?.offseason?.targetSeasonNumber ?? (next.season.seasonNumber ?? 1) + 1
    : next.season.seasonNumber ?? 1;
  const base = { seasonNumber, round: inOffseason ? 0 : next.season.currentRound };
  const cashBefore = prev.season.budgetState?.transferCashM ?? 0;
  const cashNow = cashAfterM ?? next.season.budgetState?.transferCashM ?? 0;
  const paidM = Math.max(0, cashBefore - cashNow);
  const receivedM = Math.max(0, cashNow - cashBefore);
  const ownClub = next.userClub.name;
  const sale = isSell ? saleTerms(prev, action) : {};
  const swapClub = isSwap ? left.map((p) => clubNameHolding(next, p.id)).find(Boolean) : undefined;

  const entries: SeasonTransferLogEntry[] = [];
  joined.forEach((p, idx) => {
    const kind = signingKind(p, isSwap);
    const from = p.loanOriginClubName ?? [...(p.formerClubs ?? [])].reverse().find((c) => c !== ownClub);
    entries.push({
      ...base,
      direction: 'in',
      kind,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      ovr: p.ovr,
      ...(kind !== 'free' && (from ?? swapClub) ? { clubName: from ?? swapClub } : {}),
      ...(idx === 0 && paidM > 0 ? { feeM: paidM } : {}),
    });
  });
  left.forEach((p, idx) => {
    const kind: SeasonTransferLogKind = isSell
      ? 'sell'
      : isSwap
        ? 'swap'
        : EXPIRY_ACTIONS.has(action.type)
          ? 'expire'
          : 'release';
    // the reducer caps an edited fee, so the stated fee counts only when it matches the cash received
    const stated = Math.round(sale.feeM ?? 0);
    const feeM =
      isSell && idx === 0
        ? Math.abs(stated * SALE_NET_RATIO - receivedM) <= 1
          ? stated
          : Math.round(receivedM / SALE_NET_RATIO)
        : 0;
    const clubName = isSell ? sale.clubName : clubNameHolding(next, p.id);
    entries.push({
      ...base,
      direction: 'out',
      kind,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      ovr: p.ovr,
      ...(clubName ? { clubName } : {}),
      ...(feeM > 0 ? { feeM } : {}),
    });
  });
  return {
    ...next,
    season: { ...next.season, transferLog: [...(next.season.transferLog ?? []), ...entries] },
  };
}

/** Summer deals belong to the season they prepare, so they open that season's list. */
export function carryTransferLogToSeason(
  log: readonly SeasonTransferLogEntry[] | undefined,
  seasonNumber: number,
): SeasonTransferLogEntry[] {
  return (log ?? []).filter((e) => e.seasonNumber === seasonNumber);
}

/**
 * The list the transfer tab shows. Saves made before the log existed are completed from what they do
 * keep: swaps, loans, big sales in the news cues, core departures and how each squad player arrived.
 */
export function getSeasonTransferLog(params: {
  season: SeasonState;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  userClubName: string;
}): SeasonTransferLogEntry[] {
  const { season, starters, bench, userClubName } = params;
  const seasonNumber = season.seasonNumber ?? 1;
  const out = (season.transferLog ?? []).filter((e) => e.seasonNumber === seasonNumber);
  const seen = new Set(out.map((e) => `${e.direction}:${e.playerId}`));
  const add = (e: Omit<SeasonTransferLogEntry, 'seasonNumber'>) => {
    const key = `${e.direction}:${e.playerId}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ seasonNumber, ...e });
  };
  const who = (p: Player) => ({
    playerId: p.id,
    playerName: p.name,
    position: p.position,
    ovr: p.ovr,
  });

  for (const t of season.transferMarket?.tradeHistory ?? []) {
    const deal = { round: t.round, kind: 'swap' as const, clubName: t.partnerClubName };
    t.receivedPlayers.forEach((p, idx) =>
      add({ ...deal, ...who(p), direction: 'in', ...(idx === 0 && t.cashOfferM ? { feeM: t.cashOfferM } : {}) }),
    );
    t.sentPlayers.forEach((p) => add({ ...deal, ...who(p), direction: 'out' }));
  }
  for (const h of season.transferMarket?.history ?? []) {
    if (h.inPlayer) add({ ...who(h.inPlayer), round: h.round, direction: 'in', kind: 'swap' });
    if (h.outPlayer) add({ ...who(h.outPlayer), round: h.round, direction: 'out', kind: 'swap' });
  }
  const squad = [...starters, ...bench].filter((p): p is Player => Boolean(p));
  for (const loan of season.loanedIn ?? []) {
    const p = squad.find((s) => s.id === loan.playerId);
    if (!p) continue;
    add({ ...who(p), round: loan.loanedRound, direction: 'in', kind: 'loan', clubName: loan.originClubName, feeM: loan.loanFeeM });
  }
  for (const cue of season.recentMarketNewsCues ?? []) {
    if (cue.kind !== 'big_cash_sale' || squad.some((p) => p.id === cue.playerId)) continue;
    add({
      playerId: cue.playerId,
      playerName: cue.playerName,
      position: cue.position,
      ovr: cue.ovr,
      round: cue.round,
      direction: 'out',
      kind: 'sell',
      ...(cue.clubName ? { clubName: cue.clubName } : {}),
      ...(cue.feeM ? { feeM: cue.feeM } : {}),
    });
  }
  for (const d of season.departedCorePlayers ?? []) {
    if (squad.some((p) => p.id === d.playerId)) continue;
    add({
      playerId: d.playerId,
      playerName: d.name,
      position: d.position,
      ovr: d.ovr,
      round: d.round,
      direction: 'out',
      kind: d.departureKind === 'big_club_sale' ? 'sell' : d.departureKind === 'trade' ? 'swap' : d.departureKind === 'fa_release' ? 'expire' : 'release',
    });
  }
  for (const p of squad) {
    if (p.acquiredSeasonNumber !== seasonNumber || !p.acquiredVia) continue;
    if (p.acquiredVia === 'draft' || p.acquiredVia === 'youth' || p.isHomegrownYouth) continue;
    const kind = signingKind(p, false);
    const from = [...(p.formerClubs ?? [])].reverse().find((c) => c !== userClubName);
    // the round was never saved for these, so the row shows none
    add({ ...who(p), round: -1, direction: 'in', kind, ...(kind !== 'free' && from ? { clubName: from } : {}) });
  }
  const order = (e: SeasonTransferLogEntry) => (e.round < 0 ? Number.MAX_SAFE_INTEGER : e.round);
  return out
    .map((e, i) => ({ e, i }))
    .sort((a, b) => order(a.e) - order(b.e) || a.i - b.i)
    .map((x) => x.e);
}

const KIND_LABEL: Record<SeasonTransferLogKind, string> = {
  buy: '영입',
  loan: '임대',
  free: 'FA 영입',
  swap: '교환',
  sell: '매각',
  release: '방출',
  expire: '계약 만료',
};

export function transferLogKindLabel(entry: SeasonTransferLogEntry): string {
  return KIND_LABEL[entry.kind];
}

export function transferLogTimeLabel(entry: SeasonTransferLogEntry): string {
  if (entry.round < 0) return '';
  return entry.round === 0 ? '개막 전' : `${entry.round}R`;
}
