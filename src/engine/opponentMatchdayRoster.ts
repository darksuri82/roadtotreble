import type { PlayerConditionMap, PlayerInjury } from '../types/condition';
import type { SeasonState } from '../types/game';
import type { Club, MatchCompetitionType } from '../types/league';
import type { Player } from '../types/player';
import { isPlayerUnavailable, prepareAiClubLineupForMatch } from './conditionEngine';
import { getClubRealDepthPool } from './dataLoader';

/**
 * The club XI the match is played with (injured men sit out, real club depth steps in), and with
 * `includeBench` the five men it can send on at half-time. `raw` keeps the players' own numbers for the
 * screens; the match reads them with form and knocks applied. Both name the same eleven men.
 */
export function buildSafeOpponentLiveRoster(params: {
  club: Club | undefined;
  baseRoster: Player[];
  conditionMap: PlayerConditionMap | undefined;
  ownedIds: Set<string>;
  excludeIds: Set<string>;
  includeBench?: boolean;
  raw?: boolean;
}): Player[] {
  const {
    club,
    baseRoster,
    conditionMap,
    ownedIds,
    excludeIds,
    includeBench = false,
    raw = false,
  } = params;
  if (!club) {
    return baseRoster.filter((p) => !ownedIds.has(p.id));
  }
  const prep = prepareAiClubLineupForMatch({
    club,
    baseRoster,
    conditionMap,
    excludeIds,
    ownedIds,
  });
  const starters = raw ? prep.rawStarters : prep.effectiveStarters;
  if (!includeBench) return starters;

  const starterIds = new Set(starters.map((p) => p.id));
  const extraBenchFromBase = baseRoster
    .slice(11)
    .filter(
      (p) =>
        !ownedIds.has(p.id) &&
        !starterIds.has(p.id) &&
        !isPlayerUnavailable(conditionMap?.[p.id]),
    );
  const benchExclude = new Set<string>([
    ...excludeIds,
    ...starterIds,
    ...extraBenchFromBase.map((p) => p.id),
  ]);
  const needed = Math.max(0, 5 - extraBenchFromBase.length);
  const depthBench =
    needed > 0
      ? getClubRealDepthPool(club.name, benchExclude)
          .filter((p) => !isPlayerUnavailable(conditionMap?.[p.id]))
          .slice(0, needed)
      : [];
  return [...starters, ...extraBenchFromBase, ...depthBench];
}

/**
 * v12.91 the one answer to "who does my next opponent field?" for every screen of a solo match (the match
 * room, the opponent pitch, the 2D broadcast, the half-time room): the first eleven are the men the result
 * is worked out with, in the same order, the bench follows. Empty when the season has no roster for the club.
 */
export function resolveOpponentMatchdayRoster(params: {
  season: SeasonState | null | undefined;
  competition: MatchCompetitionType | undefined;
  club: Club | null | undefined;
  userStarters: readonly (Player | null)[];
  userBench: readonly (Player | null)[];
}): Player[] {
  const { season, competition, club, userStarters, userBench } = params;
  if (!season || !club) return [];
  const rosters = competition === 'ucl' && season.ucl ? season.ucl.aiRosters : season.aiRosters;
  const baseRoster = rosters[club.id] ?? [];
  if (baseRoster.length === 0) return [];
  const ownedIds = new Set<string>();
  for (const p of [...userStarters, ...userBench]) if (p) ownedIds.add(p.id);
  return buildSafeOpponentLiveRoster({
    club,
    baseRoster,
    conditionMap: season.playerConditions,
    ownedIds,
    excludeIds: new Set<string>([...ownedIds, ...(season.departedPlayerIds ?? [])]),
    includeBench: true,
    raw: true,
  });
}

/** The club's men who are out or carrying a knock right now (the 상대 부상 line under the opponent pitch). */
export function listOpponentInjuries(params: {
  season: SeasonState | null | undefined;
  club: Club;
  userStarters: readonly (Player | null)[];
  userBench: readonly (Player | null)[];
}): { player: Player; injury: PlayerInjury }[] {
  const { season, club, userStarters, userBench } = params;
  const conditionMap = season?.playerConditions;
  if (!season || !conditionMap) return [];
  const excludeIds = new Set<string>(season.departedPlayerIds ?? []);
  for (const p of [...userStarters, ...userBench]) if (p) excludeIds.add(p.id);
  const seen = new Set<string>();
  const out: { player: Player; injury: PlayerInjury }[] = [];
  for (const p of [
    ...(season.aiRosters[club.id] ?? []),
    ...(season.ucl?.aiRosters[club.id] ?? []),
    ...getClubRealDepthPool(club.name, excludeIds),
  ]) {
    if (seen.has(p.id) || excludeIds.has(p.id)) continue;
    seen.add(p.id);
    const injury = conditionMap[p.id]?.injury;
    if (injury && injury.matchesRemaining > 0) out.push({ player: p, injury });
  }
  return out;
}
