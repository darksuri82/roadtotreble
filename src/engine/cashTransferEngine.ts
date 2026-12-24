import type { PendingTransferHijack } from '../types/dynasty';
import { FORMATIONS } from '../data/formations';
import type {
  FormationId,
  OtherLeagueSeasonState,
  SeasonState,
  TransferTargetPlayer,
  WinterBargainTarget,
  WinterLoanTarget,
  WinterMegaOffer,
  WinterSellOffer,
} from '../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../types/league';
import { LEAGUE_LABELS, type Player, type Position, type SubPosition } from '../types/player';
import type { StoryModeRuntimeState } from '../types/storyMode';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { getLineForSubPosition } from './positionEngine';
import { isSoleClubGoalkeeper } from './rosterIntegrity';
import {
  computePlayerMarketValueM,
  computeResaleValuationM,
  computeSaleNetProceeds,
  evaluateTransferTarget,
  SHORT_TERM_FA_BARGAIN_DEPRECIATION_PCT,
  SHORT_TERM_TRANSFER_DEPRECIATION_PCT,
  TRANSFER_SALE_COMMISSION_PCT,
  TRANSFER_SALE_COMMISSION_RATE,
  type ResaleValuationResult,
  type SaleProceedsBreakdown,
} from './transferEngine';
import { getQuarantinedUserDepartedIds } from './userDepartureEngine';
import { josa } from '../utils/josa';
import { formatDecimal1 } from '../utils/numberFormat';

export {
  computeResaleValuationM,
  computeSaleNetProceeds,
  SHORT_TERM_FA_BARGAIN_DEPRECIATION_PCT,
  SHORT_TERM_TRANSFER_DEPRECIATION_PCT,
  TRANSFER_SALE_COMMISSION_PCT,
  TRANSFER_SALE_COMMISSION_RATE,
  type ResaleValuationResult,
  type SaleProceedsBreakdown,
};

export interface ExplorableClubEntry {
  club: Club;
  leagueId: LeagueId;
  leagueLabel: string;
  clubRank: number;
  leagueSize: number;
  roster: Player[];
}

export interface DirectBuyPricing {
  marketValueM: number;
  premiumPct: number; // 0 in summer, 15..25 in winter
  askingPriceM: number;
}

const POSITION_KO: Record<Position, string> = {
  GK: '골키퍼',
  DF: '수비진',
  MF: '미드필더진',
  FW: '공격진',
};

/** 선수 한 명을 가리킬 때 (수비진 → 수비수) */
const POSITION_PLAYER_KO: Record<Position, string> = {
  GK: '골키퍼',
  DF: '수비수',
  MF: '미드필더',
  FW: '공격수',
};

const BARGAIN_REASONS: readonly string[] = [
  '못 뛰어서 불만 · 방출 명단에 오름',
  '전술이 안 맞음 · 이적 요청',
  '계약 만료 직전 · 싸게 처분',
  '감독과 갈등 · 겨울 이적 허용',
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededUnit(seedKey: string): number {
  return (hashSeed(seedKey) % 10000) / 10000;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Returns every non-user club across all 5 European leagues (95 clubs in standard play)
 * or domestic + era foreign clubs in Story Mode, paired with live rosters and current ranks.
 */
export function getAllExplorableWorldClubs(
  season: SeasonState,
  storyMode?: StoryModeRuntimeState | null,
): ExplorableClubEntry[] {
  const entries: ExplorableClubEntry[] = [];
  const seenClubIds = new Set<string>();

  const userLeagueRankById = new Map<string, number>();
  (season.standings ?? []).forEach((row, idx) => {
    userLeagueRankById.set(row.teamId, idx + 1);
  });
  const userLeagueSize = Math.max(1, season.clubs.length);

  for (const club of season.clubs ?? []) {
    if (club.isUser || club.id === USER_CLUB_ID) continue;
    const roster = season.aiRosters?.[club.id] ?? [];
    if (roster.length === 0) continue;
    seenClubIds.add(club.id);
    entries.push({
      club,
      leagueId: season.leagueId,
      leagueLabel: LEAGUE_LABELS[season.leagueId],
      clubRank: userLeagueRankById.get(club.id) ?? Math.ceil(userLeagueSize / 2),
      leagueSize: userLeagueSize,
      roster,
    });
  }

  if (storyMode?.transferPoolClubs) {
    for (const poolEntry of storyMode.transferPoolClubs) {
      if (seenClubIds.has(poolEntry.club.id) || poolEntry.roster.length === 0) continue;
      seenClubIds.add(poolEntry.club.id);
      entries.push({
        club: poolEntry.club,
        leagueId: poolEntry.leagueId,
        leagueLabel: LEAGUE_LABELS[poolEntry.leagueId],
        clubRank: 3,
        leagueSize: poolEntry.leagueId === 'bundesliga' ? 18 : 20,
        roster: poolEntry.roster,
      });
    }
    return entries;
  }

  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {}) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg?.aiRosters) continue;
    const rankById = new Map<string, number>();
    (bg.standings ?? []).forEach((row, idx) => {
      rankById.set(row.teamId, idx + 1);
    });
    const leagueSize = Math.max(1, bg.clubs.length);
    for (const club of bg.clubs ?? []) {
      if (seenClubIds.has(club.id)) continue;
      const roster = bg.aiRosters[club.id] ?? [];
      if (roster.length === 0) continue;
      seenClubIds.add(club.id);
      entries.push({
        club,
        leagueId: lid,
        leagueLabel: LEAGUE_LABELS[lid],
        clubRank: rankById.get(club.id) ?? Math.ceil(leagueSize / 2),
        leagueSize,
        roster,
      });
    }
  }

  return entries;
}

/**
 * Computes direct cash purchase price from another club:
 * - Summer Offseason: regular market value (0% premium), less the discount of an announced bargain
 * - Winter Window: +15~25% mid-season premium
 */
export function computeClubDirectBuyPriceM(params: {
  player: Player;
  clubRank: number;
  leagueSize: number;
  isWinter: boolean;
  isStarter?: boolean;
  /** v12.91.0: summer only — `summerBargains` */
  summerDiscountPct?: number;
}): DirectBuyPricing {
  const { player, clubRank, leagueSize, isWinter, isStarter = true, summerDiscountPct = 0 } = params;
  const marketValueM = computePlayerMarketValueM(player);
  if (!isWinter) {
    return {
      marketValueM,
      premiumPct: summerDiscountPct > 0 ? -summerDiscountPct : 0,
      askingPriceM: Math.max(1, Math.round(marketValueM * (1 - summerDiscountPct / 100))),
    };
  }

  // Winter mid-season premium strictly in [15, 25]
  let pct = 15;
  if (isStarter) pct += 3;
  if (player.ovr >= 86) pct += 4;
  else if (player.ovr >= 83) pct += 2;
  if (clubRank <= 4) pct += 3;
  else if (clubRank <= Math.ceil(leagueSize / 2)) pct += 1;

  const premiumPct = clamp(pct, 15, 25);
  const askingPriceM = Math.max(
    marketValueM + 1,
    Math.round(marketValueM * (1 + premiumPct / 100)),
  );
  return { marketValueM, premiumPct, askingPriceM };
}

export interface SquadNeed {
  slot: SubPosition;
  position: Position;
  /** the weakest starter in that spot; null = nobody stands there */
  starterOvr: number | null;
}

/**
 * v12.91.0: the spots worth buying for, worked out from the eleven on the pitch. Every empty spot comes first,
 * then the weakest ones. It used to compare whole lines (DF, FW), so an empty RB got no right-back and an 89 LW
 * was called weak. The text averages the starters only, to one decimal, like the mid-season review.
 */
