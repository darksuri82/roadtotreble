import type { GameState, OtherLeagueSeasonState, SeasonState } from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player } from '../types/player';
import { ACTIVE_PLAYERS, pickReplacementForAiClub } from './dataLoader';
import { recalculateClubStrengthFromRoster } from './dynastyAgingEngine';
import { reoptimizeAiClubRoster } from './lineupOptimizer';
import { USER_CLUB_ID } from './matchEngine';
import { UCL_EXTERNAL_TEAMS } from './uclEngine';

/**
 * v11.5.0 — World-wide player uniqueness ("one player id = one club").
 *
 * Every real player id may be held by exactly one owner in the whole world: the user's 16-man
 * squad, one of the 96 Big-5 clubs, one external UCL club, or the retired list. Catalog-derived
 * roster builders (`buildAiClubSquad16`, `getClubRealDepthPool`, `pickReplacementForAiClub`,
 * `buildAiClubRoster`) look players up by their ORIGINAL club name, so any player who lives
 * somewhere other than his catalog club must stay inside `season.departedPlayerIds` — the
 * exclusion list all of those builders already receive. `enforceGlobalPlayerUniqueness` is the
 * single canonical sync + self-heal for that invariant.
 */

const ACTIVE_HOME_CLUB_BY_ID: Map<string, string> = new Map(
  ACTIVE_PLAYERS.map((p) => [p.id, p.club]),
);
const ACTIVE_CATALOG_BY_ID: Map<string, Player> = new Map(
  ACTIVE_PLAYERS.map((p) => [p.id, p]),
);
const EXTERNAL_CLUB_BY_ID: Map<string, Club> = new Map(
  UCL_EXTERNAL_TEAMS.map((t) => [t.club.id, t.club]),
);

type LeagueSlot = {
  scope: 'league' | 'other';
  leagueId: LeagueId;
  club: Club;
  roster: Player[];
};

function isRosterPlayer(p: Player | null | undefined): p is Player {
  return Boolean(p) && typeof (p as Player).id === 'string';
}

function collectLeagueSlots(season: SeasonState): LeagueSlot[] {
  const slots: LeagueSlot[] = [];
  for (const club of season.clubs ?? []) {
    if (club.isUser) continue;
    const roster = season.aiRosters?.[club.id];
    if (roster) slots.push({ scope: 'league', leagueId: season.leagueId, club, roster });
  }
  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {}) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg?.aiRosters) continue;
    for (const club of bg.clubs ?? []) {
      const roster = bg.aiRosters[club.id];
      if (roster) slots.push({ scope: 'other', leagueId: lid, club, roster });
    }
  }
  return slots;
}

function collectUserSquadIds(state: GameState): Set<string> {
  const ids = new Set<string>();
  for (const p of state.starters ?? []) if (p) ids.add(p.id);
  for (const p of state.bench ?? []) if (p) ids.add(p.id);
  return ids;
}

/**
 * `globalAllocatedIds`: every player id that is currently spoken for anywhere in the world —
 * user squad, all Big-5 club rosters, UCL rosters (incl. the 16 external clubs), retired players,
 * players who left their original club, and listed summer free agents. A catalog player whose id
 * is in this set must never be re-created for his original club.
 */
export function collectGlobalAllocatedIds(state: GameState): Set<string> {
  const ids = collectUserSquadIds(state);
  for (const id of state.dynasty?.retiredPlayerIds ?? []) ids.add(id);
  for (const roster of Object.values(state.dynasty?.uclExternalRosters ?? {})) {
    for (const p of roster ?? []) if (isRosterPlayer(p)) ids.add(p.id);
  }
  for (const fa of state.dynasty?.offseason?.bosmanPool ?? []) {
    if (fa.status !== 'lost') ids.add(fa.player.id);
  }
  const season = state.season;
  if (!season) return ids;
  for (const id of season.departedPlayerIds ?? []) ids.add(id);
  for (const id of season.releasedToFaIds ?? []) ids.add(id);
  for (const p of season.freeAgentPool ?? []) if (isRosterPlayer(p)) ids.add(p.id);
  for (const p of season.academyYouth ?? []) if (isRosterPlayer(p)) ids.add(p.id);
  for (const slot of collectLeagueSlots(season)) {
    for (const p of slot.roster) if (isRosterPlayer(p)) ids.add(p.id);
  }
  for (const roster of Object.values(season.ucl?.aiRosters ?? {})) {
    for (const p of roster ?? []) if (isRosterPlayer(p)) ids.add(p.id);
  }
  return ids;
}

