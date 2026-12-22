import type { GameState, SeasonState } from '../types/game';
import type { Player } from '../types/player';

/**
 * v12.89 Everyone who left the user's club (release, sale, trade, expired contract, loan return) is
 * written down in `season.userDepartedSeasonById` and may not come back through a free-agent or
 * discount channel for the rest of that season, the following offseason and the whole next season.
 *
 * This is a separate record on purpose: `departedPlayerIds` also holds incoming signings and every
 * player who lives away from his catalog club, so it cannot answer "did he leave my club?".
 */
export const USER_DEPARTURE_COOLDOWN_SEASONS = 1;

type DepartureSeason = Pick<SeasonState, 'userDepartedSeasonById' | 'seasonNumber'>;

/** True while the player is still locked out of the user's free-agent and discount markets. */
export function isUserDepartureQuarantined(
  season: DepartureSeason | null | undefined,
  playerId: string,
): boolean {
  const left = season?.userDepartedSeasonById?.[playerId];
  if (typeof left !== 'number') return false;
  return (season?.seasonNumber ?? 1) <= left + USER_DEPARTURE_COOLDOWN_SEASONS;
}

export function getQuarantinedUserDepartedIds(
  season: DepartureSeason | null | undefined,
): Set<string> {
  const ids = new Set<string>();
  for (const id of Object.keys(season?.userDepartedSeasonById ?? {})) {
    if (isUserDepartureQuarantined(season, id)) ids.add(id);
  }
  return ids;
}

/**
 * v12.91.0: players a full AI squad keeps when it has to let somebody go: whoever just left the user's
 * club, and the bargains the news already announced (one cut here turned up in the free-agent market
 * while the news still promised him at a discount).
 */
export function getAiSquadKeepIds(
  season: (DepartureSeason & Pick<SeasonState, 'upcomingTransferHints'>) | null | undefined,
): Set<string> {
  const ids = getQuarantinedUserDepartedIds(season);
  for (const hint of season?.upcomingTransferHints?.seededBargains ?? []) ids.add(hint.playerId);
  return ids;
}

export function recordUserDeparture(season: SeasonState, playerId: string): SeasonState {
  const seasonNumber = season.seasonNumber ?? 1;
  if (season.userDepartedSeasonById?.[playerId] === seasonNumber) return season;
  return {
    ...season,
    userDepartedSeasonById: { ...season.userDepartedSeasonById, [playerId]: seasonNumber },
  };
}

/** Drops records whose cooldown is over once `nextSeasonNumber` starts. */
export function carryUserDeparturesToSeason(
  byId: Record<string, number> | undefined,
  nextSeasonNumber: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, left] of Object.entries(byId ?? {})) {
    if (nextSeasonNumber <= left + USER_DEPARTURE_COOLDOWN_SEASONS) out[id] = left;
  }
  return out;
}

function squadPlayers(state: GameState): Player[] {
  return [...(state.starters ?? []), ...(state.bench ?? [])].filter(
    (p): p is Player => p !== null && p !== undefined,
  );
}

function isSameCareer(prev: GameState, next: GameState): boolean {
  if (prev.season?.runId && prev.season.runId === next.season?.runId) return true;
  const prevRun = prev.dynasty?.dynastyRunId;
  return Boolean(prevRun && prevRun === next.dynasty?.dynastyRunId);
}

/**
 * Safety net behind the per-path records: compares the squad before and after an action, so a
 * departure path that forgot to write the record is still covered.
 */
export function syncUserDepartures(prev: GameState, next: GameState): GameState {
  if (prev === next || !prev.season || !next.season || next.storyMode || prev.storyMode) {
    return next;
  }
  if (prev.starters === next.starters && prev.bench === next.bench) return next;
  if (!isSameCareer(prev, next)) return next;

  const nowIds = new Set(squadPlayers(next).map((p) => p.id));
  const academyIds = new Set((next.season.academyYouth ?? []).map((p) => p.id));
  const leftSeason = prev.season.seasonNumber ?? 1;
  const byId = { ...next.season.userDepartedSeasonById };
  let changed = false;

  for (const p of squadPlayers(prev)) {
    if (nowIds.has(p.id) || academyIds.has(p.id) || typeof byId[p.id] === 'number') continue;
    byId[p.id] = leftSeason;
    changed = true;
  }
  for (const id of nowIds) {
    if (byId[id] === undefined) continue;
    delete byId[id];
    changed = true;
  }
  return changed
    ? { ...next, season: { ...next.season, userDepartedSeasonById: byId } }
    : next;
}

/**
 * Saves made before v12.89 have no departure record. Rebuild what can be known from the dynasty's
 * former-player list and the season's departed-core list, so an old save heals on load.
 */
export function rebuildUserDeparturesFromLegacySave(state: GameState): GameState {
  const season = state.season;
  if (!season || state.storyMode || season.userDepartedSeasonById) return state;
  const inSquad = new Set(squadPlayers(state).map((p) => p.id));
  const byId: Record<string, number> = {};
  for (const [id, rec] of Object.entries(state.dynasty?.formerUserPlayers ?? {})) {
    if (!inSquad.has(id)) byId[id] = rec.departedSeason;
  }
  for (const rec of season.departedCorePlayers ?? []) {
    const id = rec.playerId;
    if (id && !inSquad.has(id) && byId[id] === undefined) byId[id] = season.seasonNumber ?? 1;
  }
  return {
    ...state,
    season: {
      ...season,
      userDepartedSeasonById: carryUserDeparturesToSeason(byId, season.seasonNumber ?? 1),
    },
  };
}