export function detectWeakSquadPositions(
  starters: readonly (Player | null)[],
  formationId?: FormationId,
): { needs: SquadNeed[]; summary: string } {
  const slots = formationId ? FORMATIONS[formationId]?.slots : undefined;
  const bySlot = new Map<SubPosition, SquadNeed>();
  starters.forEach((p, idx) => {
    const slot = slots ? slots[idx]?.subPosition : p?.mainPositions[0];
    if (!slot) return;
    const starterOvr = p?.ovr ?? null;
    const prev = bySlot.get(slot);
    if (prev && (prev.starterOvr === null || (starterOvr !== null && starterOvr >= prev.starterOvr))) return;
    bySlot.set(slot, { slot, position: getLineForSubPosition(slot), starterOvr });
  });
  const all = [...bySlot.values()].sort((a, b) => (a.starterOvr ?? 0) - (b.starterOvr ?? 0));
  const empty = all.filter((n) => n.starterOvr === null);
  const needs = all.slice(0, Math.max(5, empty.length));

  if (empty.length > 0) {
    return { needs, summary: `${empty.map((n) => n.slot).join('·')} 빈자리` };
  }
  const lines = (['GK', 'DF', 'MF', 'FW'] as Position[])
    .map((pos) => {
      const list = starters.filter((p): p is Player => p !== null && p.position === pos);
      return { pos, count: list.length, avg: list.reduce((acc, p) => acc + p.ovr, 0) / Math.max(1, list.length) };
    })
    .filter((line) => line.count > 0)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 2);
  const summary = lines
    .map((x) => `${POSITION_KO[x.pos]}(${x.count > 1 ? `평균 ${formatDecimal1(x.avg)}` : x.avg})`)
    .join(' · ');
  return { needs, summary: summary ? `${summary} 보강 필요` : '' };
}

/**
 * Picks up to `limit` players for those spots, one spot after another so each gets its share, one per club.
 * `ranked` is in order of preference. Only players better than the man in the spot are taken; when the squad is
 * already too good for that, the three weakest spots are filled up with the best cover there is.
 */
export function pickTargetsForNeeds<T extends { player: Player; club: Club }>(
  ranked: readonly T[],
  needs: readonly SquadNeed[],
  limit = 6,
): T[] {
  const picked: T[] = [];
  const usedClubs = new Set<string>();
  const first = needs.slice(0, Math.max(3, needs.filter((n) => n.starterOvr === null).length));
  const passes: Array<{ group: readonly SquadNeed[]; betterOnly: boolean }> = [
    { group: first, betterOnly: true },
    { group: needs.slice(first.length), betterOnly: true },
    { group: first, betterOnly: false },
  ];
  for (const { group, betterOnly } of passes) {
    let found = true;
    while (found && picked.length < limit) {
      found = false;
      for (const need of group) {
        if (picked.length >= limit) break;
        const row = ranked.find(
          (r) =>
            !usedClubs.has(r.club.id) &&
            r.player.mainPositions[0] === need.slot &&
            (!betterOnly || need.starterOvr === null || r.player.ovr > need.starterOvr),
        );
        if (!row) continue;
        usedClubs.add(row.club.id);
        picked.push(row);
        found = true;
      }
    }
  }
  return picked;
}

/**
 * Generates all 4 Winter Transfer Market specials in one deterministic pass:
 * 1) 2~3 Dissatisfied/Listed Bargain Stars (20~30% discount, -1/-2 initial morale)
 * 2) 4~6 OVR 82~86 Short-Term 6-Month Loans (12~15% fee clamped to €6~14M)
 * 3) 5~6 Weak-Position Scout Recommended Targets
 * 4) 1 Surprise Big-Club Mega Cash Offer (+25~40% premium) on our top first-half starter
 */
export function generateWinterMarketSpecials(params: {
  season: SeasonState;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  userRank: number;
  formation?: FormationId;
  storyMode?: StoryModeRuntimeState | null;
  rng?: () => number;
}): {
  winterBargainPool: WinterBargainTarget[];
  winterLoanPool: WinterLoanTarget[];
  winterScoutTargets: TransferTargetPlayer[];
  winterMegaOffer: WinterMegaOffer | null;
} {
  const {
    season,
    starters,
    bench,
    userRank,
    formation,
    storyMode = null,
    rng = Math.random,
  } = params;

  const worldClubs = getAllExplorableWorldClubs(season, storyMode);
  const userIds = new Set(
    [...starters, ...bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );
  // v12.89: a player the user just let go is only for sale at his normal price, never as a special
  const usedSpecialPlayerIds = new Set<string>([
    ...userIds,
    ...getQuarantinedUserDepartedIds(season),
  ]);

  // Helper to shuffle deterministically with rng
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // Collect all eligible world players (excluding sole GKs, retiring veterans, and user-owned)
  interface WorldPlayerCandidate {
    player: Player;
    club: Club;
    leagueId: LeagueId;
    clubRank: number;
    leagueSize: number;
    isStarter: boolean;
  }

  const allCandidates: WorldPlayerCandidate[] = [];
  for (const entry of worldClubs) {
    entry.roster.forEach((player, idx) => {
      if (usedSpecialPlayerIds.has(player.id)) return;
      if (isPlayerRetiringLocked(player)) return;
      if (isSoleClubGoalkeeper(entry.roster, player.id)) return;
      allCandidates.push({
        player,
        club: entry.club,
        leagueId: entry.leagueId,
        clubRank: entry.clubRank,
        leagueSize: entry.leagueSize,
        isStarter: idx < 11,
      });
    });
  }

  // ── 1) Dissatisfied / Listed Bargain Stars (2~3 players, 20~30% off, -1/-2 morale) ──
  // Consume pre-seeded winter hints first so 14~18R news rumors match actual winter listings 100%
  const winterHintState =
    season.upcomingTransferHints?.windowType === 'winter'
      ? season.upcomingTransferHints
      : null;
  const seededBargains = winterHintState?.seededBargains ?? [];
  const bargainCount = Math.max(seededBargains.length, rng() < 0.55 ? 3 : 2);
  const winterBargainPool: WinterBargainTarget[] = [];
  const usedBargainClubs = new Set<string>();

  for (const hint of seededBargains) {
    if (winterBargainPool.length >= bargainCount) break;
    const matched = allCandidates.find(
      (c) => c.player.id === hint.playerId && c.club.id === hint.clubId,
    ) ?? allCandidates.find((c) => c.player.id === hint.playerId);
    if (!matched) continue;
    if (usedSpecialPlayerIds.has(matched.player.id)) continue;
    if (usedBargainClubs.has(matched.club.id)) continue;
    usedSpecialPlayerIds.add(matched.player.id);
    usedBargainClubs.add(matched.club.id);

    const marketValueM = computePlayerMarketValueM(matched.player);
    const discountPct = clamp(Math.round(hint.discountPct), 20, 30);
    const askingPriceM = Math.max(
      4,
      Math.round(marketValueM * (1 - discountPct / 100)),
    );
    const initialMoralePenalty: -1 | -2 = discountPct >= 26 ? -2 : -1;
    winterBargainPool.push({
      id: `bargain-r${season.currentRound}-${matched.player.id}`,
      player: matched.player,
      sellingClub: matched.club,
      sellingLeagueId: matched.leagueId,
      marketValueM,
      discountPct,
      askingPriceM,
      initialMoralePenalty,
      bargainReason: hint.bargainReason,
      status: 'available',
    });
  }

  const bargainCandidates = shuffle(
    allCandidates.filter(
      (c) => c.player.ovr >= 80 && c.player.ovr <= 87 && !c.player.isLegend,
    ),
  );
  for (const cand of bargainCandidates) {
    if (winterBargainPool.length >= bargainCount) break;
    if (usedSpecialPlayerIds.has(cand.player.id)) continue;
    if (usedBargainClubs.has(cand.club.id)) continue;
    usedSpecialPlayerIds.add(cand.player.id);
    usedBargainClubs.add(cand.club.id);
    const marketValueM = computePlayerMarketValueM(cand.player);
    const discountPct = 20 + Math.floor(rng() * 11); // 20..30%
    const askingPriceM = Math.max(
      4,
      Math.round(marketValueM * (1 - discountPct / 100)),
    );
    const initialMoralePenalty: -1 | -2 = discountPct >= 26 ? -2 : -1;
    const bargainReason =
      BARGAIN_REASONS[Math.floor(rng() * BARGAIN_REASONS.length)];
    winterBargainPool.push({
      id: `bargain-r${season.currentRound}-${cand.player.id}`,
      player: cand.player,
      sellingClub: cand.club,
      sellingLeagueId: cand.leagueId,
      marketValueM,
      discountPct,
      askingPriceM,
      initialMoralePenalty,
      bargainReason,
      status: 'available',
    });
  }

  // ── 2) 6-Month Short-Term Loan Pool (OVR 82~86 starters, 12~15% fee clamped €6~14M) ──
  const loanCandidates = shuffle(
    allCandidates.filter(
      (c) =>
        !usedSpecialPlayerIds.has(c.player.id) &&
        c.player.ovr >= 82 &&
        c.player.ovr <= 86 &&
        !c.player.isLegend,
    ),
  );
  const winterLoanPool: WinterLoanTarget[] = [];
  const usedLoanClubs = new Set<string>();
  const loanPosCount: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const cand of loanCandidates) {
    if (winterLoanPool.length >= 6) break;
    if (usedLoanClubs.has(cand.club.id)) continue;
    if (loanPosCount[cand.player.position] >= 2) continue;
    usedSpecialPlayerIds.add(cand.player.id);
    usedLoanClubs.add(cand.club.id);
    loanPosCount[cand.player.position] += 1;
    const marketValueM = computePlayerMarketValueM(cand.player);
    const loanPct = 12 + Math.floor(rng() * 4); // 12..15%
    const rawFee = Math.round((marketValueM * loanPct) / 100);
    const loanFeeM = clamp(rawFee, 6, 14);
    winterLoanPool.push({
      id: `loan-r${season.currentRound}-${cand.player.id}`,
      player: cand.player,
      originClub: cand.club,
      originLeagueId: cand.leagueId,
      marketValueM,
      loanPct,
      loanFeeM,
      status: 'available',
    });
  }

  // ── 3) Weak-Position Scout Recommended Targets (5~6 players) ──
  const { needs } = detectWeakSquadPositions(starters, formation);
  const needSlots = new Set(needs.map((n) => n.slot));
  const scoutCandidates = shuffle(
    allCandidates.filter(
      (c) =>
        !usedSpecialPlayerIds.has(c.player.id) &&
        needSlots.has(c.player.mainPositions[0]) &&
        c.player.ovr >= 78 &&
        c.player.ovr <= 88,
    ),
  );
  const winterScoutTargets: TransferTargetPlayer[] = [];
  const userLeagueSize = Math.max(1, season.clubs.length);
  for (const cand of pickTargetsForNeeds(scoutCandidates, needs)) {
    const realStats =
      cand.leagueId === season.leagueId
        ? season.allPlayerStats?.[cand.player.id]
        : season.otherLeagues?.[cand.leagueId]?.playerStats?.[cand.player.id];
    const evaluated = evaluateTransferTarget({
      player: cand.player,
      club: cand.club,
      leagueId: cand.leagueId,
      clubRank: cand.clubRank,
      leagueSize: cand.leagueSize,
      currentRound: season.currentRound,
      totalRounds: season.totalRounds,
      windowIndex: 1,
      userRank,
      userLeagueSize,
      realStats,
    });
    const pricing = computeClubDirectBuyPriceM({
      player: cand.player,
      clubRank: cand.clubRank,
      leagueSize: cand.leagueSize,
      isWinter: true,
      isStarter: cand.isStarter,
    });
    winterScoutTargets.push({
      ...evaluated,
      marketValueM: pricing.askingPriceM,
      isStarter: cand.isStarter,
    });
  }

  // ── 4) Surprise Big-Club Mega Cash Offer (+25~40% premium on top first-half starter) ──
  const winterMegaOffer = generateWinterMegaOffer({
    season,
    starters,
    bench,
    worldClubs,
    rng,
  });

  return {
    winterBargainPool,
    winterLoanPool,
    winterScoutTargets,
    winterMegaOffer,
  };
}