/**
 * Invariant checker: lists every player id held by 2+ distinct owners (or twice by one club, or
 * by a club although retired). A healthy world returns `[]`.
 */
export function findWorldDuplicatePlayerIds(
  state: GameState,
): Array<{ playerId: string; locations: string[] }> {
  const locations = new Map<string, Set<string>>();
  const add = (id: string, loc: string) => {
    const set = locations.get(id);
    if (set) set.add(loc);
    else locations.set(id, new Set([loc]));
  };
  const addRoster = (clubId: string, roster: readonly Player[] | undefined) => {
    const seen = new Set<string>();
    for (const p of roster ?? []) {
      if (!isRosterPlayer(p)) continue;
      add(p.id, seen.has(p.id) ? `club:${clubId}#repeat` : `club:${clubId}`);
      seen.add(p.id);
    }
  };

  const seenUser = new Set<string>();
  for (const p of [...(state.starters ?? []), ...(state.bench ?? [])]) {
    if (!p) continue;
    add(p.id, seenUser.has(p.id) ? 'user#repeat' : 'user');
    seenUser.add(p.id);
  }
  const season = state.season;
  if (season) {
    for (const slot of collectLeagueSlots(season)) addRoster(slot.club.id, slot.roster);
    for (const [cid, roster] of Object.entries(season.ucl?.aiRosters ?? {})) {
      if (cid !== USER_CLUB_ID) addRoster(cid, roster);
    }
  }
  for (const [cid, roster] of Object.entries(state.dynasty?.uclExternalRosters ?? {})) {
    addRoster(cid, roster);
  }
  for (const id of state.dynasty?.retiredPlayerIds ?? []) {
    const set = locations.get(id);
    if (set && [...set].some((loc) => loc.startsWith('club:'))) set.add('retired');
  }

  const out: Array<{ playerId: string; locations: string[] }> = [];
  for (const [playerId, set] of locations.entries()) {
    if (set.size > 1) out.push({ playerId, locations: [...set].sort() });
  }
  return out;
}

function isGrownCopy(p: Player): boolean {
  const base = ACTIVE_CATALOG_BY_ID.get(p.id);
  if (!base) return false;
  return p.ovr !== base.ovr || Boolean(p.awakening) || (p.age !== undefined && p.age !== base.age);
}

/**
 * Season-level core of the invariant. Scans the user's league, the 4 background leagues, the UCL
 * rosters and (optionally) the Dynasty external UCL rosters:
 * - a user-owned or retired id is removed from every club roster;
 * - an id held by 2+ clubs keeps exactly one copy — most recent transfer destination, then the
 *   transferred / grown copy, and only last the original-club catalog copy;
 * - each vacated slot is refilled with a globally unallocated player so squad sizes are kept;
 * - `departedPlayerIds` is synced so no catalog builder can re-create a player for his original
 *   club while he is owned elsewhere or retired.
 * Returns the same `season` reference when the world is already clean.
 */
