import type { PendingTransferHijack } from '../types/dynasty';
import type {
  OtherLeagueSeasonState,
  SeasonState,
  TransferTargetPlayer,
  WinterBargainTarget,
  WinterLoanTarget,
  WinterMegaOffer,
  WinterSellOffer,
} from '../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../types/league';
import { LEAGUE_LABELS, type Player, type Position } from '../types/player';
import type { StoryModeRuntimeState } from '../types/storyMode';
import { isPlayerRetiringLocked } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { isSoleClubGoalkeeper } from './rosterIntegrity';
import { computePlayerMarketValueM, evaluateTransferTarget } from './transferEngine';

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

const BARGAIN_REASONS: readonly string[] = [
  '출전 시간 불만 · 구단 방출 명단 등재',
  '전술 부적응 · 이적 요청 접수',
  '계약 만료 임박 · 구단 할인 급매',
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
 * - Summer Offseason: regular market value (0% premium)
 * - Winter Window: +15~25% mid-season premium
 */
export function computeClubDirectBuyPriceM(params: {
  player: Player;
  clubRank: number;
  leagueSize: number;
  isWinter: boolean;
  isStarter?: boolean;
}): DirectBuyPricing {
  const { player, clubRank, leagueSize, isWinter, isStarter = true } = params;
  const marketValueM = computePlayerMarketValueM(player);
  if (!isWinter) {
    return {
      marketValueM,
      premiumPct: 0,
      askingPriceM: marketValueM,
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

/**
 * Identifies the user squad's weakest position lines for Scout Recommendations.
 */
export function detectWeakSquadPositions(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): { weakPositions: Position[]; summary: string } {
  const squad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const byPos: Record<Position, Player[]> = { GK: [], DF: [], MF: [], FW: [] };
  for (const p of squad) byPos[p.position].push(p);

  const scored: Array<{ pos: Position; avg: number; count: number; score: number }> = (
    ['GK', 'DF', 'MF', 'FW'] as Position[]
  ).map((pos) => {
    const list = [...byPos[pos]].sort((a, b) => b.ovr - a.ovr);
    const coreCount = pos === 'GK' ? 1 : pos === 'DF' ? 4 : 3;
    const core = list.slice(0, coreCount);
    const avg =
      core.length > 0
        ? core.reduce((s, p) => s + p.ovr, 0) / core.length
        : 65;
    const minDepth = pos === 'GK' ? 1 : pos === 'DF' ? 5 : 4;
    const depthPenalty = list.length < minDepth ? (minDepth - list.length) * 3 : 0;
    return {
      pos,
      avg: Math.round(avg * 10) / 10,
      count: list.length,
      score: avg - depthPenalty,
    };
  });

  scored.sort((a, b) => a.score - b.score);
  const top2 = scored.slice(0, 2);
  const weakPositions = top2.map((x) => x.pos);
  const summary = top2
    .map((x) => `${POSITION_KO[x.pos]}(평균 ${x.avg})`)
    .join(' · ');
  return {
    weakPositions,
    summary: `${summary} 보강 추천`,
  };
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
    storyMode = null,
    rng = Math.random,
  } = params;

  const worldClubs = getAllExplorableWorldClubs(season, storyMode);
  const userIds = new Set(
    [...starters, ...bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );
  const usedSpecialPlayerIds = new Set<string>(userIds);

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
  const { weakPositions } = detectWeakSquadPositions(starters, bench);
  const weakSet = new Set<Position>(weakPositions);
  const scoutCandidates = shuffle(
    allCandidates.filter(
      (c) =>
        !usedSpecialPlayerIds.has(c.player.id) &&
        weakSet.has(c.player.position) &&
        c.player.ovr >= 78 &&
        c.player.ovr <= 88,
    ),
  );
  const winterScoutTargets: TransferTargetPlayer[] = [];
  const usedScoutClubs = new Set<string>();
  const userLeagueSize = Math.max(1, season.clubs.length);
  for (const cand of scoutCandidates) {
    if (winterScoutTargets.length >= 6) break;
    if (usedScoutClubs.has(cand.club.id)) continue;
    usedScoutClubs.add(cand.club.id);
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

  const marketValueM = computePlayerMarketValueM(chosenPlayer);
  const premiumPct = chosenPremiumPct ?? 25 + Math.floor(rng() * 16); // 25..40%
  const offerCashM = Math.max(
    marketValueM + 5,
    Math.round(marketValueM * (1 + premiumPct / 100)),
  );
  const st = statsMap[chosenPlayer.id];
  const formSnippet =
    st && st.appearances >= 3
      ? `전반기 ${st.appearances}경기 평점 ${st.avgRating.toFixed(2)}${st.goals > 0 ? ` · ${st.goals}골` : ''}${st.assists > 0 ? ` · ${st.assists}도움` : ''}`
      : `OVR ${chosenPlayer.ovr} 핵심 주전`;

  return {
    id: `mega-r${season.currentRound}-${chosenPlayer.id}`,
    player: chosenPlayer,
    buyingClub: chosenBuyer.club,
    buyingLeagueId: chosenBuyer.leagueId,
    marketValueM,
    premiumPct,
    offerCashM,
    headline: `${chosenBuyer.club.name}, ${chosenPlayer.name}에 +${premiumPct}% 깜짝 거액 오퍼!`,
    pitch: `${formSnippet} 활약에 반한 ${chosenBuyer.club.name}이(가) 시장가 대비 +${premiumPct}% 프리미엄 현금 €${offerCashM}M을 즉각 제시했습니다.`,
    status: 'pending',
  };
}

/**
 * Deterministically generates 1~2 instant cash sale offers for a user squad player
 * at market value ±10% (up to +15% if in strong form).
 */
export function generateInstantCashSellOffers(params: {
  player: Player;
  season: SeasonState;
  storyMode?: StoryModeRuntimeState | null;
}): WinterSellOffer[] {
  const { player, season, storyMode = null } = params;
  const worldClubs = getAllExplorableWorldClubs(season, storyMode);
  if (worldClubs.length === 0) return [];

  const marketValueM = computePlayerMarketValueM(player);
  const st = season.allPlayerStats?.[player.id];
  const isHotForm =
    Boolean(st) &&
    st!.appearances >= 4 &&
    (st!.avgRating >= 7.2 || st!.goals + st!.assists >= 6);

  const seedBase = `sell-${season.seasonNumber ?? 1}-r${season.currentRound}-${player.id}`;
  const offerCount = seededUnit(`${seedBase}-cnt`) < 0.72 ? 2 : 1;

  // Prefer clubs whose average strength is reasonably close to player's OVR
  const scoredClubs = worldClubs
    .map((entry) => {
      const avg = (entry.club.att + entry.club.mid + entry.club.def) / 3;
      const fitDist = Math.abs(avg - (player.ovr - 2));
      const jitter = seededUnit(`${seedBase}-${entry.club.id}`) * 14;
      return { entry, sortKey: fitDist + jitter };
    })
    .sort((a, b) => a.sortKey - b.sortKey);

  const offers: WinterSellOffer[] = [];
  for (let i = 0; i < Math.min(offerCount, scoredClubs.length); i += 1) {
    const { entry } = scoredClubs[i];
    const u = seededUnit(`${seedBase}-price-${i}`);
    // Normal: -10% .. +10%, Hot form: +2% .. +15%
    const deltaPct = isHotForm
      ? Math.round(2 + u * 13) // +2..+15
      : Math.round(-10 + u * 20); // -10..+10
    const offerCashM = Math.max(
      2,
      Math.round(marketValueM * (1 + deltaPct / 100)),
    );
    const pitch =
      deltaPct >= 10
        ? `전반기 맹활약을 높게 평가해 프리미엄 조건으로 즉시 영입을 희망합니다.`
        : deltaPct >= 0
          ? `즉시 전력 보강을 위해 적정 시장가 현금 제안을 보냈습니다.`
          : `스쿼드 로테이션 보강 차원에서 현금 영입 의사를 타진했습니다.`;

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
    });
  }

  offers.sort((a, b) => b.offerCashM - a.offerCashM);
  return offers;
}

/**
 * Rolls a 25~30% (27%) rival big-club hijacking bid when attempting a cash purchase
 * of an OVR 84+ star during the winter market (non-Story Mode).
 * Returns a PendingTransferHijack requiring +€6M~€12M extra cash to win.
 */
export function rollWinterHijackBid(params: {
  targetPlayer: Player;
  sellingClub: Club;
  sellingLeagueId: LeagueId;
  askingPriceM: number;
  season: SeasonState;
  bargainId?: string;
  initialMoralePenalty?: -1 | -2;
  rng?: () => number;
}): PendingTransferHijack | null {
  const {
    targetPlayer,
    sellingClub,
    sellingLeagueId,
    askingPriceM,
    season,
    bargainId,
    initialMoralePenalty,
    rng = Math.random,
  } = params;

  if (targetPlayer.ovr < 84) return null;
  if (rng() >= 0.27) return null; // 27% chance (25~30% range)

  const worldClubs = getAllExplorableWorldClubs(season);
  const rivals = worldClubs.filter(
    (e) =>
      e.club.id !== sellingClub.id &&
      (e.club.att + e.club.mid + e.club.def) / 3 >= 81,
  );
  if (rivals.length === 0) return null;
  const hijacker = rivals[Math.floor(rng() * rivals.length)];
  const matchCashRequiredM = 6 + Math.floor(rng() * 7); // €6M .. €12M

  return {
    id: `winter-hijack-${season.currentRound}-${targetPlayer.id}`,
    targetPlayer,
    sellingClubId: sellingClub.id,
    sellingClubName: sellingClub.name,
    sellingLeagueId,
    hijackingClub: hijacker.club,
    hijackingLeagueId: hijacker.leagueId,
    matchCashRequiredM,
    userSentPlayerIds: [],
    originalCashOfferM: askingPriceM,
    isOffseasonCashOnly: false,
    isCashOnlyWinter: true,
    bargainId,
    initialMoralePenalty,
    headline: `라이벌 하이재킹! ${hijacker.club.name}이(가) ${targetPlayer.name} 영입전에 급습했습니다`,
    detail: `${hijacker.club.name}이(가) 더 높은 금액을 제시하며 협상에 끼어들었습니다. €${matchCashRequiredM}M을 추가 지불해 영입을 확정하거나, 포기하고 물러날 수 있습니다.`,
  };
}