/**
 * Picks our top-performing first-half starter (never sole GK, never loaned-in) and generates
 * a +25~40% premium cash offer from a top European club.
 */
export function generateWinterMegaOffer(params: {
  season: SeasonState;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  worldClubs?: ExplorableClubEntry[];
  rng?: () => number;
}): WinterMegaOffer | null {
  const { season, starters, bench, rng = Math.random } = params;
  const allSquad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const eligibleStarters = starters
    .filter((p): p is Player => p !== null)
    .filter(
      (p) =>
        !p.isLoanedIn &&
        !isPlayerRetiringLocked(p) &&
        !isSoleClubGoalkeeper(allSquad, p.id),
    );
  if (eligibleStarters.length === 0) return null;

  const statsMap: Record<string, PlayerSeasonStats> = season.allPlayerStats ?? {};
  const clubs = params.worldClubs ?? getAllExplorableWorldClubs(season);

  // Honor pre-seeded winter mega offer hint first so 14~18R scout rumors match 100%
  const seededMega =
    season.upcomingTransferHints?.windowType === 'winter'
      ? season.upcomingTransferHints.seededMegaOffer
      : null;

  let chosenPlayer: Player | null = null;
  let chosenBuyer: ExplorableClubEntry | null = null;
  let chosenPremiumPct: number | null = null;

  if (seededMega) {
    const seededStarter = eligibleStarters.find(
      (p) => p.id === seededMega.targetPlayerId,
    );
    const seededClub = clubs.find((e) => e.club.id === seededMega.buyingClubId);
    if (seededStarter && seededClub) {
      chosenPlayer = seededStarter;
      chosenBuyer = seededClub;
      chosenPremiumPct = clamp(Math.round(seededMega.premiumPct), 25, 40);
    }
  }

  if (!chosenPlayer) {
    const scored = eligibleStarters.map((player) => {
      const st = statsMap[player.id];
      const ratingScore =
        st && st.appearances >= 3 ? st.avgRating * 10 : player.ovr * 0.85;
      const outputScore = st
        ? st.goals * 2.2 + st.assists * 1.6 + st.cleanSheets * 1.4
        : 0;
      return {
        player,
        score: ratingScore + outputScore + player.ovr * 0.35,
      };
    });
    scored.sort((a, b) => b.score - a.score);
    chosenPlayer = scored[0]?.player ?? null;
  }
  if (!chosenPlayer) return null;

  if (!chosenBuyer) {
    const bigClubs = clubs
      .filter((e) => (e.club.att + e.club.mid + e.club.def) / 3 >= 80)
      .sort(
        (a, b) =>
          b.club.att + b.club.mid + b.club.def - (a.club.att + a.club.mid + a.club.def),
      );
    const buyerPool = bigClubs.length > 0 ? bigClubs.slice(0, 12) : clubs.slice(0, 8);
    if (buyerPool.length === 0) return null;
    chosenBuyer = buyerPool[Math.floor(rng() * buyerPool.length)];
  }
  if (!chosenBuyer) return null;

  const resaleVal = computeResaleValuationM(chosenPlayer, season.seasonNumber ?? 1);
  const marketValueM = resaleVal.effectiveMarketValueM;
  const premiumPct = chosenPremiumPct ?? 25 + Math.floor(rng() * 16); // 25..40%
  const offerCashM = Math.max(
    marketValueM + 5,
    Math.round(marketValueM * (1 + premiumPct / 100)),
  );
  const st = statsMap[chosenPlayer.id];
  const formSnippet =
    st && st.appearances >= 3
      ? `전반기 ${st.appearances}경기 평점 ${st.avgRating.toFixed(2)}${st.goals > 0 ? ` · ${st.goals}골` : ''}${st.assists > 0 ? ` · ${st.assists}도움` : ''}`
      : `OVR ${chosenPlayer.ovr} 주전`;

  return {
    id: `mega-r${season.currentRound}-${chosenPlayer.id}`,
    player: chosenPlayer,
    buyingClub: chosenBuyer.club,
    buyingLeagueId: chosenBuyer.leagueId,
    marketValueM,
    premiumPct,
    offerCashM,
    headline: `${chosenBuyer.club.name}, ${chosenPlayer.name}에게 시장가보다 ${premiumPct}% 높은 제안`,
    pitch: `${formSnippet}. ${josa(chosenBuyer.club.name, '이/가')} 전액 현금 €${offerCashM}M을 제시했습니다.`,
    status: 'pending',
  };
}

// =============================================================================
// v12.8.0 Transfer Market Realism Engine
//  1) Realistic Selling Demand Engine + OVR 77+ Quick-Sale (-30%) Safety Valve
//  2) Club-to-Club Buying Negotiation, Counter-Offer (+8~20% cap) & Rejection
//  3) Popular-Target Hijacking + Strict Counter-Offer Mutual Exclusion Guard
//  4) Dynamic Franchise Core NFS (Not For Sale) Contextual Locking
// =============================================================================

export const QUICK_SALE_MIN_OVR = 77;
export const QUICK_SALE_DISCOUNT_PCT = 30;
export const COUNTER_OFFER_MIN_MARKUP_PCT = 8;
export const COUNTER_OFFER_MAX_MARKUP_PCT = 20;

/**
 * v12.68.0: the highest price the selling club can come back with (+20% counter cap).
 * Mirrors the bounds used by `evaluateTransferNegotiation`, so a player who passes the
 * "within my budget" filter can still be signed after the worst counter-offer.
 */