export function enforceSeasonWorldUniqueness(params: {
  season: SeasonState;
  userOwnedIds: ReadonlySet<string>;
  retiredPlayerIds?: Iterable<string>;
  externalRosters?: Record<string, Player[]>;
  /** Legacy load-time behaviour: always mirror a league club's UCL roster to its league roster. */
  forceUclLeagueSync?: boolean;
}): { season: SeasonState; externalRosters: Record<string, Player[]> | undefined } {
  const { season, userOwnedIds, externalRosters, forceUclLeagueSync = false } = params;
  const retired = new Set<string>(params.retiredPlayerIds ?? []);
  const slots = collectLeagueSlots(season);

  const latestDestByPlayerId = new Map<string, string>();
  for (const log of season.worldTransferLogs ?? []) {
    if (!latestDestByPlayerId.has(log.playerId)) {
      latestDestByPlayerId.set(log.playerId, log.toClubName);
    }
  }

  // ── 1) Decide the single canonical league owner of every id ──
  const occurrences = new Map<string, LeagueSlot[]>();
  let hasLeagueIssue = false;
  for (const slot of slots) {
    const seen = new Set<string>();
    for (const p of slot.roster) {
      if (!isRosterPlayer(p) || seen.has(p.id)) {
        hasLeagueIssue = true;
        continue;
      }
      seen.add(p.id);
      if (userOwnedIds.has(p.id) || retired.has(p.id)) hasLeagueIssue = true;
      const arr = occurrences.get(p.id);
      if (arr) {
        arr.push(slot);
        hasLeagueIssue = true;
      } else {
        occurrences.set(p.id, [slot]);
      }
    }
  }

  const ownerSlotByPlayerId = new Map<string, LeagueSlot>();
  for (const [pid, list] of occurrences.entries()) {
    if (userOwnedIds.has(pid) || retired.has(pid)) continue;
    if (list.length === 1) {
      ownerSlotByPlayerId.set(pid, list[0]);
      continue;
    }
    const loggedClubName = latestDestByPlayerId.get(pid);
    const homeClubName = ACTIVE_HOME_CLUB_BY_ID.get(pid);
    let winner = list[0];
    let bestScore = -1;
    for (const s of list) {
      const copy = s.roster.find((x) => isRosterPlayer(x) && x.id === pid);
      if (!copy) continue;
      const score =
        (loggedClubName && s.club.name === loggedClubName ? 8 : 0) +
        (homeClubName !== undefined && s.club.name !== homeClubName ? 4 : 0) +
        (copy.club === s.club.name ? 2 : 0) +
        (isGrownCopy(copy) ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        winner = s;
      }
    }
    ownerSlotByPlayerId.set(pid, winner);
  }

  // Ids no replacement may ever use: everything already allocated anywhere in the world
  let blockedIds: Set<string> | null = null;
  const getBlockedIds = (): Set<string> => {
    if (blockedIds) return blockedIds;
    const ids = new Set<string>([
      ...userOwnedIds,
      ...retired,
      ...(season.departedPlayerIds ?? []),
      ...(season.releasedToFaIds ?? []),
    ]);
    for (const p of season.freeAgentPool ?? []) if (isRosterPlayer(p)) ids.add(p.id);
    for (const p of season.academyYouth ?? []) if (isRosterPlayer(p)) ids.add(p.id);
    for (const slot of slots) for (const p of slot.roster) if (isRosterPlayer(p)) ids.add(p.id);
    for (const roster of Object.values(season.ucl?.aiRosters ?? {})) {
      for (const p of roster ?? []) if (isRosterPlayer(p)) ids.add(p.id);
    }
    for (const roster of Object.values(externalRosters ?? {})) {
      for (const p of roster ?? []) if (isRosterPlayer(p)) ids.add(p.id);
    }
    blockedIds = ids;
    return ids;
  };

  const refill = (
    club: Club,
    leagueId: LeagueId,
    kept: Player[],
    removed: Player[],
  ): Player[] => {
    const blocked = getBlockedIds();
    let working = kept;
    for (const dep of removed) {
      const rep = pickReplacementForAiClub({
        club,
        leagueId,
        departedPlayer: dep,
        currentRoster: working,
        excludeIds: blocked,
        round: season.currentRound,
      });
      blocked.add(rep.id);
      working = [...working, rep];
    }
    return reoptimizeAiClubRoster({
      roster: working,
      formation: club.formation,
      managerTraitId: club.manager?.traitId ?? null,
    });
  };

  // ── 2) Heal league rosters ──
  let nextAiRosters = season.aiRosters;
  let nextClubs = season.clubs;
  let nextOtherLeagues = season.otherLeagues;
  const finalRosterByClubId = new Map<string, Player[]>();
  const finalClubById = new Map<string, Club>();

  for (const slot of slots) {
    finalRosterByClubId.set(slot.club.id, slot.roster);
    finalClubById.set(slot.club.id, slot.club);
    if (!hasLeagueIssue) continue;
    const kept: Player[] = [];
    const removed: Player[] = [];
    const seen = new Set<string>();
    for (const p of slot.roster) {
      if (!isRosterPlayer(p)) continue;
      if (
        seen.has(p.id) ||
        userOwnedIds.has(p.id) ||
        retired.has(p.id) ||
        ownerSlotByPlayerId.get(p.id) !== slot
      ) {
        removed.push(p);
      } else {
        kept.push(p);
        seen.add(p.id);
      }
    }
    if (removed.length === 0 && kept.length === slot.roster.length) continue;
    const optimized = refill(slot.club, slot.leagueId, kept, removed);
    const nextClub = recalculateClubStrengthFromRoster(slot.club, optimized);
    finalRosterByClubId.set(slot.club.id, optimized);
    finalClubById.set(slot.club.id, nextClub);
    if (slot.scope === 'league') {
      if (nextAiRosters === season.aiRosters) nextAiRosters = { ...season.aiRosters };
      nextAiRosters[slot.club.id] = optimized;
      nextClubs = nextClubs.map((c) => (c.id === slot.club.id ? nextClub : c));
    } else {
      if (nextOtherLeagues === season.otherLeagues) nextOtherLeagues = { ...season.otherLeagues };
      const bg = nextOtherLeagues[slot.leagueId];
      if (bg) {
        nextOtherLeagues[slot.leagueId] = {
          ...bg,
          clubs: bg.clubs.map((c) => (c.id === slot.club.id ? nextClub : c)),
          aiRosters: { ...bg.aiRosters, [slot.club.id]: optimized },
        };
      }
    }
  }

  const ownerClubIdByPlayerId = new Map<string, string>();
  for (const [cid, roster] of finalRosterByClubId.entries()) {
    for (const p of roster) if (isRosterPlayer(p)) ownerClubIdByPlayerId.set(p.id, cid);
  }
  const isForeignId = (id: string, clubId: string): boolean => {
    if (userOwnedIds.has(id) || retired.has(id)) return true;
    const owner = ownerClubIdByPlayerId.get(id);
    return owner !== undefined && owner !== clubId;
  };
  const scrubStandaloneRoster = (
    clubId: string,
    club: Club | undefined,
    leagueId: LeagueId,
    roster: Player[],
  ): Player[] => {
    const kept: Player[] = [];
    const removed: Player[] = [];
    const seen = new Set<string>();
    for (const p of roster) {
      if (!isRosterPlayer(p)) continue;
      if (seen.has(p.id) || isForeignId(p.id, clubId)) removed.push(p);
      else {
        kept.push(p);
        seen.add(p.id);
      }
    }
    let result = roster;
    if (removed.length > 0 || kept.length !== roster.length) {
      result = club ? refill(club, leagueId, kept, removed) : kept;
    }
    for (const p of result) ownerClubIdByPlayerId.set(p.id, clubId);
    return result;
  };

  // ── 3) UCL rosters: league clubs mirror their league roster, external clubs are scrubbed ──
  let nextUcl = season.ucl;
  if (season.ucl?.aiRosters) {
    const ucl = season.ucl;
    let nextUclRosters = ucl.aiRosters;
    let nextUclClubs = ucl.clubs;
    const uclClubById = new Map((ucl.clubs ?? []).map((c) => [c.id, c]));
    for (const [cid, roster] of Object.entries(ucl.aiRosters)) {
      if (cid === USER_CLUB_ID || !Array.isArray(roster)) continue;
      const leagueRoster = finalRosterByClubId.get(cid);
      let healed = roster;
      if (leagueRoster) {
        const differs =
          leagueRoster.length !== roster.length ||
          leagueRoster.some((p, i) => roster[i]?.id !== p.id);
        const polluted = roster.some((p) => !isRosterPlayer(p) || isForeignId(p.id, cid));
        const leagueRosterChanged = slots.some(
          (s) => s.club.id === cid && s.roster !== leagueRoster,
        );
        if (differs && (forceUclLeagueSync || polluted || leagueRosterChanged)) {
          healed = leagueRoster;
        }
      } else {
        const entryLeague = ucl.teams?.find((t) => t.club.id === cid)?.originLeagueId;
        healed = scrubStandaloneRoster(
          cid,
          uclClubById.get(cid) ?? EXTERNAL_CLUB_BY_ID.get(cid),
          !entryLeague || entryLeague === 'other' ? 'epl' : entryLeague,
          roster,
        );
      }
      if (healed === roster) continue;
      if (nextUclRosters === ucl.aiRosters) nextUclRosters = { ...ucl.aiRosters };
      nextUclRosters[cid] = healed;
      const leagueClub = leagueRoster ? finalClubById.get(cid) : undefined;
      nextUclClubs = nextUclClubs.map((c) =>
        c.id !== cid
          ? c
          : leagueClub
            ? { ...c, att: leagueClub.att, mid: leagueClub.mid, def: leagueClub.def }
            : recalculateClubStrengthFromRoster(c, healed),
      );
    }
    if (nextUclRosters !== ucl.aiRosters) {
      nextUcl = { ...ucl, clubs: nextUclClubs, aiRosters: nextUclRosters };
    }
  }

  // ── 4) Dynasty-carried rosters of the 16 external UCL clubs ──
  let nextExternalRosters = externalRosters;
  if (externalRosters) {
    for (const [cid, roster] of Object.entries(externalRosters)) {
      if (!Array.isArray(roster)) continue;
      const healed = scrubStandaloneRoster(cid, EXTERNAL_CLUB_BY_ID.get(cid), 'epl', roster);
      if (healed === roster) continue;
      const copy: Record<string, Player[]> =
        nextExternalRosters && nextExternalRosters !== externalRosters
          ? nextExternalRosters
          : { ...externalRosters };
      copy[cid] = healed;
      nextExternalRosters = copy;
    }
  }

  // ── 5) Sync `departedPlayerIds`: nobody living away from his catalog club (or retired) may be
  //       re-created for that club by any catalog-derived builder ──
  const prevDeparted = season.departedPlayerIds ?? [];
  const departed = new Set<string>(prevDeparted);
  for (const id of retired) departed.add(id);
  for (const id of season.releasedToFaIds ?? []) {
    if (ACTIVE_HOME_CLUB_BY_ID.has(id)) departed.add(id);
  }
  for (const p of season.freeAgentPool ?? []) {
    if (isRosterPlayer(p) && ACTIVE_HOME_CLUB_BY_ID.has(p.id)) departed.add(p.id);
  }
  for (const id of userOwnedIds) if (ACTIVE_HOME_CLUB_BY_ID.has(id)) departed.add(id);
  for (const [cid, roster] of finalRosterByClubId.entries()) {
    const clubName = finalClubById.get(cid)?.name;
    for (const p of roster) {
      if (!isRosterPlayer(p)) continue;
      const home = ACTIVE_HOME_CLUB_BY_ID.get(p.id);
      if (home !== undefined && home !== clubName) departed.add(p.id);
    }
  }
  const markStandalone = (cid: string, roster: readonly Player[] | undefined) => {
    if (cid === USER_CLUB_ID || finalRosterByClubId.has(cid)) return;
    for (const p of roster ?? []) {
      if (isRosterPlayer(p) && ACTIVE_HOME_CLUB_BY_ID.has(p.id)) departed.add(p.id);
    }
  };
  for (const [cid, roster] of Object.entries(nextUcl?.aiRosters ?? {})) markStandalone(cid, roster);
  for (const [cid, roster] of Object.entries(nextExternalRosters ?? {})) {
    markStandalone(cid, roster);
  }
  const departedChanged =
    departed.size !== prevDeparted.length || !Array.isArray(season.departedPlayerIds);

  if (
    nextAiRosters === season.aiRosters &&
    nextOtherLeagues === season.otherLeagues &&
    nextUcl === season.ucl &&
    !departedChanged
  ) {
    return { season, externalRosters: nextExternalRosters };
  }

  return {
    season: {
      ...season,
      clubs: nextClubs,
      aiRosters: nextAiRosters,
      otherLeagues: nextOtherLeagues,
      ucl: nextUcl,
      ...(departedChanged ? { departedPlayerIds: Array.from(departed) } : {}),
    },
    externalRosters: nextExternalRosters,
  };
}

