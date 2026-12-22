import type {
  SeasonState,
  SeededBargainHint,
  SeededMegaOfferHint,
  UpcomingTransferHintState,
} from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';
import type { StoryModeRuntimeState } from '../types/storyMode';
import { getAllExplorableWorldClubs } from './cashTransferEngine';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { isSoleClubGoalkeeper } from './rosterIntegrity';
import { getQuarantinedUserDepartedIds } from './userDepartureEngine';

const UNHAPPY_REASONS: readonly string[] = [
  '못 뛰어서 불만 · 방출 명단에 오름',
  '감독과 갈등 · 이적 허용',
];

const SLUMP_REASONS: readonly string[] = [
  '부진 · 싸게라도 팔려고 함',
  '전술이 안 맞음 · 이적 요청',
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr: string): () => number {
  let state = hashSeed(seedStr) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Returns the exact window metadata if `currentRound` is within the 5-round pre-seeding
 * rumor window before Winter (e.g. 14..18R for 20-team / 12..16R for 18-team) or
 * Late-Season Summer preview (33..37R for 20-team / 29..33R for 18-team).
 */
export function resolveUpcomingHintWindow(
  currentRound: number,
  totalRounds: number,
  transferWindows: readonly number[],
): { windowType: 'winter' | 'summer'; targetWindowRound: number } | null {
  const winterRound = transferWindows[0] ?? Math.floor(totalRounds / 2);
  if (currentRound >= Math.max(1, winterRound - 5) && currentRound <= winterRound) {
    return { windowType: 'winter', targetWindowRound: winterRound };
  }
  if (currentRound >= Math.max(1, totalRounds - 5) && currentRound <= totalRounds) {
    return { windowType: 'summer', targetWindowRound: totalRounds };
  }
  return null;
}

/**
 * Deterministically pre-seeds upcoming bargain stars (2~3 real players) and 1 big-club mega offer
 * target (our team's ace + real European big club) 4~5 rounds before the market opens.
 *
 * When the market opens the same IDs are listed at the discount the news named: `cashTransferEngine` for
 * the winter window, the offseason wizard's `summerBargains` for the summer one.
 */
export function ensureUpcomingTransferHints(params: {
  season: SeasonState;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  storyMode?: StoryModeRuntimeState | null;
}): UpcomingTransferHintState | null {
  const { season, starters, bench, storyMode = null } = params;
  const winInfo = resolveUpcomingHintWindow(
    season.currentRound,
    season.totalRounds,
    season.transferWindows ?? [],
  );
  if (!winInfo) return season.upcomingTransferHints ?? null;
  const isSummer = winInfo.windowType === 'summer';
  // v12.91.0: no summer market follows the last season or a story run, so there is nothing to announce
  if (isSummer && (storyMode || (season.seasonNumber ?? 1) >= 3)) return season.upcomingTransferHints ?? null;

  const existing = season.upcomingTransferHints;
  if (
    existing &&
    existing.windowType === winInfo.windowType &&
    existing.targetWindowRound === winInfo.targetWindowRound &&
    existing.seededBargains.length >= 2
  ) {
    return existing;
  }

  const rng = createSeededRng(
    `hint-s${season.seasonNumber ?? 1}-${winInfo.windowType}-${winInfo.targetWindowRound}-${season.leagueId}`,
  );
  const worldClubs = getAllExplorableWorldClubs(season, storyMode);

  const userSquad = [...starters, ...bench].filter(
    (p): p is Player => p !== null,
  );
  // v12.89: matches the winter specials, which never offer a player the user just let go
  const userIds = new Set([
    ...userSquad.map((p) => p.id),
    ...getQuarantinedUserDepartedIds(season),
  ]);

  interface Cand {
    player: Player;
    clubId: string;
    clubName: string;
    leagueId: SeasonState['leagueId'];
  }

  const eligibleBargains: Cand[] = [];
  for (const entry of worldClubs) {
    for (const player of entry.roster) {
      if (userIds.has(player.id)) continue;
      if (player.isLegend) continue;
      if (player.ovr < 80 || player.ovr > 87) continue;
      if (isPlayerRetiringLocked(player)) continue;
      // he must still be playing when the summer market opens, a year older
      if (isSummer && getPlayerAge(player) > 31) continue;
      if (isSoleClubGoalkeeper(entry.roster, player.id)) continue;
      eligibleBargains.push({
        player,
        clubId: entry.club.id,
        clubName: entry.club.name,
        leagueId: entry.leagueId,
      });
    }
  }

  // Deterministic Fisher-Yates shuffle
  for (let i = eligibleBargains.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [eligibleBargains[i], eligibleBargains[j]] = [
      eligibleBargains[j],
      eligibleBargains[i],
    ];
  }

  const desiredCount = rng() < 0.6 ? 3 : 2;
  const seededBargains: SeededBargainHint[] = [];
  const usedClubIds = new Set<string>();
  const usedPlayerIds = new Set<string>();

  for (const cand of eligibleBargains) {
    if (seededBargains.length >= desiredCount) break;
    if (usedClubIds.has(cand.clubId) || usedPlayerIds.has(cand.player.id)) continue;
    usedClubIds.add(cand.clubId);
    usedPlayerIds.add(cand.player.id);

    const hintKind: SeededBargainHint['hintKind'] =
      seededBargains.length % 2 === 0 ? 'unhappy_playtime' : 'slump_fire_sale';
    const discountPct = 20 + Math.floor(rng() * 11); // 20..30%
    const reasonPool =
      hintKind === 'unhappy_playtime' ? UNHAPPY_REASONS : SLUMP_REASONS;
    const bargainReason = reasonPool[Math.floor(rng() * reasonPool.length)];

    seededBargains.push({
      playerId: cand.player.id,
      playerName: cand.player.name,
      position: cand.player.position,
      ovr: cand.player.ovr,
      clubId: cand.clubId,
      clubName: cand.clubName,
      leagueId: cand.leagueId,
      hintKind,
      discountPct,
      bargainReason,
      seededAtRound: season.currentRound,
    });
  }

  // Seed 1 Big-Club Mega Offer target (our best eligible starter + big European buyer club)
  let seededMegaOffer: SeededMegaOfferHint | null = null;
  const eligibleStarters = starters
    .filter((p): p is Player => p !== null)
    .filter(
      (p) =>
        !p.isLoanedIn &&
        !p.isRetiringThisSeason &&
        !isPlayerRetiringLocked(p) &&
        !(winInfo.windowType === 'summer' && p.isLegend) &&
        !isSoleClubGoalkeeper(userSquad, p.id),
    );

  if (eligibleStarters.length > 0 && worldClubs.length > 0) {
    const statsMap: Record<string, PlayerSeasonStats> = season.allPlayerStats ?? {};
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
    const ace = scored[0]?.player;

    const topTierClubs = worldClubs
      .filter((e) => (e.club.att + e.club.mid + e.club.def) / 3 >= 81)
      .sort(
        (a, b) =>
          b.club.att + b.club.mid + b.club.def - (a.club.att + a.club.mid + a.club.def),
      );
    const bigClubs =
      topTierClubs.length > 0
        ? topTierClubs
        : worldClubs
            .filter((e) => (e.club.att + e.club.mid + e.club.def) / 3 >= 80)
            .sort(
              (a, b) =>
                b.club.att +
                  b.club.mid +
                  b.club.def -
                  (a.club.att + a.club.mid + a.club.def),
            );
    const buyerPool =
      bigClubs.length > 0 ? bigClubs.slice(0, 12) : worldClubs.slice(0, 8);
    const buyer = buyerPool[Math.floor(rng() * buyerPool.length)];

    if (ace && buyer) {
      seededMegaOffer = {
        targetPlayerId: ace.id,
        targetPlayerName: ace.name,
        targetPosition: ace.position,
        targetOvr: ace.ovr,
        buyingClubId: buyer.club.id,
        buyingClubName: buyer.club.name,
        buyingLeagueId: buyer.leagueId,
        premiumPct: 25 + Math.floor(rng() * 16), // 25..40%
        seededAtRound: season.currentRound,
      };
    }
  }

  return {
    windowType: winInfo.windowType,
    targetWindowRound: winInfo.targetWindowRound,
    seededBargains,
    seededMegaOffer,
    publishedHintKeys: [],
  };
}