export function getMaxCounterOfferPriceM(askingPriceM: number): number {
  const safeAsking = Math.max(3, Math.round(askingPriceM));
  const minCounterM = Math.max(
    safeAsking + 1,
    Math.round(safeAsking * (1 + COUNTER_OFFER_MIN_MARKUP_PCT / 100)),
  );
  return Math.max(
    minCounterM,
    Math.round(safeAsking * (1 + COUNTER_OFFER_MAX_MARKUP_PCT / 100)),
  );
}

export type SellingClubStance = 'negotiable' | 'tough' | 'firm';

export interface SellingClubStanceInfo {
  stance: SellingClubStance;
  label: string;
  reason: string;
  difficultyScore: number;
}

export interface TransferNegotiationResult {
  outcome: 'accepted' | 'counter' | 'rejected';
  offeredPriceM: number;
  askingPriceM: number;
  counterPriceM?: number;
  counterMarkupPct?: number;
  stance: SellingClubStanceInfo;
  message: string;
}

export interface RealisticSellOfferResult {
  offers: WinterSellOffer[];
  noBidReason: string | null;
  noBidProbability: number;
  canQuickSale: boolean;
  quickSaleMinOvr: number;
}

export interface WindowNfsResult {
  nfsPlayerIds: string[];
  nfsReasonByPlayerId: Record<string, string>;
}

function getClubAverageStrength(club: Club): number {
  return (club.att + club.mid + club.def) / 3;
}

function estimateClubMaxBudgetM(club: Club, clubRank: number, leagueSize: number): number {
  const avg = getClubAverageStrength(club);
  const isTop4 = clubRank <= 4;
  const isBottom5 = clubRank >= Math.max(10, leagueSize - 4);
  if (avg >= 84 || (avg >= 82.5 && isTop4)) return 210;
  if (avg >= 81 || (avg >= 79.5 && isTop4)) return 115;
  if (avg >= 78.5) return isBottom5 ? 48 : 70;
  if (avg >= 76) return 45;
  return 28;
}

function getClubPositionBenchmarks(
  roster: readonly Player[],
  position: Position,
): { starterOvr: number; secondOvr: number } {
  const samePos = roster
    .filter((p) => p.position === position)
    .map((p) => p.ovr)
    .sort((a, b) => b - a);
  return {
    starterOvr: samePos[0] ?? 72,
    secondOvr: samePos[1] ?? Math.max(68, (samePos[0] ?? 72) - 4),
  };
}

function getCompetitiveContext(clubRank: number, leagueSize: number): {
  tier: 'title' | 'ucl' | 'relegation' | 'mid';
  label: string;
  weight: number;
} {
  if (clubRank <= 3) {
    return { tier: 'title', label: '우승 경쟁', weight: 1.28 };
  }
  if (clubRank <= 6) {
    return { tier: 'ucl', label: '챔스권 경쟁', weight: 1.16 };
  }
  if (clubRank >= Math.max(10, leagueSize - 4)) {
    return { tier: 'relegation', label: '강등권 탈출', weight: 1.22 };
  }
  return { tier: 'mid', label: '중위권 보강', weight: 0.78 };
}

/**
 * Computes realistic no-bid probability and explanatory reason for selling a user squad player.
 * Target bands:
 * - Low OVR (<= 76) or aging poor-form (32+ with poor rating/low OVR): 60% ~ 75%
 * - Mid-tier rotation/starter (OVR 77 ~ 82): 15% ~ 25%
 * - High-OVR core star (OVR 83+): 10% ~ 18% (never 0% guaranteed sale)
 */
export function computeRealisticNoBidProbability(params: {
  player: Player;
  season: SeasonState;
  isWinter?: boolean;
}): {
  probability: number;
  tier: 'low_or_aging' | 'mid' | 'star';
  noBidReason: string;
} {
  const { player, season, isWinter = Boolean(season.transferMarket?.isOpen) } = params;
  const age = getPlayerAge(player);
  const marketValueM = computePlayerMarketValueM(player);
  const st = season.allPlayerStats?.[player.id];
  const hasStats = Boolean(st && st.appearances >= 3);
  const avgRating = hasStats ? st!.avgRating : 0;
  const isPoorForm = hasStats && avgRating < 6.65;
  const isHotForm =
    hasStats && (avgRating >= 7.2 || st!.goals + st!.assists >= 6);
  const isAgingDeclining = age >= 32 && (isPoorForm || player.ovr <= 79);

  if (player.ovr <= 76 || isAgingDeclining) {
    let prob = 0.66;
    if (player.ovr <= 74) prob += 0.06;
    if (isPoorForm) prob += 0.05;
    if (age >= 34) prob += 0.04;
    if (age <= 22 && player.ovr === 76 && !isPoorForm) prob -= 0.05;
    const clamped = Math.max(0.6, Math.min(0.75, Number(prob.toFixed(3))));
    const noBidReason =
      player.ovr <= 76
        ? '주전으로 쓰기엔 OVR이 낮아 제안한 팀이 없습니다.'
        : '나이가 걸려 이적료를 내겠다는 팀이 없습니다.';
    return { probability: clamped, tier: 'low_or_aging', noBidReason };
  }

  if (player.ovr <= 82) {
    let prob = 0.2;
    if (isHotForm) prob -= 0.04;
    if (age <= 24) prob -= 0.03;
    if (isWinter) prob += 0.03;
    if (age >= 31) prob += 0.04;
    if (isPoorForm) prob += 0.04;
    const clamped = Math.max(0.15, Math.min(0.25, Number(prob.toFixed(3))));
    const noBidReason = isWinter
      ? '겨울에 이 포지션을 급히 찾는 팀이 없습니다.'
      : '관심 팀마다 그 자리에 선수가 넉넉해 제값을 부르지 않았습니다.';
    return { probability: clamped, tier: 'mid', noBidReason };
  }

  // OVR 83+ high-tier stars: 10% ~ 18% realistic no-bid due to high fee / big-club position saturation
  let prob = 0.13;
  if (isWinter) prob += 0.03;
  if (marketValueM >= 80) prob += 0.02;
  if (isHotForm) prob -= 0.02;
  const clamped = Math.max(0.1, Math.min(0.18, Number(prob.toFixed(3))));
  const noBidReason = isWinter
    ? `몸값 €${marketValueM}M을 겨울 자금으로 감당할 팀이 없습니다.`
    : '이 몸값을 감당할 팀들은 그 자리에 이미 주전이 있습니다.';
  return { probability: clamped, tier: 'star', noBidReason };
}

/**
 * Evaluates realistic Big-5 club demand for selling a user squad player across 4 criteria:
 * 1) Position upgrade need vs each club's current starter/depth
 * 2) Club financial capacity (big clubs for €80M+ stars, mid/lower clubs for €10~55M)
 * 3) Seasonal competitive context (title race / UCL race / relegation battle / mid-table)
 * 4) Realistic no-bid probability bands (never 100% guaranteed cash sale)
 */