/**
 * Single canonical sync + self-heal of the world-wide "one player id = one club" invariant.
 * Runs after every roster-changing action (transfer, sale, FA departure, offseason start,
 * new-season start, UCL entry) and on save load. Priority when the same id exists in 2+ places:
 * user squad > most recent transfer / grown copy > original-club catalog copy.
 * Returns the same `state` reference when nothing had to change.
 */
export function enforceGlobalPlayerUniqueness(
  state: GameState,
  options?: { forceUclLeagueSync?: boolean },
): GameState {
  if (!state.season) return state;

  // The user's own 16: a repeated id keeps its first slot only
  let starters = state.starters;
  let bench = state.bench;
  const seenUser = new Set<string>();
  const dedupeSlots = (slotsIn: (Player | null)[]): (Player | null)[] => {
    let out = slotsIn;
    slotsIn.forEach((p, i) => {
      if (!p) return;
      if (seenUser.has(p.id)) {
        if (out === slotsIn) out = [...slotsIn];
        out[i] = null;
      } else {
        seenUser.add(p.id);
      }
    });
    return out;
  };
  starters = dedupeSlots(state.starters ?? []);
  bench = dedupeSlots(state.bench ?? []);
  if (!Array.isArray(state.starters)) starters = state.starters;
  if (!Array.isArray(state.bench)) bench = state.bench;

  const retiredIds = state.dynasty?.retiredPlayerIds ?? [];
  const healed = enforceSeasonWorldUniqueness({
    season: state.season,
    userOwnedIds: seenUser,
    retiredPlayerIds: retiredIds,
    externalRosters: state.dynasty?.uclExternalRosters,
    forceUclLeagueSync: options?.forceUclLeagueSync,
  });

  // Offseason pools: a listed free agent / buyout target that is already owned elsewhere is void
  let nextOffseason = state.dynasty?.offseason;
  if (nextOffseason) {
    const retiredSet = new Set(retiredIds);
    const clubRosterIds = new Map<string, Set<string>>();
    const rosterHeldIds = new Set<string>();
    for (const slot of collectLeagueSlots(healed.season)) {
      const ids = new Set(slot.roster.map((p) => p.id));
      clubRosterIds.set(slot.club.id, ids);
      for (const id of ids) rosterHeldIds.add(id);
    }
    const bosman = nextOffseason.bosmanPool;
    const nextBosman = bosman?.filter(
      (fa) =>
        fa.status !== 'available' ||
        (!seenUser.has(fa.player.id) &&
          !retiredSet.has(fa.player.id) &&
          !rosterHeldIds.has(fa.player.id)),
    );
    const buyouts = nextOffseason.buyoutTargets;
    const nextBuyouts = buyouts?.filter(
      (t) =>
        t.status !== 'available' ||
        (!seenUser.has(t.player.id) &&
          !retiredSet.has(t.player.id) &&
          (clubRosterIds.get(t.club.id)?.has(t.player.id) ?? false)),
    );
    if (
      (bosman && nextBosman && nextBosman.length !== bosman.length) ||
      (buyouts && nextBuyouts && nextBuyouts.length !== buyouts.length)
    ) {
      nextOffseason = {
        ...nextOffseason,
        ...(nextBosman ? { bosmanPool: nextBosman } : {}),
        ...(nextBuyouts ? { buyoutTargets: nextBuyouts } : {}),
      };
    }
  }

  const squadChanged = starters !== state.starters || bench !== state.bench;
  const dynastyChanged =
    Boolean(state.dynasty) &&
    (healed.externalRosters !== state.dynasty?.uclExternalRosters ||
      nextOffseason !== state.dynasty?.offseason);
  if (!squadChanged && !dynastyChanged && healed.season === state.season) return state;

  return {
    ...state,
    ...(squadChanged ? { starters, bench } : {}),
    season: healed.season,
    ...(dynastyChanged && state.dynasty
      ? {
          dynasty: {
            ...state.dynasty,
            ...(healed.externalRosters ? { uclExternalRosters: healed.externalRosters } : {}),
            ...(nextOffseason !== state.dynasty.offseason ? { offseason: nextOffseason } : {}),
          },
        }
      : {}),
  };
}