export function evaluateRealisticCashSellOffers(params: {
  player: Player;
  season: SeasonState;
  storyMode?: StoryModeRuntimeState | null;
  isWinter?: boolean;
  rng?: () => number;
}): RealisticSellOfferResult {
  const {
    player,
    season,
    storyMode = null,
    isWinter = Boolean(season.transferMarket?.isOpen),
    rng,
  } = params;

  const noBidMeta = computeRealisticNoBidProbability({ player, season, isWinter });
  const canQuickSale = player.ovr >= QUICK_SALE_MIN_OVR;

  const worldClubs = getAllExplorableWorldClubs(season, storyMode);
  if (worldClubs.length === 0) {
    return {
      offers: [],
      noBidReason: '지금은 제안을 낼 수 있는 팀이 없습니다. 다음 이적시장에 다시 내놓아 주세요.',
      noBidProbability: 1,
      canQuickSale,
      quickSaleMinOvr: QUICK_SALE_MIN_OVR,
    };
  }

  const windowTag = isWinter
    ? `w${season.transferMarket?.windowIndex ?? 1}-r${season.currentRound}`
    : `s${season.seasonNumber ?? 1}-off`;
  const seedBase = `sell-v128-${season.seasonNumber ?? 1}-${windowTag}-${player.id}`;
  const rollUnit = (key: string): number =>
    rng ? rng() : seededUnit(`${seedBase}-${key}`);

  // Roll realistic no-bid check first
  const noBidRoll = rollUnit('nobid');
  if (noBidRoll < noBidMeta.probability) {
    return {
      offers: [],
      noBidReason: noBidMeta.noBidReason,
      noBidProbability: noBidMeta.probability,
      canQuickSale,
      quickSaleMinOvr: QUICK_SALE_MIN_OVR,
    };
  }

  const resaleVal = computeResaleValuationM(player, season.seasonNumber ?? 1);
  const marketValueM = resaleVal.effectiveMarketValueM;
  const st = season.allPlayerStats?.[player.id];
  const isHotForm =
    Boolean(st) &&
    st!.appearances >= 4 &&
    (st!.avgRating >= 7.2 || st!.goals + st!.assists >= 6);

  // Score every Big-5 club by position upgrade need, financial fit, and competitive urgency
  const evaluatedClubs = worldClubs
    .map((entry, idx) => {
      const clubAvg = getClubAverageStrength(entry.club);
      const maxBudgetM = estimateClubMaxBudgetM(
        entry.club,
        entry.clubRank,
        entry.leagueSize,
      );
      const { starterOvr, secondOvr } = getClubPositionBenchmarks(
        entry.roster,
        player.position,
      );
      const context = getCompetitiveContext(entry.clubRank, entry.leagueSize);

      // 1) Position upgrade score
      const starterDelta = player.ovr - starterOvr;
      const depthDelta = player.ovr - secondOvr;
      let posNeedScore = 0;
      let needReason = '';
      if (starterDelta >= 1) {
        posNeedScore = 36 + Math.min(14, starterDelta * 3);
        needReason = `주전 ${POSITION_PLAYER_KO[player.position]} 교체`;
      } else if (starterDelta >= -1) {
        posNeedScore = 24;
        needReason = `주전 ${POSITION_PLAYER_KO[player.position]} 경쟁`;
      } else if (depthDelta >= 0) {
        posNeedScore = 13 + Math.min(6, depthDelta * 2);
        needReason = `${POSITION_PLAYER_KO[player.position]} 백업 보강`;
      } else {
        posNeedScore = -25; // Position already saturated with stronger players
      }

      // 2) Club financial fit score
      let financeScore = 0;
      if (marketValueM >= 80) {
        financeScore =
          maxBudgetM >= marketValueM * 0.85
            ? 26
            : maxBudgetM >= marketValueM * 0.65
              ? 8
              : -35;
      } else if (marketValueM >= 10 && marketValueM <= 55) {
        // Mid/lower clubs actively compete in €10M~€55M band
        financeScore = maxBudgetM >= marketValueM * 0.85 ? 20 : -15;
        if (clubAvg <= 82 && clubAvg >= 74) financeScore += 6;
      } else {
        financeScore = maxBudgetM >= marketValueM * 0.8 ? 16 : -20;
      }

      // 3) Competitive context weight
      let contextBonus = 0;
      if (context.tier === 'title' && player.ovr >= 80) contextBonus = 16;
      else if (context.tier === 'ucl' && player.ovr >= 78) contextBonus = 12;
      else if (context.tier === 'relegation' && marketValueM <= 55 && player.ovr >= 74) {
        contextBonus = 15;
      } else if (context.tier === 'mid') {
        contextBonus = -4;
      }

      // 4) Club-player OVR compatibility (avoid absurd mismatch)
      const ovrGap = Math.abs(clubAvg - (player.ovr - 1));
      const compatPenalty = ovrGap > 7 ? (ovrGap - 7) * 4 : 0;

      const jitter = rollUnit(`club-${idx}-${entry.club.id}`) * 14;
      const totalScore =
        (posNeedScore + financeScore + contextBonus - compatPenalty) *
          context.weight +
        jitter;

      return {
        entry,
        totalScore,
        posNeedScore,
        maxBudgetM,
        context,
        needReason: needReason || `${POSITION_PLAYER_KO[player.position]} 보강`,
      };
    })
    .filter((c) => c.maxBudgetM >= Math.min(marketValueM * 0.72, 90) && c.posNeedScore > -20)
    .sort((a, b) => b.totalScore - a.totalScore);

  // Fallback pool if strict filter leaves 0 (for valid non-noBid roll, keep realistic top financial fit)
  const bidderPool =
    evaluatedClubs.length > 0
      ? evaluatedClubs
      : worldClubs
          .map((entry, idx) => ({
            entry,
            totalScore:
              -Math.abs(getClubAverageStrength(entry.club) - player.ovr) +
              rollUnit(`fb-${idx}-${entry.club.id}`) * 8,
            posNeedScore: 10,
            maxBudgetM: estimateClubMaxBudgetM(
              entry.club,
              entry.clubRank,
              entry.leagueSize,
            ),
            context: getCompetitiveContext(entry.clubRank, entry.leagueSize),
            needReason: `${POSITION_PLAYER_KO[player.position]} 보강`,
          }))
          .sort((a, b) => b.totalScore - a.totalScore);

  const twoOfferChance =
    noBidMeta.tier === 'low_or_aging'
      ? 0.28
      : noBidMeta.tier === 'star'
        ? 0.62
        : 0.56;
  const offerCount =
    rollUnit('cnt') < twoOfferChance && bidderPool.length >= 2 ? 2 : 1;

  const offers: WinterSellOffer[] = [];
  for (let i = 0; i < Math.min(offerCount, bidderPool.length); i += 1) {
    const picked = bidderPool[i];
    const { entry, context, needReason } = picked;
    const u = rollUnit(`price-${i}`);
    const urgencyBump =
      context.tier === 'title' || context.tier === 'relegation' ? 3 : 0;
    const deltaPct = isHotForm
      ? Math.round(2 + u * 13) // +2..+15%
      : noBidMeta.tier === 'low_or_aging'
        ? Math.round(-16 + u * 14) // -16..-2%
        : Math.round(-10 + urgencyBump + u * 18); // -10..+11%

    const offerCashM = Math.max(
      2,
      Math.round(marketValueM * (1 + deltaPct / 100)),
    );
    const rankSnippet = `${entry.leagueLabel} ${entry.clubRank}위 · ${context.label}`;
    const pitch = `${rankSnippet}. ${needReason} 목적으로 €${offerCashM}M을 제안했습니다.`;

    offers.push({
      id: `sell-offer-${entry.club.id}-${player.id}`,
      playerId: player.id,
      buyingClub: entry.club,
      buyingLeagueId: entry.leagueId,
      leagueLabel: entry.leagueLabel,
      marketValueM,
      offerCashM,
      deltaPct,
      pitch,
      demandTag: context.label,
      ...(resaleVal.depreciationPct > 0
        ? {
            depreciationPct: resaleVal.depreciationPct,
            depreciationReason: resaleVal.depreciationReason,
          }
        : {}),
    });
  }

  offers.sort((a, b) => b.offerCashM - a.offerCashM);
  return {
    offers,
    noBidReason: null,
    noBidProbability: noBidMeta.probability,
    canQuickSale,
    quickSaleMinOvr: QUICK_SALE_MIN_OVR,
  };
}

/**
 * Safety Valve: Generates a 1-time -30% quick-sale cash offer ONLY for OVR 77+ players
 * when standard market pitching resulted in 0 offers.
 * Strictly returns `null` for OVR <= 76 players (must retain or release €0 to FA).
 */
export function generateQuickSaleDiscountOffer(params: {
  player: Player;
  season: SeasonState;
  storyMode?: StoryModeRuntimeState | null;
  rng?: () => number;
}): WinterSellOffer | null {
  const { player, season, storyMode = null, rng } = params;
  if (player.ovr < QUICK_SALE_MIN_OVR) return null;

  const worldClubs = getAllExplorableWorldClubs(season, storyMode);
  if (worldClubs.length === 0) return null;

  const resaleVal = computeResaleValuationM(player, season.seasonNumber ?? 1);
  const marketValueM = resaleVal.effectiveMarketValueM;
  const quickCashM = Math.max(
    3,
    Math.round(marketValueM * ((100 - QUICK_SALE_DISCOUNT_PCT) / 100)),
  );
  const seedBase = `quicksale-v128-${season.seasonNumber ?? 1}-r${season.currentRound}-${player.id}`;
  const rollUnit = (key: string): number =>
    rng ? rng() : seededUnit(`${seedBase}-${key}`);

  // Prefer cash-capable mid-table or opportunistic upper-mid clubs
  const candidates = worldClubs
    .map((entry, idx) => {
      const maxBudget = estimateClubMaxBudgetM(
        entry.club,
        entry.clubRank,
        entry.leagueSize,
      );
      const { starterOvr } = getClubPositionBenchmarks(entry.roster, player.position);
      const midBonus =
        entry.clubRank >= 5 && entry.clubRank <= 14 ? 14 : 6;
      const budgetScore = maxBudget >= quickCashM ? 22 : -15;
      const needScore = player.ovr >= starterOvr - 2 ? 12 : 4;
      return {
        entry,
        score:
          midBonus +
          budgetScore +
          needScore +
          rollUnit(`qs-${idx}-${entry.club.id}`) * 10,
      };
    })
    .sort((a, b) => b.score - a.score);

  const buyer = candidates[0]?.entry;
  if (!buyer) return null;

  return {
    id: `quick-sale-${buyer.club.id}-${player.id}`,
    playerId: player.id,
    buyingClub: buyer.club,
    buyingLeagueId: buyer.leagueId,
    leagueLabel: buyer.leagueLabel,
    marketValueM,
    offerCashM: quickCashM,
    deltaPct: -QUICK_SALE_DISCOUNT_PCT,
    pitch: `시장가에서 ${QUICK_SALE_DISCOUNT_PCT}% 깎은 €${quickCashM}M이면 바로 사 가겠다고 합니다.`,
    isQuickSale: true,
    demandTag: `급매 (-${QUICK_SALE_DISCOUNT_PCT}%)`,
    ...(resaleVal.depreciationPct > 0
      ? {
          depreciationPct: resaleVal.depreciationPct,
          depreciationReason: resaleVal.depreciationReason,
        }
      : {}),
  };
}

/**
 * Backward-compatible wrapper returning realistic cash sell offers (0..2 offers).
 */
export function generateInstantCashSellOffers(params: {
  player: Player;
  season: SeasonState;
  storyMode?: StoryModeRuntimeState | null;
  isWinter?: boolean;
  rng?: () => number;
}): WinterSellOffer[] {
  return evaluateRealisticCashSellOffers(params).offers;
}

// =============================================================================
// 2) Club-to-Club Buying Stance & Negotiation Engine
// =============================================================================

/**
 * Evaluates a selling club's negotiation stance ('협상 가능' / '까다로움' / '매우 완강')
 * based on club rank/status, starter importance, young high potential, and winter urgency.
 */