/**
 * Cheap reference check used by the reducer: did this action touch any roster, the user squad,
 * the retired list or the exclusion list? Only then is the full invariant pass worth running.
 */
export function didWorldRostersChange(prev: GameState, next: GameState): boolean {
  if (prev === next || !next.season) return false;
  const a = prev.season;
  const b = next.season;
  if (!a) return true;
  if (
    prev.starters !== next.starters ||
    prev.bench !== next.bench ||
    a.aiRosters !== b.aiRosters ||
    a.departedPlayerIds !== b.departedPlayerIds ||
    a.freeAgentPool !== b.freeAgentPool ||
    a.releasedToFaIds !== b.releasedToFaIds ||
    a.academyYouth !== b.academyYouth ||
    a.loanedIn !== b.loanedIn ||
    a.ucl?.aiRosters !== b.ucl?.aiRosters ||
    prev.dynasty?.retiredPlayerIds !== next.dynasty?.retiredPlayerIds ||
    prev.dynasty?.uclExternalRosters !== next.dynasty?.uclExternalRosters ||
    prev.dynasty?.offseason?.bosmanPool !== next.dynasty?.offseason?.bosmanPool ||
    prev.dynasty?.offseason?.buyoutTargets !== next.dynasty?.offseason?.buyoutTargets
  ) {
    return true;
  }
  if (a.otherLeagues === b.otherLeagues) return false;
  const lids = new Set([
    ...Object.keys(a.otherLeagues ?? {}),
    ...Object.keys(b.otherLeagues ?? {}),
  ]) as Set<LeagueId>;
  for (const lid of lids) {
    if (a.otherLeagues?.[lid]?.aiRosters !== b.otherLeagues?.[lid]?.aiRosters) return true;
  }
  return false;
}