export function evaluateSellingClubStance(params: {
  player: Player;
  club: Club;
  clubRank: number;
  leagueSize: number;
  isStarter: boolean;
  isWinter: boolean;
  /** v12.91.0: the club itself put him on the market at a discount (`summerBargains`) */
  isListed?: boolean;
}): SellingClubStanceInfo {
  const { player, club, clubRank, leagueSize, isStarter, isWinter } = params;
  if (params.isListed) {
    return { stance: 'negotiable', label: '협상 가능', reason: '구단이 할인해 내놓은 선수', difficultyScore: 0 };
  }
  const age = getPlayerAge(player);
  const clubAvg = getClubAverageStrength(club);
  const reasons: string[] = [];
  let score = 20;

  if (clubRank <= 3 || clubAvg >= 83.5) {
    score += 22;
    reasons.push(clubRank <= 3 ? `리그 ${clubRank}위` : '전력 상위 빅클럽');
  } else if (clubRank <= 6) {
    score += 10;
    reasons.push('유럽 대항전 경쟁 중');
  } else if (clubRank >= Math.max(10, leagueSize - 4)) {
    score -= 14;
    reasons.push('하위권이라 현금 필요');
  }

  if (isStarter && player.ovr >= clubAvg + 1) {
    score += 20;
    reasons.push('팀 내 핵심 주전');
  } else if (isStarter) {
    score += 10;
  } else {
    score -= 14;
    reasons.push('주전 아님');
  }

  if (age <= 23 && player.ovr >= 82) {
    score += 16;
    reasons.push('잠재력 높은 유망주');
  } else if (age >= 31) {
    score -= 10;
  }

  if (isWinter) {
    score += 10;
    if (isStarter) reasons.push('시즌 중 주전 이탈 부담');
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  if (clamped >= 62) {
    return {
      stance: 'firm',
      label: '매우 완강',
      reason: reasons.slice(0, 2).join(' · ') || '팔 생각이 별로 없음',
      difficultyScore: clamped,
    };
  }
  if (clamped >= 36) {
    return {
      stance: 'tough',
      label: '까다로움',
      reason: reasons.slice(0, 2).join(' · ') || '웃돈 요구',
      difficultyScore: clamped,
    };
  }
  return {
    stance: 'negotiable',
    label: '협상 가능',
    reason: reasons.slice(0, 2).join(' · ') || '값만 맞으면 보냄',
    difficultyScore: clamped,
  };
}

/**
 * Evaluates a user's club-to-club transfer bid against the selling club's stance.
 * Outcomes:
 *  - 'accepted': Club accepts the offer -> proceeds to optional hijack check.
 *  - 'counter': Club proposes a counter-offer strictly capped at +8% ~ +20% above baseline askingPriceM.
 *               (Accepting a counter-offer guarantees 0% hijack!)
 *  - 'rejected': Talks collapse -> player ID must be recorded in `failedNegotiationIds` for this window.
 */
export function evaluateTransferNegotiation(params: {
  player: Player;
  club: Club;
  clubRank: number;
  leagueSize: number;
  isStarter: boolean;
  isWinter: boolean;
  /** v12.91.0: listed at a discount — the asking price is always accepted */
  isListed?: boolean;
  askingPriceM: number;
  offeredPriceM: number;
  rng?: () => number;
}): TransferNegotiationResult {
  const {
    player,
    club,
    clubRank,
    leagueSize,
    isStarter,
    isWinter,
    askingPriceM,
    offeredPriceM,
    rng = Math.random,
  } = params;

  const safeAsking = Math.max(3, Math.round(askingPriceM));
  const safeOffer = Math.max(1, Math.round(offeredPriceM));
  const ratio = safeOffer / safeAsking;
  const stanceInfo = evaluateSellingClubStance({
    player,
    club,
    clubRank,
    leagueSize,
    isStarter,
    isWinter,
    isListed: params.isListed,
  });

  // Strict counter-offer markup bounds (+8% .. +20% above baseline askingPriceM)
  const minCounterM = Math.max(
    safeAsking + 1,
    Math.round(safeAsking * (1 + COUNTER_OFFER_MIN_MARKUP_PCT / 100)),
  );
  const maxCounterM = Math.max(
    minCounterM,
    Math.round(safeAsking * (1 + COUNTER_OFFER_MAX_MARKUP_PCT / 100)),
  );

  // Probabilities [accept, counter] (remainder = reject)
  let acceptProb = 0.5;
  let counterProb = 0.35;
  let counterMinPct = 8;
  let counterMaxPct = 14;

  if (ratio < 0.9) {
    // Lowball (< -10%): strong breakdown risk
    if (stanceInfo.stance === 'firm') {
      acceptProb = 0;
      counterProb = 0.15;
      counterMinPct = 15;
      counterMaxPct = 20;
    } else if (stanceInfo.stance === 'tough') {
      acceptProb = 0.02;
      counterProb = 0.33;
      counterMinPct = 12;
      counterMaxPct = 18;
    } else {
      acceptProb = 0.12;
      counterProb = 0.53;
      counterMinPct = 8;
      counterMaxPct = 14;
    }
  } else if (ratio < 0.99) {
    // -5% discount probe
    if (stanceInfo.stance === 'firm') {
      acceptProb = 0.02;
      counterProb = 0.44;
      counterMinPct = 14;
      counterMaxPct = 20;
    } else if (stanceInfo.stance === 'tough') {
      acceptProb = 0.18;
      counterProb = 0.54;
      counterMinPct = 10;
      counterMaxPct = 16;
    } else {
      acceptProb = 0.48;
      counterProb = 0.42;
      counterMinPct = 8;
      counterMaxPct = 12;
    }
  } else if (ratio < 1.08) {
    // Baseline asking price (0%)
    if (stanceInfo.stance === 'firm') {
      acceptProb = 0.2;
      counterProb = 0.52;
      counterMinPct = 13;
      counterMaxPct = 20;
    } else if (stanceInfo.stance === 'tough') {
      acceptProb = 0.44;
      counterProb = 0.44;
      counterMinPct = 10;
      counterMaxPct = 16;
    } else {
      acceptProb = 0.74;
      counterProb = 0.22;
      counterMinPct = 8;
      counterMaxPct = 12;
    }
  } else if (ratio < 1.18) {
    // +10% strong offer
    if (stanceInfo.stance === 'firm') {
      acceptProb = 0.52;
      counterProb = 0.36;
      counterMinPct = 15;
      counterMaxPct = 20;
    } else if (stanceInfo.stance === 'tough') {
      acceptProb = 0.74;
      counterProb = 0.22;
      counterMinPct = 13;
      counterMaxPct = 18;
    } else {
      acceptProb = 0.92;
      counterProb = 0.08;
      counterMinPct = 12;
      counterMaxPct = 15;
    }
  } else {
    // +20%+ top-tier offer
    if (stanceInfo.stance === 'firm') {
      acceptProb = 0.84;
      counterProb = 0.1;
      counterMinPct = 18;
      counterMaxPct = 20;
    } else if (stanceInfo.stance === 'tough') {
      acceptProb = 0.94;
      counterProb = 0.06;
      counterMinPct = 18;
      counterMaxPct = 20;
    } else {
      acceptProb = 1;
      counterProb = 0;
    }
  }

  if (params.isListed && safeOffer >= safeAsking) acceptProb = 1;

  const roll = rng();
  if (roll < acceptProb) {
    return {
      outcome: 'accepted',
      offeredPriceM: safeOffer,
      askingPriceM: safeAsking,
      stance: stanceInfo,
      message: `${josa(club.name, '이/가')} €${safeOffer}M 제안을 받아들였습니다.`,
    };
  }

  if (roll < acceptProb + counterProb) {
    // Compute counter-offer strictly capped at +8%..+20% above baseline askingPriceM
    const span = Math.max(0, counterMaxPct - counterMinPct);
    const rawPct = Math.min(
      COUNTER_OFFER_MAX_MARKUP_PCT,
      Math.max(
        COUNTER_OFFER_MIN_MARKUP_PCT,
        counterMinPct + Math.round(rng() * span),
      ),
    );
    const rawCounterM = Math.max(
      minCounterM,
      Math.min(maxCounterM, Math.round(safeAsking * (1 + rawPct / 100))),
    );

    // If user already offered >= the capped counter-offer, accept immediately!
    if (safeOffer >= rawCounterM) {
      return {
        outcome: 'accepted',
        offeredPriceM: safeOffer,
        askingPriceM: safeAsking,
        stance: stanceInfo,
        message: `${josa(club.name, '이/가')} €${safeOffer}M을 보고 그 자리에서 수락했습니다.`,
      };
    }

    const actualMarkupPct = Math.min(
      COUNTER_OFFER_MAX_MARKUP_PCT,
      Math.max(
        COUNTER_OFFER_MIN_MARKUP_PCT,
        Math.round(((rawCounterM - safeAsking) / safeAsking) * 100),
      ),
    );

    return {
      outcome: 'counter',
      offeredPriceM: safeOffer,
      askingPriceM: safeAsking,
      counterPriceM: rawCounterM,
      counterMarkupPct: actualMarkupPct,
      stance: stanceInfo,
      message: `${josa(club.name, '이/가')} €${rawCounterM}M을 역제안했습니다(기준가 +${actualMarkupPct}%). 받아들이면 하이재킹 없이 바로 영입됩니다.`,
    };
  }

  // Negotiation breakdown
  const rejectMsg =
    ratio < 0.95
      ? `€${safeOffer}M은 너무 낮다며 ${josa(club.name, '이/가')} 협상을 접었습니다. 이번 시장에서는 다시 제안할 수 없습니다.`
      : `${josa(club.name, '은/는')} ${josa(player.name, '을/를')} 보낼 생각이 없습니다. 이번 시장에서는 다시 제안할 수 없습니다.`;

  return {
    outcome: 'rejected',
    offeredPriceM: safeOffer,
    askingPriceM: safeAsking,
    stance: stanceInfo,
    message: rejectMsg,
  };
}

// =============================================================================
// 3) Popular-Target Hijacking + Strict Mutual Exclusion ("No Double Gouging")
// =============================================================================

/**
 * Classifies whether a target is a high-demand "popular" transfer target:
 * - Age <= 24 & OVR >= 84 (elite young prospect)
 * - OVR >= 86 (world-class superstar)
 * - Hot season form (avgRating >= 7.3 with >= 4 apps)
 * - Bargain fire-sale steal
 */
export function isPopularHijackTarget(params: {
  targetPlayer: Player;
  season: SeasonState;
  isBargainDeal?: boolean;
}): boolean {
  const { targetPlayer, season, isBargainDeal = false } = params;
  if (isBargainDeal) return true;
  if (targetPlayer.ovr >= 86) return true;
  const age = getPlayerAge(targetPlayer);
  if (age <= 24 && targetPlayer.ovr >= 84) return true;
  const st = season.allPlayerStats?.[targetPlayer.id];
  if (st && st.appearances >= 4 && st.avgRating >= 7.3) return true;
  return false;
}

/**
 * Computes hijacking probability with strict mutual-exclusion enforcement:
 * - If `acceptedFromCounterOffer === true`: ALWAYS 0% (strictly prevents double gouging!)
 * - Popular targets: 25% ~ 42%
 * - Normal targets (OVR >= 78): 8% ~ 12%
 * - Depth fillers (OVR < 78, non-bargain): 0%
 */
export function computeHijackProbability(params: {
  targetPlayer: Player;
  season: SeasonState;
  isBargainDeal?: boolean;
  acceptedFromCounterOffer?: boolean;
}): { probability: number; isPopular: boolean } {
  const {
    targetPlayer,
    season,
    isBargainDeal = false,
    acceptedFromCounterOffer = false,
  } = params;

  // CRITICAL GUARD: Counter-offer acceptance NEVER triggers hijacking!
  if (acceptedFromCounterOffer) {
    return { probability: 0, isPopular: false };
  }

  const popular = isPopularHijackTarget({ targetPlayer, season, isBargainDeal });
  if (popular) {
    const age = getPlayerAge(targetPlayer);
    const st = season.allPlayerStats?.[targetPlayer.id];
    const isHotForm = Boolean(st && st.appearances >= 4 && st.avgRating >= 7.3);
    let prob = 0.28;
    if (targetPlayer.ovr >= 88) prob += 0.05;
    if (isBargainDeal) prob += 0.05;
    if ((age <= 24 && targetPlayer.ovr >= 84) || isHotForm) prob += 0.04;
    return {
      probability: Math.max(0.25, Math.min(0.42, Number(prob.toFixed(3)))),
      isPopular: true,
    };
  }

  if (targetPlayer.ovr < 78) {
    return { probability: 0, isPopular: false };
  }
  const normalProb =
    targetPlayer.ovr >= 84 ? 0.12 : targetPlayer.ovr >= 82 ? 0.1 : 0.08;
  return { probability: normalProb, isPopular: false };
}

/**
 * Rolls a realistic rival-club hijacking bid on 1st-round direct purchase or bargain deal.
 * - STRICT MUTUAL EXCLUSION: Always returns `null` when `acceptedFromCounterOffer === true`.
 * - Matches a genuinely financially capable & position-needing rival Big-5 club.
 * - Rival bids +8% ~ +15% higher than user's accepted price.
 */
export function rollRealisticHijackBid(params: {
  targetPlayer: Player;
  sellingClub: Club;
  sellingLeagueId: LeagueId;
  askingPriceM: number;
  season: SeasonState;
  isWinter: boolean;
  bargainId?: string;
  isBargainDeal?: boolean;
  initialMoralePenalty?: -1 | -2;
  acceptedFromCounterOffer?: boolean;
  rng?: () => number;
}): PendingTransferHijack | null {
  const {
    targetPlayer,
    sellingClub,
    sellingLeagueId,
    askingPriceM,
    season,
    isWinter,
    bargainId,
    isBargainDeal = Boolean(bargainId),
    initialMoralePenalty,
    acceptedFromCounterOffer = false,
    rng = Math.random,
  } = params;

  // CRITICAL GUARD: NEVER stack hijacking on top of an accepted counter-offer!
  if (acceptedFromCounterOffer) return null;

  const { probability, isPopular } = computeHijackProbability({
    targetPlayer,
    season,
    isBargainDeal,
    acceptedFromCounterOffer,
  });
  if (probability <= 0) return null;
  if (rng() >= probability) return null;

  const worldClubs = getAllExplorableWorldClubs(season);
  const safePrice = Math.max(5, Math.round(askingPriceM));

  // Score rival clubs by financial capacity, position upgrade need, and competitive standing
  const scoredRivals = worldClubs
    .filter((entry) => entry.club.id !== sellingClub.id)
    .map((entry) => {
      const avg = getClubAverageStrength(entry.club);
      const maxBudget = estimateClubMaxBudgetM(
        entry.club,
        entry.clubRank,
        entry.leagueSize,
      );
      const { starterOvr } = getClubPositionBenchmarks(
        entry.roster,
        targetPlayer.position,
      );
      const posNeed = targetPlayer.ovr >= starterOvr - 2;
      const context = getCompetitiveContext(entry.clubRank, entry.leagueSize);
      const canAfford = maxBudget >= safePrice * 0.9;
      let score = 0;
      if (canAfford) score += 30;
      else score -= 40;
      if (posNeed) score += 24;
      if (context.tier === 'title') score += 16;
      else if (context.tier === 'ucl') score += 10;
      if (avg >= 81) score += 12;
      score += rng() * 12;
      return { entry, score, canAfford, posNeed, context };
    })
    .filter((r) => r.canAfford)
    .sort((a, b) => b.score - a.score);

  const topRivals = scoredRivals.slice(0, 5);
  if (topRivals.length === 0) return null;

  const chosen = topRivals[Math.floor(rng() * topRivals.length)];
  const hijacker = chosen.entry;
  // +8% ~ +15% rival bid increment
  const markupPct = 8 + Math.floor(rng() * 8); // 8..15
  const matchCashRequiredM = Math.max(
    4,
    Math.round((safePrice * markupPct) / 100),
  );

  const needPhrase = chosen.posNeed
    ? `${POSITION_PLAYER_KO[targetPlayer.position]} 보강을 노리는`
    : '선수층을 늘리려는';
  const hijackReason = `${needPhrase} ${josa(`${hijacker.club.name}(${hijacker.leagueLabel}, ${hijacker.clubRank}위)`, '이/가')} ${markupPct}% 높은 금액을 부르며 끼어들었습니다.`;

  return {
    id: `${isWinter ? 'winter' : 'summer'}-hijack-${season.currentRound}-${targetPlayer.id}`,
    targetPlayer,
    sellingClubId: sellingClub.id,
    sellingClubName: sellingClub.name,
    sellingLeagueId,
    hijackingClub: hijacker.club,
    hijackingLeagueId: hijacker.leagueId,
    matchCashRequiredM,
    userSentPlayerIds: [],
    originalCashOfferM: safePrice,
    isOffseasonCashOnly: !isWinter,
    isOffseasonDirectCash: !isWinter,
    isCashOnlyWinter: isWinter,
    bargainId,
    initialMoralePenalty,
    hijackReason,
    headline: `${isPopular ? '인기 매물 하이재킹' : '하이재킹'}: ${hijacker.club.name}, ${targetPlayer.name} 협상에 끼어들다`,
    detail: `${hijackReason} €${matchCashRequiredM}M을 더 내면 영입이 확정되고, 아니면 물러나야 합니다.`,
  };
}

/**
 * Backward-compatible winter hijacking wrapper (respects strict counter-offer mutual exclusion).
 */
export function rollWinterHijackBid(params: {
  targetPlayer: Player;
  sellingClub: Club;
  sellingLeagueId: LeagueId;
  askingPriceM: number;
  season: SeasonState;
  bargainId?: string;
  isBargainDeal?: boolean;
  initialMoralePenalty?: -1 | -2;
  acceptedFromCounterOffer?: boolean;
  rng?: () => number;
}): PendingTransferHijack | null {
  return rollRealisticHijackBid({
    ...params,
    isWinter: true,
  });
}

// =============================================================================
// 4) Dynamic Franchise Core NFS (Not For Sale · 판매 불가)
// =============================================================================

/**
 * Computes contextual NFS probability for an eligible club franchise icon:
 * - Winter window (title/UCL top-4 clubs): 45% ~ 55%
 * - Summer window (title/UCL top-4 clubs): 20% ~ 30%
 * - Struggling / non-UCL clubs (rank 5+ / bottom): sharply dropped to 5% ~ 10%
 */
export function computeNfsProbability(params: {
  clubRank: number;
  leagueSize: number;
  isWinter: boolean;
}): number {
  const { clubRank, leagueSize, isWinter } = params;
  // Struggling / missed UCL (rank 5+ or bottom half): 5% ~ 10%
  if (clubRank >= 5) {
    const isBottomHalf = clubRank >= Math.ceil(leagueSize * 0.65);
    return isBottomHalf ? 0.05 : 0.08;
  }
  // Title / UCL top-4 clubs
  if (isWinter) {
    return clubRank <= 2 ? 0.54 : 0.48; // 48% ~ 54% (within 45~55%)
  }
  return clubRank <= 2 ? 0.28 : 0.22; // 22% ~ 28% (within 20~30%)
}

/**
 * Generates deterministic window-scoped NFS locks for each Big-5 club's top 1~2 icons
 * (OVR >= 88 OR age <= 23 & OVR >= 86), excluding bargains, loans, retiring players, and sole GKs.
 */
export function generateWindowNfsMap(params: {
  season: SeasonState;
  isWinter: boolean;
  storyMode?: StoryModeRuntimeState | null;
  excludedPlayerIds?: ReadonlySet<string>;
  rng?: () => number;
}): WindowNfsResult {
  const {
    season,
    isWinter,
    storyMode = null,
    excludedPlayerIds,
    rng,
  } = params;

  // Keep curated Story Mode scenarios free from random NFS locks
  if (storyMode) {
    return { nfsPlayerIds: [], nfsReasonByPlayerId: {} };
  }

  const worldClubs = getAllExplorableWorldClubs(season, null);
  const nfsPlayerIds: string[] = [];
  const nfsReasonByPlayerId: Record<string, string> = {};
  const seasonNum = season.seasonNumber ?? 1;
  const phaseKey = isWinter ? `winter-r${season.currentRound}` : `summer-s${seasonNum}`;

  for (const entry of worldClubs) {
    const eligibleIcons = entry.roster
      .filter((p) => {
        if (excludedPlayerIds?.has(p.id)) return false;
        if (isPlayerRetiringLocked(p)) return false;
        if (isSoleClubGoalkeeper(entry.roster, p.id)) return false;
        const age = getPlayerAge(p);
        return p.ovr >= 88 || (age <= 23 && p.ovr >= 86);
      })
      .sort((a, b) => b.ovr - a.ovr || getPlayerAge(a) - getPlayerAge(b))
      .slice(0, 2);

    if (eligibleIcons.length === 0) continue;

    const prob = computeNfsProbability({
      clubRank: entry.clubRank,
      leagueSize: entry.leagueSize,
      isWinter,
    });

    for (const icon of eligibleIcons) {
      const roll = rng
        ? rng()
        : seededUnit(`nfs-v128-${seasonNum}-${phaseKey}-${entry.club.id}-${icon.id}`);
      if (roll < prob) {
        nfsPlayerIds.push(icon.id);
        const age = getPlayerAge(icon);
        if (entry.clubRank >= 5) {
          nfsReasonByPlayerId[icon.id] =
            `${josa(entry.club.name, '이/가')} 절대 팔지 않겠다고 밝힘 · 이번 시장 판매 불가`;
        } else if (age <= 23 && icon.ovr >= 86) {
          nfsReasonByPlayerId[icon.id] =
            `${josa(entry.club.name, '이/가')} 미래로 점찍은 유망주 · 판매 불가`;
        } else if (isWinter) {
          nfsReasonByPlayerId[icon.id] =
            `${entry.leagueLabel} ${entry.clubRank}위 팀의 에이스 · 겨울에는 판매 불가`;
        } else {
          nfsReasonByPlayerId[icon.id] =
            `${josa(entry.club.name, '이/가')} 팀의 중심으로 두는 선수 · 판매 불가`;
        }
      }
    }
  }

  return { nfsPlayerIds, nfsReasonByPlayerId };
}

export function isPlayerMarkedNfs(
  playerId: string,
  nfsPlayerIds?: readonly string[] | null,
): boolean {
  if (!nfsPlayerIds || nfsPlayerIds.length === 0) return false;
  return nfsPlayerIds.includes(playerId);
}

