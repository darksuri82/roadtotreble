import type {
  FormationId,
  GameState,
  LoanedPlayerRecord,
  OtherLeagueSeasonState,
  SeasonState,
} from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player, Position } from '../types/player';
import { FORMATIONS } from '../data/formations';
import { stripAwakeningForOtherClub } from './awakeningEngine';
import { clampMorale, createDefaultCondition } from './conditionEngine';
import {
  ACTIVE_PLAYERS,
  generateClubRotationPlayer,
  getClubRealDepthPool,
  pickReplacementForAiClub,
} from './dataLoader';
import { recalculateClubStrengthFromRoster } from './dynastyAgingEngine';
import {
  collectGlobalAllocatedIds,
  enforceGlobalPlayerUniqueness,
  findWorldDuplicatePlayerIds,
} from './globalPlayerUniqueness';
import { reoptimizeAiClubRoster } from './lineupOptimizer';
import { USER_CLUB_ID } from './matchEngine';
import { josa } from '../utils/josa';
import { countSquadGoalkeepers, countSquadPlayers, insertPlayerIntoEmptySlot } from './offseasonEngine';
import { computePlayerMarketValueM, computeSaleNetProceeds } from './transferEngine';
import {
  getAiSquadKeepIds,
  getQuarantinedUserDepartedIds,
  isUserDepartureQuarantined,
  recordUserDeparture,
} from './userDepartureEngine';

export const FLUID_MIN_SQUAD_SIZE = 14;
export const OFFSEASON_MIN_SQUAD_SIZE = 11;
export const FLUID_MAX_SQUAD_SIZE = 18;
export const REQUIRED_SQUAD_SIZE = 16;
export const AI_CLUB_SQUAD_SIZE = 16;

export interface GlobalRosterIntegrityReport {
  ok: boolean;
  duplicates: Array<{ playerId: string; locations: string[] }>;
  clubSizeViolations: Array<{ clubId: string; clubName: string; size: number }>;
  loanViolations: string[];
}

export interface MarketCloseGateResult {
  canClose: boolean;
  totalCount: number;
  gkCount: number;
  minRequired: number;
  maxAllowed: number;
  reason: string | null;
}

function isValidPlayer(p: Player | null | undefined): p is Player {
  return Boolean(p) && typeof p?.id === 'string' && p.id.length > 0;
}

export function isAcquiredInCurrentWindow(
  season: Pick<SeasonState, 'acquiredInCurrentWindowIds'> | null | undefined,
  playerId: string,
): boolean {
  if (!season?.acquiredInCurrentWindowIds?.length) return false;
  return season.acquiredInCurrentWindowIds.includes(playerId);
}

export function recordAcquiredInCurrentWindow(
  season: SeasonState,
  playerId: string,
): SeasonState {
  const prev = season.acquiredInCurrentWindowIds ?? [];
  if (prev.includes(playerId)) return season;
  return {
    ...season,
    acquiredInCurrentWindowIds: [...prev, playerId],
  };
}

export function stripLoanMetadata(player: Player): Player {
  if (
    !player.isLoanedIn &&
    !player.loanOriginClubId &&
    !player.loanOriginClubName &&
    !player.loanOriginLeagueId &&
    player.loanFeeM === undefined
  ) {
    return player;
  }
  const next: Player = { ...player };
  delete next.isLoanedIn;
  delete next.loanOriginClubId;
  delete next.loanOriginClubName;
  delete next.loanOriginLeagueId;
  delete next.loanFeeM;
  return next;
}

/** OVR the stand-in keeper is built around (he comes out at 68..73). */
const STAND_IN_KEEPER_LINE = 72;

function buildStandInGoalkeeper(
  state: GameState,
  season: SeasonState,
  blockedIds: ReadonlySet<string>,
): Player {
  const names = new Set([...state.starters, ...state.bench].filter(isValidPlayer).map((p) => p.name));
  const leagueId = season.leagueId;
  const line = STAND_IN_KEEPER_LINE;
  for (let attempt = 0; ; attempt += 1) {
    const keeper = generateClubRotationPlayer({
      club: { id: USER_CLUB_ID, name: state.userClub.name, att: line, mid: line, def: line },
      leagueId,
      subPosition: 'GK',
      seedKey: `stand-in-gk-s${season.seasonNumber ?? 1}-r${season.currentRound}-${attempt}`,
      excludeNames: names,
      rng: () => 0.5,
    });
    if (!blockedIds.has(keeper.id)) return { ...keeper, scoutNote: '소속 팀 없이 훈련하던 가상 선수' };
  }
}

export function preparePlayerForFreeAgent(player: Player): Player {
  const cleanLoan = stripLoanMetadata(player);
  const stripped = stripAwakeningForOtherClub(cleanLoan);
  return {
    ...stripped,
    club: '자유계약(FA)',
  };
}

function appendFormerClub(player: Player, newClubName: string): string[] | undefined {
  const prevClub = player.club;
  const base = player.formerClubs ? [...player.formerClubs] : [];
  if (
    prevClub &&
    prevClub !== newClubName &&
    prevClub !== '자유계약(FA)' &&
    prevClub !== 'FA' &&
    !base.includes(prevClub)
  ) {
    base.push(prevClub);
  }
  return base.length > 0 ? base : player.formerClubs;
}

/**
 * Returns true if `playerId` is the sole goalkeeper on `roster`.
 */
export function isSoleClubGoalkeeper(
  roster: readonly (Player | null | undefined)[],
  playerId: string,
): boolean {
  const valid = roster.filter(isValidPlayer);
  const target = valid.find((p) => p.id === playerId);
  if (!target || target.position !== 'GK') return false;
  const gkCount = valid.filter((p) => p.position === 'GK').length;
  return gkCount <= 1;
}

/**
 * Checks whether a user squad player can be sold or released during an open transfer market.
 */
export function canReleaseOrSellFromUserSquad(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  playerId: string,
  options?: {
    minSquadSize?: number;
    allowLoaned?: boolean;
    forCashSale?: boolean;
    acquiredInCurrentWindowIds?: readonly string[];
  },
): { allowed: boolean; reason?: string; blockedByCurrentWindowResale?: boolean } {
  const minSquadSize = options?.minSquadSize ?? FLUID_MIN_SQUAD_SIZE;
  const allowLoaned = options?.allowLoaned ?? false;
  const all = [...starters, ...bench].filter(isValidPlayer);
  const target = all.find((p) => p.id === playerId);
  if (!target) {
    return { allowed: false, reason: '이미 스쿼드에 없는 선수입니다.' };
  }
  if (!allowLoaned && target.isLoanedIn) {
    return {
      allowed: false,
      reason: '임대로 온 선수는 팔거나 내보낼 수 없습니다.',
    };
  }
  if (isSoleClubGoalkeeper(all, playerId)) {
    return {
      allowed: false,
      reason: '하나뿐인 골키퍼는 팔거나 내보낼 수 없습니다.',
    };
  }
  if (
    options?.forCashSale &&
    options?.acquiredInCurrentWindowIds?.includes(playerId)
  ) {
    return {
      allowed: false,
      blockedByCurrentWindowResale: true,
      reason:
        '이번 시장이나 시즌 중에 데려오거나 승격한 선수는 현금으로 팔 수 없습니다. (€0 방출은 가능)',
    };
  }
  if (all.length <= minSquadSize) {
    return {
      allowed: false,
      reason: `스쿼드는 ${minSquadSize}명보다 적을 수 없습니다.`,
    };
  }
  return { allowed: true };
}

/**
 * Inserts a player into the user's fluid squad (up to `maxSize`, default 18).
 * v12.91.0 a starter slot is only taken by a man of that line (exact position, then the same line);
 * otherwise the empty bench seat goes first, so a promoted goalkeeper never starts up front.
 * With no empty seat left the bench grows up to 7 slots (11+7=18).
 */
export function insertPlayerIntoFluidSquad(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  player: Player,
  maxSize = FLUID_MAX_SQUAD_SIZE,
  formation?: FormationId,
): { starters: (Player | null)[]; bench: (Player | null)[]; inserted: boolean } {
  const currentCount = countSquadPlayers(starters, bench);
  if (currentCount >= maxSize) {
    return { starters: [...starters], bench: [...bench], inserted: false };
  }
  const nextStarters = [...starters];
  const nextBench = [...bench];
  const existing = [...nextStarters, ...nextBench].some(
    (p) => p && p.id === player.id,
  );
  if (existing) {
    return { starters: nextStarters, bench: nextBench, inserted: false };
  }
  const isKeeper = player.position === 'GK';
  const slots = (formation ? FORMATIONS[formation] : undefined)?.slots;
  const onlyKeeperMismatchOpen =
    !nextBench.some((p) => p === null) &&
    nextStarters.every((p, i) => p !== null || ((slots ? slots[i]?.position === 'GK' : i === 0) !== isKeeper));
  if (!onlyKeeperMismatchOpen) {
    const placed = insertPlayerIntoEmptySlot(nextStarters, nextBench, player, formation);
    if (placed.inserted) return placed;
  }
  nextBench.push(player);
  return { starters: nextStarters, bench: nextBench, inserted: true };
}

/**
 * Removes a player by ID from starters or bench, trimming trailing overflow nulls past bench[4].
 */
export function removePlayerFromFluidSquad(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  playerId: string,
): { starters: (Player | null)[]; bench: (Player | null)[]; removed: Player | null } {
  let removed: Player | null = null;
  const nextStarters = starters.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  const nextBench = bench.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  // Trim null slots past standard 5-slot bench
  while (nextBench.length > 5 && nextBench[nextBench.length - 1] === null) {
    nextBench.pop();
  }
  return { starters: nextStarters, bench: nextBench, removed };
}

/**
 * Compacts any empty starter slots using bench players so closing a standard 16-man market
 * guarantees 11 filled starters + 5 filled bench slots with zero null holes.
 */
export function normalizeSquadTo16(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  isStoryMode = false,
): { starters: (Player | null)[]; bench: (Player | null)[] } {
  const nextStarters = [...starters];
  const benchPlayers = bench.filter(isValidPlayer);

  // Fill any null starter slots from bench (prefer GK if GK slot is null)
  for (let i = 0; i < nextStarters.length; i += 1) {
    if (nextStarters[i] !== null) continue;
    if (benchPlayers.length === 0) break;
    let pickIdx = 0;
    if (i === 0) {
      const gkIdx = benchPlayers.findIndex((p) => p.position === 'GK');
      if (gkIdx !== -1) pickIdx = gkIdx;
    }
    const [picked] = benchPlayers.splice(pickIdx, 1);
    nextStarters[i] = picked;
  }

  const targetBenchLen = isStoryMode ? Math.max(5, Math.min(7, benchPlayers.length)) : 5;
  const nextBench: (Player | null)[] = Array.from(
    { length: targetBenchLen },
    (_, i) => benchPlayers[i] ?? null,
  );
  return { starters: nextStarters, bench: nextBench };
}

/**
 * Validates whether the transfer market may be closed.
 * - Single Career / 3-Season Dynasty: strictly 16 players AND GK >= 1.
 * - Story Mode: 16..18 players (scenarios open with 17) AND GK >= 1.
 */
export function validateMarketCloseGate(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  isStoryMode = false,
): MarketCloseGateResult {
  const totalCount = countSquadPlayers(starters, bench);
  const gkCount = countSquadGoalkeepers(starters, bench);
  const minRequired = REQUIRED_SQUAD_SIZE;
  const maxAllowed = isStoryMode ? FLUID_MAX_SQUAD_SIZE : REQUIRED_SQUAD_SIZE;

  if (gkCount < 1) {
    return {
      canClose: false,
      totalCount,
      gkCount,
      minRequired,
      maxAllowed,
      reason: '골키퍼가 없습니다. 한 명은 있어야 이적시장을 닫을 수 있습니다.',
    };
  }
  if (totalCount < minRequired) {
    return {
      canClose: false,
      totalCount,
      gkCount,
      minRequired,
      maxAllowed,
      reason: `스쿼드가 ${totalCount}/${minRequired}명입니다. ${minRequired - totalCount}명을 더 데려와 주세요. 급하면 FA도 됩니다.`,
    };
  }
  if (totalCount > maxAllowed) {
    return {
      canClose: false,
      totalCount,
      gkCount,
      minRequired,
      maxAllowed,
      reason: `스쿼드가 ${totalCount}/${maxAllowed}명입니다. ${totalCount - maxAllowed}명을 팔거나 내보내 주세요.`,
    };
  }
  return {
    canClose: true,
    totalCount,
    gkCount,
    minRequired,
    maxAllowed,
    reason: null,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * v12.89 A player who left the user's club signs for a Big-5 club of his own level instead of
 * waiting in the free-agent pool. Deterministic (seeded by player and season). Clubs outside the
 * user's league come first, and only clubs he would really improve. Era Classics have no other club to join, so they
 * leave the market (their id stays blocked in `departedPlayerIds`).
 */
export function placeUserDepartedPlayerAtAiClub(
  season: SeasonState,
  player: Player,
  /** the club he agreed to join, when there is one */
  preferredClubId?: string,
): SeasonState {
  const withoutPool: SeasonState = {
    ...season,
    freeAgentPool: (season.freeAgentPool ?? []).filter((p) => p.id !== player.id),
    userReleasedFaIds: (season.userReleasedFaIds ?? []).filter((id) => id !== player.id),
    departedPlayerIds: Array.from(new Set([...(season.departedPlayerIds ?? []), player.id])),
  };
  if (player.isLegend) return withoutPool;

  const keepIds = getAiSquadKeepIds(season);
  interface Destination {
    club: Club;
    leagueId: LeagueId;
    roster: Player[];
    evictId: string | null;
    gap: number;
  }
  const options: Destination[] = [];
  const scan = (club: Club, leagueId: LeagueId, roster: Player[] | undefined) => {
    if (club.isUser || !roster || roster.length === 0) return;
    if (roster.some((p) => p.id === player.id)) return;
    const evict =
      roster.length < AI_CLUB_SQUAD_SIZE
        ? null
        : [...roster]
            .filter(
              (p) =>
                p.position === player.position &&
                !keepIds.has(p.id) &&
                !isSoleClubGoalkeeper(roster, p.id),
            )
            .sort((a, b) => a.ovr - b.ovr)[0];
    if (evict === undefined) return;
    const avg = (club.att + club.mid + club.def) / 3;
    const wouldImprove = !evict || evict.ovr <= player.ovr;
    options.push({
      club,
      leagueId,
      roster,
      evictId: evict?.id ?? null,
      gap: Math.abs(avg - player.ovr) + (wouldImprove ? 0 : 20),
    });
  };
  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {}) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    for (const club of bg?.clubs ?? []) scan(club, lid, bg?.aiRosters?.[club.id]);
  }
  if (options.length === 0 || (preferredClubId && !options.some((o) => o.club.id === preferredClubId))) {
    for (const club of season.clubs) scan(club, season.leagueId, season.aiRosters?.[club.id]);
  }
  if (options.length === 0) return withoutPool;

  options.sort((a, b) => a.gap - b.gap || a.club.id.localeCompare(b.club.id));
  const shortlist = options.slice(0, 8);
  const dest =
    options.find((o) => o.club.id === preferredClubId) ??
    shortlist[hashSeed(`user-left-${season.seasonNumber ?? 1}-${player.id}`) % shortlist.length];
  const evicted = dest.roster.find((p) => p.id === dest.evictId) ?? null;
  const base = stripAwakeningForOtherClub(stripLoanMetadata(player));
  const incoming: Player = {
    ...base,
    club: dest.club.name,
    leagueId: dest.leagueId,
    formerClubs: appendFormerClub(base, dest.club.name),
  };
  const placed = updateAiClubRosterInSeason({
    season: withoutPool,
    club: dest.club,
    leagueId: dest.leagueId,
    nextRoster: [...dest.roster.filter((p) => p.id !== dest.evictId), incoming],
  });
  return evicted
    ? addPlayerToFreeAgentPool(placed, evicted, { markRecentlyReleased: false })
    : placed;
}

/**
 * v12.89 The single way a player leaves the user's squad without a buyer: the departure is written
 * down first, so `addPlayerToFreeAgentPool` sends him to another club instead of the user's own
 * free-agent market. Story mode keeps its scripted free-agent pool.
 */
export function registerUserReleasedPlayer(
  state: Pick<GameState, 'storyMode'>,
  season: SeasonState,
  player: Player,
): SeasonState {
  return addPlayerToFreeAgentPool(
    state.storyMode ? season : recordUserDeparture(season, player.id),
    player,
  );
}

/** Name of the Big-5 club that holds `playerId`, for the message after a release. */
export function findAiClubNameHoldingPlayer(
  season: SeasonState | null | undefined,
  playerId: string,
): string | null {
  if (!season) return null;
  for (const club of season.clubs) {
    if (club.isUser) continue;
    if (season.aiRosters?.[club.id]?.some((p) => p.id === playerId)) return club.name;
  }
  for (const bg of Object.values(season.otherLeagues ?? {})) {
    for (const club of bg?.clubs ?? []) {
      if (bg?.aiRosters?.[club.id]?.some((p) => p.id === playerId)) return club.name;
    }
  }
  return null;
}

/** Tells the user where a released player went. */
export function buildReleaseMessage(
  season: SeasonState | null | undefined,
  player: Player,
): string {
  const clubName = findAiClubNameHoldingPlayer(season, player.id);
  return clubName
    ? `${josa(player.name, '을/를')} 내보냈습니다. 새 팀은 ${clubName}입니다.`
    : `${josa(player.name, '을/를')} 내보냈습니다.`;
}

/**
 * Removes every player still under the departure cooldown from the free-agent pool (old saves,
 * or a departure path that ran before the record was written) and finds each a new club.
 */
export function settleQuarantinedFreeAgents(state: GameState): GameState {
  const season = state.season;
  if (!season || state.storyMode) return state;
  const waiting = (season.freeAgentPool ?? []).filter((p) =>
    isUserDepartureQuarantined(season, p.id),
  );
  if (waiting.length === 0) return state;
  let nextSeason = season;
  for (const p of waiting) nextSeason = placeUserDepartedPlayerAtAiClub(nextSeason, p);
  return dedupeRosterPools({ ...state, season: nextSeason });
}

/** A release counts as recent for this many rounds. */
export const FA_FRESH_RELEASE_ROUNDS = 3;

export function isFreshFaRelease(
  season: Pick<SeasonState, 'faReleasedRoundById' | 'currentRound'>,
  playerId: string,
): boolean {
  const round = season.faReleasedRoundById?.[playerId];
  return typeof round === 'number' && season.currentRound - round <= FA_FRESH_RELEASE_ROUNDS;
}

/** The summer's releases are still recent when the new season kicks off (round 0); older ones are dropped. */
export function carryFreshFaReleasesToSeason(
  season: Pick<SeasonState, 'faReleasedRoundById' | 'currentRound'>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of Object.keys(season.faReleasedRoundById ?? {})) {
    if (isFreshFaRelease(season, id)) out[id] = 0;
  }
  return out;
}

/**
 * Registers a player cleanly into `season.freeAgentPool` & `season.releasedToFaIds`
 * without ever creating duplicate IDs. A player who recently left the user's club never enters the
 * pool: he is placed at another club (see `placeUserDepartedPlayerAtAiClub`).
 */
export function addPlayerToFreeAgentPool(
  season: SeasonState,
  player: Player,
  options?: { markRecentlyReleased?: boolean },
): SeasonState {
  if (isUserDepartureQuarantined(season, player.id)) {
    return placeUserDepartedPlayerAtAiClub(season, player);
  }
  const markRecentlyReleased = options?.markRecentlyReleased ?? true;
  const faPlayer = preparePlayerForFreeAgent(player);
  const prevPool = season.freeAgentPool ?? [];
  const nextPool = [
    ...prevPool.filter((p) => p.id !== faPlayer.id),
    faPlayer,
  ];
  const prevReleased = season.releasedToFaIds ?? [];
  const nextReleased = prevReleased.includes(faPlayer.id)
    ? prevReleased
    : [...prevReleased, faPlayer.id];
  const prevUserReleased = season.userReleasedFaIds ?? [];
  const nextUserReleased =
    markRecentlyReleased && !prevUserReleased.includes(faPlayer.id)
      ? [faPlayer.id, ...prevUserReleased]
      : prevUserReleased;
  const prevDeparted = season.departedPlayerIds ?? [];
  const nextDeparted = prevDeparted.includes(faPlayer.id)
    ? prevDeparted
    : [...prevDeparted, faPlayer.id];
  return {
    ...season,
    freeAgentPool: nextPool,
    releasedToFaIds: nextReleased,
    userReleasedFaIds: nextUserReleased,
    ...(markRecentlyReleased
      ? { faReleasedRoundById: { ...season.faReleasedRoundById, [faPlayer.id]: season.currentRound } }
      : {}),
    departedPlayerIds: nextDeparted,
  };
}

/**
 * Collects every player ID currently held across all 5 managed pools + retired/departed sets.
 */
export function collectAllManagedPlayerIds(state: GameState): Set<string> {
  const ids = collectGlobalAllocatedIds(state);
  const season = state.season;
  if (season) {
    for (const p of season.freeAgentPool ?? []) if (isValidPlayer(p)) ids.add(p.id);
    for (const id of season.releasedToFaIds ?? []) ids.add(id);
    for (const id of getQuarantinedUserDepartedIds(season)) ids.add(id);
    for (const p of season.academyYouth ?? []) if (isValidPlayer(p)) ids.add(p.id);
    for (const rec of season.loanedIn ?? []) ids.add(rec.playerId);
  }
  if (state.storyMode?.transferPoolClubs) {
    for (const entry of state.storyMode.transferPoolClubs) {
      for (const p of entry.roster) if (isValidPlayer(p)) ids.add(p.id);
    }
  }
  if (state.storyMode?.uclR16Prepared?.aiRosters) {
    for (const roster of Object.values(state.storyMode.uclR16Prepared.aiRosters)) {
      for (const p of roster ?? []) if (isValidPlayer(p)) ids.add(p.id);
    }
  }
  return ids;
}

/**
 * Picks a globally unallocated REAL player (from `ACTIVE_PLAYERS`) matching `targetPosition`
 * so a selling/loaning club immediately maintains a 16-man roster without duplicating any player
 * across user squad, 95 clubs, FA pool, academy, loans, or retired list.
 */
export function pickUnallocatedRealReplacement(params: {
  club: Club;
  leagueId: LeagueId;
  departedPlayer: Player;
  currentRoster: readonly Player[];
  excludeIds: Set<string>;
  round: number;
}): Player {
  const { club, leagueId, departedPlayer, currentRoster, excludeIds, round } = params;
  const blocked = new Set<string>(excludeIds);
  for (const p of currentRoster) blocked.add(p.id);
  blocked.add(departedPlayer.id);

  const targetPos: Position = departedPlayer.position;
  const clubAvg = Math.round((club.att + club.mid + club.def) / 3);
  const targetOvr = Math.max(70, Math.min(84, clubAvg - 1));

  // Priority 1: Unallocated real depth player from the same club
  const sameClubPool = getClubRealDepthPool(club.name, blocked).filter(
    (p) => p.position === targetPos,
  );
  if (sameClubPool.length > 0) {
    const picked = [...sameClubPool].sort(
      (a, b) => Math.abs(a.ovr - targetOvr) - Math.abs(b.ovr - targetOvr),
    )[0];
    return {
      ...picked,
      club: club.name,
      leagueId,
    };
  }

  // Priority 2: Unallocated real player from the same league matching position
  const sameLeaguePool = ACTIVE_PLAYERS.filter(
    (p) =>
      !blocked.has(p.id) &&
      p.position === targetPos &&
      p.leagueId === leagueId,
  );
  if (sameLeaguePool.length > 0) {
    const picked = [...sameLeaguePool].sort(
      (a, b) => Math.abs(a.ovr - targetOvr) - Math.abs(b.ovr - targetOvr),
    )[0];
    return {
      ...picked,
      club: club.name,
      leagueId,
      formerClubs: appendFormerClub(picked, club.name),
    };
  }

  // Priority 3: Any unallocated real player across all 5 leagues matching position
  const anyLeaguePool = ACTIVE_PLAYERS.filter(
    (p) => !blocked.has(p.id) && p.position === targetPos,
  );
  if (anyLeaguePool.length > 0) {
    const picked = [...anyLeaguePool].sort(
      (a, b) => Math.abs(a.ovr - targetOvr) - Math.abs(b.ovr - targetOvr),
    )[0];
    return {
      ...picked,
      club: club.name,
      leagueId,
      formerClubs: appendFormerClub(picked, club.name),
    };
  }

  // Ultimate fallback: club-affiliated rotation generator (guaranteed unique ID)
  return pickReplacementForAiClub({
    club,
    leagueId,
    departedPlayer,
    currentRoster: [...currentRoster],
    excludeIds: blocked,
    round,
  });
}

/** Usual make-up of a 16-man squad, used to find the line that is over-staffed. */
const BALANCED_16: Record<Position, number> = { GK: 2, DF: 5, MF: 5, FW: 4 };

function mostOverstaffedPosition(roster: readonly Player[]): Position {
  const surplus = (pos: Position) =>
    roster.filter((p) => p.position === pos).length - BALANCED_16[pos];
  return (['DF', 'MF', 'FW', 'GK'] as const).reduce<Position>(
    (best, pos) => (surplus(pos) > surplus(best) ? pos : best),
    'DF',
  );
}

/**
 * Trims an AI club's roster down to `targetSize` (16), evicting the lowest-OVR same-position
 * surplus player(s) first (never evicting `protectedPlayerId` or the club's sole GK).
 * - `preferredPosition: null` picks the over-staffed line each time.
 * - `avoidIds` are only evicted when nobody else can leave.
 */
export function trimAiClubSurplusTo16(
  roster: readonly Player[],
  preferredPosition: Position | null,
  protectedPlayerId?: string,
  targetSize = AI_CLUB_SQUAD_SIZE,
  avoidIds?: ReadonlySet<string>,
): { kept: Player[]; evicted: Player[] } {
  const working = [...roster];
  const evicted: Player[] = [];

  while (working.length > targetSize) {
    const gkCount = working.filter((p) => p.position === 'GK').length;
    const isRemovable = (p: Player) => {
      if (protectedPlayerId && p.id === protectedPlayerId) return false;
      if (p.position === 'GK' && gkCount <= 1) return false;
      return true;
    };

    const cutPosition = preferredPosition ?? mostOverstaffedPosition(working);
    const removable = working.filter(isRemovable).sort((a, b) => a.ovr - b.ovr);
    const free = avoidIds ? removable.filter((p) => !avoidIds.has(p.id)) : removable;
    const victim =
      free.find((p) => p.position === cutPosition) ?? free[0] ?? removable[0];
    if (!victim) break;
    const idx = working.findIndex((p) => p.id === victim.id);
    if (idx === -1) break;
    working.splice(idx, 1);
    evicted.push(victim);
  }

  return { kept: working, evicted };
}

export function findAiClubRosterInSeason(
  season: SeasonState,
  clubId: string,
): { club: Club; leagueId: LeagueId; roster: Player[] } | null {
  const leagueClub = season.clubs.find((c) => !c.isUser && c.id === clubId);
  if (leagueClub && season.aiRosters[clubId]) {
    return {
      club: leagueClub,
      leagueId: season.leagueId,
      roster: season.aiRosters[clubId],
    };
  }
  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {}) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg?.aiRosters) continue;
    const club = bg.clubs.find((c) => c.id === clubId);
    if (club && bg.aiRosters[clubId]) {
      return { club, leagueId: lid, roster: bg.aiRosters[clubId] };
    }
  }
  return null;
}

export function updateAiClubRosterInSeason(params: {
  season: SeasonState;
  club: Club;
  leagueId: LeagueId;
  nextRoster: Player[];
}): SeasonState {
  const { season, club, leagueId, nextRoster } = params;
  const optimized = reoptimizeAiClubRoster({
    roster: nextRoster,
    formation: club.formation,
    managerTraitId: club.manager?.traitId ?? null,
  });
  const nextClub = recalculateClubStrengthFromRoster(club, optimized);

  let nextSeason = season;
  if (leagueId === season.leagueId && season.aiRosters[club.id]) {
    nextSeason = {
      ...nextSeason,
      clubs: nextSeason.clubs.map((c) => (c.id === club.id ? nextClub : c)),
      aiRosters: {
        ...nextSeason.aiRosters,
        [club.id]: optimized,
      },
    };
  } else {
    const bg = nextSeason.otherLeagues?.[leagueId];
    if (bg?.aiRosters?.[club.id]) {
      nextSeason = {
        ...nextSeason,
        otherLeagues: {
          ...nextSeason.otherLeagues,
          [leagueId]: {
            ...bg,
            clubs: bg.clubs.map((c) => (c.id === club.id ? nextClub : c)),
            aiRosters: {
              ...bg.aiRosters,
              [club.id]: optimized,
            },
          },
        },
      };
    }
  }

  if (nextSeason.ucl?.aiRosters?.[club.id]) {
    nextSeason = {
      ...nextSeason,
      ucl: {
        ...nextSeason.ucl,
        clubs: nextSeason.ucl.clubs.map((c) =>
          c.id === club.id
            ? { ...c, att: nextClub.att, mid: nextClub.mid, def: nextClub.def }
            : c,
        ),
        aiRosters: {
          ...nextSeason.ucl.aiRosters,
          [club.id]: optimized,
        },
      },
    };
  }

  return nextSeason;
}

/**
 * Global ownership integrity validator covering ALL 5 managed pools:
 * 1) `userSquad` (starters + bench)
 * 2) `allLeagueClubs` (95 Big-5 clubs + UCL rosters + external UCL clubs)
 * 3) `freeAgentPool`
 * 4) `academyYouth`
 * 5) `loanOriginRecords` (`season.loanedIn`)
 */
export function assertGlobalRosterIntegrity(
  state: GameState,
): GlobalRosterIntegrityReport {
  const baseDuplicates = findWorldDuplicatePlayerIds(state);
  const locations = new Map<string, Set<string>>();
  const add = (id: string, loc: string) => {
    const set = locations.get(id);
    if (set) set.add(loc);
    else locations.set(id, new Set([loc]));
  };

  for (const dup of baseDuplicates) {
    for (const loc of dup.locations) add(dup.playerId, loc);
  }

  const userSquad = [...(state.starters ?? []), ...(state.bench ?? [])].filter(
    isValidPlayer,
  );
  const userIds = new Set<string>();
  for (const p of userSquad) {
    add(p.id, userIds.has(p.id) ? 'user#repeat' : 'user');
    userIds.add(p.id);
  }

  const season = state.season;
  const clubSizeViolations: Array<{ clubId: string; clubName: string; size: number }> = [];
  const loanViolations: string[] = [];

  if (season) {
    const inspectClub = (club: Club, roster: Player[] | undefined) => {
      if (!roster) return;
      const seen = new Set<string>();
      for (const p of roster) {
        if (!isValidPlayer(p)) continue;
        add(p.id, seen.has(p.id) ? `club:${club.id}#repeat` : `club:${club.id}`);
        seen.add(p.id);
      }
      if (!state.storyMode && roster.length !== AI_CLUB_SQUAD_SIZE) {
        clubSizeViolations.push({
          clubId: club.id,
          clubName: club.name,
          size: roster.length,
        });
      }
    };

    for (const club of season.clubs ?? []) {
      if (club.isUser) continue;
      inspectClub(club, season.aiRosters?.[club.id]);
    }
    for (const bg of Object.values(season.otherLeagues ?? {})) {
      if (!bg?.aiRosters) continue;
      for (const club of bg.clubs ?? []) {
        inspectClub(club, bg.aiRosters[club.id]);
      }
    }

    const seenFa = new Set<string>();
    for (const p of season.freeAgentPool ?? []) {
      if (!isValidPlayer(p)) continue;
      add(p.id, seenFa.has(p.id) ? 'freeAgentPool#repeat' : 'freeAgentPool');
      seenFa.add(p.id);
    }

    const seenAcad = new Set<string>();
    for (const p of season.academyYouth ?? []) {
      if (!isValidPlayer(p)) continue;
      add(p.id, seenAcad.has(p.id) ? 'academyYouth#repeat' : 'academyYouth');
      seenAcad.add(p.id);
    }

    for (const id of state.dynasty?.retiredPlayerIds ?? []) {
      if (locations.has(id)) add(id, 'retired');
    }

    // Validate loanOriginRecords consistency
    const loanedInMap = new Map(
      (season.loanedIn ?? []).map((rec) => [rec.playerId, rec]),
    );
    for (const p of userSquad) {
      if (p.isLoanedIn && !loanedInMap.has(p.id)) {
        loanViolations.push(`user player ${p.id} has isLoanedIn=true but missing loanedIn record`);
      }
    }
    for (const rec of season.loanedIn ?? []) {
      const inUser = userSquad.find((p) => p.id === rec.playerId);
      if (!inUser || !inUser.isLoanedIn) {
        loanViolations.push(`loanedIn record ${rec.playerId} not present as loaned player in userSquad`);
      }
    }
  }

  const duplicates: Array<{ playerId: string; locations: string[] }> = [];
  for (const [playerId, set] of locations.entries()) {
    if (set.size > 1) {
      duplicates.push({ playerId, locations: [...set].sort() });
    }
  }

  return {
    ok:
      duplicates.length === 0 &&
      clubSizeViolations.length === 0 &&
      loanViolations.length === 0,
    duplicates,
    clubSizeViolations,
    loanViolations,
  };
}

/**
 * Atomic cross-pool deduplicator guaranteeing ZERO duplicate player IDs across:
 * `userSquad` > `allLeagueClubs` > `freeAgentPool` > `academyYouth`, plus `loanedIn` sync.
 */
export function dedupeRosterPools(
  state: GameState,
  options?: { forceUclLeagueSync?: boolean },
): GameState {
  if (!state.season) return state;

  // 1) Heal user squad + all Big-5/UCL/external clubs + departedPlayerIds (skip story-era clubs for catalog uniqueness)
  const afterWorld = state.storyMode
    ? state
    : enforceGlobalPlayerUniqueness(state, options);

  const season = afterWorld.season;
  if (!season) return afterWorld;

  const userSquad = [
    ...(afterWorld.starters ?? []),
    ...(afterWorld.bench ?? []),
  ].filter(isValidPlayer);
  const userIds = new Set(userSquad.map((p) => p.id));
  const retiredIds = new Set(afterWorld.dynasty?.retiredPlayerIds ?? []);

  const clubHeldIds = new Set<string>();
  for (const club of season.clubs ?? []) {
    if (club.isUser) continue;
    for (const p of season.aiRosters?.[club.id] ?? []) {
      if (isValidPlayer(p)) clubHeldIds.add(p.id);
    }
  }
  for (const bg of Object.values(season.otherLeagues ?? {})) {
    for (const roster of Object.values(bg?.aiRosters ?? {})) {
      for (const p of roster ?? []) if (isValidPlayer(p)) clubHeldIds.add(p.id);
    }
  }
  for (const [cid, roster] of Object.entries(season.ucl?.aiRosters ?? {})) {
    if (cid === USER_CLUB_ID) continue;
    for (const p of roster ?? []) if (isValidPlayer(p)) clubHeldIds.add(p.id);
  }
  for (const roster of Object.values(afterWorld.dynasty?.uclExternalRosters ?? {})) {
    for (const p of roster ?? []) if (isValidPlayer(p)) clubHeldIds.add(p.id);
  }
  for (const entry of afterWorld.storyMode?.transferPoolClubs ?? []) {
    for (const p of entry.roster ?? []) if (isValidPlayer(p)) clubHeldIds.add(p.id);
  }
  for (const roster of Object.values(afterWorld.storyMode?.uclR16Prepared?.aiRosters ?? {})) {
    for (const p of roster ?? []) if (isValidPlayer(p)) clubHeldIds.add(p.id);
  }

  // 2) Dedupe `freeAgentPool`: remove anyone held by user, any club, or retired
  const prevFa = season.freeAgentPool ?? [];
  const seenFa = new Set<string>();
  const nextFa: Player[] = [];
  for (const p of prevFa) {
    if (!isValidPlayer(p)) continue;
    if (seenFa.has(p.id) || userIds.has(p.id) || clubHeldIds.has(p.id) || retiredIds.has(p.id)) {
      continue;
    }
    seenFa.add(p.id);
    nextFa.push(p);
  }
  const faChanged =
    nextFa.length !== prevFa.length ||
    nextFa.some((p, i) => prevFa[i]?.id !== p.id);

  // 3) Dedupe `academyYouth`
  const prevAcad = season.academyYouth ?? [];
  const seenAcad = new Set<string>();
  const nextAcad: Player[] = [];
  for (const p of prevAcad) {
    if (!isValidPlayer(p)) continue;
    if (
      seenAcad.has(p.id) ||
      userIds.has(p.id) ||
      clubHeldIds.has(p.id) ||
      seenFa.has(p.id) ||
      retiredIds.has(p.id)
    ) {
      continue;
    }
    seenAcad.add(p.id);
    nextAcad.push(p);
  }
  const acadChanged =
    nextAcad.length !== prevAcad.length ||
    nextAcad.some((p, i) => prevAcad[i]?.id !== p.id);

  // 4) Sync `loanedIn` records with user squad
  const prevLoans = season.loanedIn ?? [];
  const seenLoanIds = new Set<string>();
  const nextLoans: LoanedPlayerRecord[] = [];
  for (const rec of prevLoans) {
    if (seenLoanIds.has(rec.playerId)) continue;
    const inUser = userSquad.find((p) => p.id === rec.playerId && p.isLoanedIn);
    if (!inUser) continue;
    seenLoanIds.add(rec.playerId);
    nextLoans.push(rec);
  }
  const loansChanged =
    nextLoans.length !== prevLoans.length ||
    nextLoans.some((r, i) => prevLoans[i]?.playerId !== r.playerId);

  if (!faChanged && !acadChanged && !loansChanged) {
    return afterWorld;
  }

  return {
    ...afterWorld,
    season: {
      ...season,
      ...(faChanged ? { freeAgentPool: nextFa } : {}),
      ...(acadChanged ? { academyYouth: nextAcad } : {}),
      ...(loansChanged ? { loanedIn: nextLoans } : {}),
    },
  };
}

/**
 * Atomic Release -> FA Pool pipeline.
 * Removes a player from the user's squad and immediately registers them in `season.freeAgentPool`.
 */
export function executeUserReleaseToFa(
  state: GameState,
  playerId: string,
  options?: { minSquadSize?: number },
): { state: GameState; releasedPlayer: Player | null; error?: string } {
  if (!state.season) {
    return { state, releasedPlayer: null, error: '시즌 정보를 불러오지 못했습니다. 화면을 닫았다가 다시 열어 주세요.' };
  }
  const guard = canReleaseOrSellFromUserSquad(state.starters, state.bench, playerId, {
    minSquadSize: options?.minSquadSize ?? FLUID_MIN_SQUAD_SIZE,
  });
  if (!guard.allowed) {
    return { state, releasedPlayer: null, error: guard.reason };
  }

  const removed = removePlayerFromFluidSquad(state.starters, state.bench, playerId);
  if (!removed.removed) {
    return { state, releasedPlayer: null, error: '이미 스쿼드에 없는 선수입니다. 다시 골라 주세요.' };
  }

  const nextSeason = registerUserReleasedPlayer(state, state.season, removed.removed);
  const nextState = dedupeRosterPools({
    ...state,
    starters: removed.starters,
    bench: removed.bench,
    season: nextSeason,
  });
  return { state: nextState, releasedPlayer: removed.removed };
}

/**
 * Atomic Cash Sale -> Buying Club (+16-man surplus trim to FA Pool).
 */
export function executeUserSellToAiClub(
  state: GameState,
  params: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    cashM: number;
    minSquadSize?: number;
  },
): {
  state: GameState;
  soldPlayer: Player | null;
  evictedToFa: Player[];
  grossCashM?: number;
  commissionFeeM?: number;
  netCashM?: number;
  error?: string;
} {
  if (!state.season) {
    return {
      state,
      soldPlayer: null,
      evictedToFa: [],
      error: '시즌 정보를 불러오지 못했습니다. 화면을 닫았다가 다시 열어 주세요.',
    };
  }
  const guard = canReleaseOrSellFromUserSquad(
    state.starters,
    state.bench,
    params.playerId,
    {
      minSquadSize: params.minSquadSize ?? FLUID_MIN_SQUAD_SIZE,
      forCashSale: true,
      acquiredInCurrentWindowIds: state.season.acquiredInCurrentWindowIds,
    },
  );
  if (!guard.allowed) {
    return { state, soldPlayer: null, evictedToFa: [], error: guard.reason };
  }

  const removed = removePlayerFromFluidSquad(
    state.starters,
    state.bench,
    params.playerId,
  );
  if (!removed.removed) {
    return {
      state,
      soldPlayer: null,
      evictedToFa: [],
      error: '이미 스쿼드에 없는 선수입니다. 다시 골라 주세요.',
    };
  }

  const soldClean = stripAwakeningForOtherClub(stripLoanMetadata(removed.removed));
  const movedPlayer: Player = {
    ...soldClean,
    club: params.buyingClub.name,
    leagueId: params.buyingLeagueId,
    formerClubs: appendFormerClub(soldClean, params.buyingClub.name),
  };

  let nextSeason = state.storyMode
    ? state.season
    : recordUserDeparture(state.season, movedPlayer.id);
  const evictedToFa: Player[] = [];
  const existingClubEntry = findAiClubRosterInSeason(nextSeason, params.buyingClub.id);

  if (existingClubEntry) {
    const withoutDup = existingClubEntry.roster.filter((p) => p.id !== movedPlayer.id);
    const merged = [...withoutDup, movedPlayer];
    const trimmed = trimAiClubSurplusTo16(
      merged,
      movedPlayer.position,
      movedPlayer.id,
      AI_CLUB_SQUAD_SIZE,
      getAiSquadKeepIds(nextSeason),
    );
    nextSeason = updateAiClubRosterInSeason({
      season: nextSeason,
      club: existingClubEntry.club,
      leagueId: existingClubEntry.leagueId,
      nextRoster: trimmed.kept,
    });
    for (const surplus of trimmed.evicted) {
      nextSeason = addPlayerToFreeAgentPool(nextSeason, surplus);
      evictedToFa.push(surplus);
    }
  } else if (state.storyMode?.transferPoolClubs) {
    // Story Mode foreign club sale
    const poolIdx = state.storyMode.transferPoolClubs.findIndex(
      (e) => e.club.id === params.buyingClub.id,
    );
    if (poolIdx !== -1) {
      const entry = state.storyMode.transferPoolClubs[poolIdx];
      const merged = [
        ...entry.roster.filter((p) => p.id !== movedPlayer.id),
        movedPlayer,
      ];
      const trimmed = trimAiClubSurplusTo16(
        merged,
        movedPlayer.position,
        movedPlayer.id,
        Math.max(entry.roster.length, AI_CLUB_SQUAD_SIZE),
      );
      for (const surplus of trimmed.evicted) {
        nextSeason = addPlayerToFreeAgentPool(nextSeason, surplus);
        evictedToFa.push(surplus);
      }
      const nextPoolClubs = state.storyMode.transferPoolClubs.map((e, idx) =>
        idx === poolIdx ? { ...e, roster: trimmed.kept } : e,
      );
      state = {
        ...state,
        storyMode: {
          ...state.storyMode,
          transferPoolClubs: nextPoolClubs,
        },
      };
    }
  }

  // v12.12.0: Credit net cash proceeds after 15% transfer commission (agent/solidarity/settlement)
  const proceeds = computeSaleNetProceeds(params.cashM);
  const nextBudget = nextSeason.budgetState
    ? {
        ...nextSeason.budgetState,
        transferCashM: nextSeason.budgetState.transferCashM + proceeds.netProceedsM,
      }
    : undefined;

  const prevDeparted = nextSeason.departedPlayerIds ?? [];
  const nextDeparted = prevDeparted.includes(movedPlayer.id)
    ? prevDeparted
    : [...prevDeparted, movedPlayer.id];

  nextSeason = {
    ...nextSeason,
    ...(nextBudget ? { budgetState: nextBudget } : {}),
    departedPlayerIds: nextDeparted,
  };

  const nextState = dedupeRosterPools({
    ...state,
    starters: removed.starters,
    bench: removed.bench,
    season: nextSeason,
  });

  return {
    state: nextState,
    soldPlayer: removed.removed,
    evictedToFa,
    grossCashM: proceeds.grossFeeM,
    commissionFeeM: proceeds.commissionFeeM,
    netCashM: proceeds.netProceedsM,
  };
}

/**
 * Atomic Cash Buy OR 6-Month Loan from another club.
 * - Blocks buying/loaning a selling club's sole GK.
 * - Removes player from selling club & immediately refills with an unallocated real player (maintains 16).
 * - Inserts player into user fluid squad (up to 18).
 * - Deducts fee, applies optional initial morale penalty, records `loanedIn` if loan.
 */
export function executeUserAcquireFromAiClub(
  state: GameState,
  params: {
    targetPlayer: Player;
    sellingClub: Club;
    sellingLeagueId: LeagueId;
    feeM: number;
    isLoan?: boolean;
    initialMoralePenalty?: -1 | -2;
    isBargainDeal?: boolean;
  },
): {
  state: GameState;
  acquiredPlayer: Player | null;
  replacementPlayer: Player | null;
  error?: string;
} {
  if (!state.season) {
    return {
      state,
      acquiredPlayer: null,
      replacementPlayer: null,
      error: '시즌 정보를 불러오지 못했습니다. 화면을 닫았다가 다시 열어 주세요.',
    };
  }
  const currentCount = countSquadPlayers(state.starters, state.bench);
  if (currentCount >= FLUID_MAX_SQUAD_SIZE) {
    return {
      state,
      acquiredPlayer: null,
      replacementPlayer: null,
      error: `스쿼드 ${FLUID_MAX_SQUAD_SIZE}명이 꽉 찼습니다. 먼저 한 명을 팔거나 내보내 주세요.`,
    };
  }
  const safeFee = Math.max(0, Math.round(params.feeM));
  const availableCash = state.season.budgetState?.transferCashM ?? 0;
  if (availableCash < safeFee) {
    return {
      state,
      acquiredPlayer: null,
      replacementPlayer: null,
      error: `이적 자금이 모자랍니다. 필요 €${safeFee}M, 보유 €${availableCash}M.`,
    };
  }

  // Locate selling club roster & verify sole GK protection
  let nextSeason = state.season;
  let nextStoryMode = state.storyMode;
  let replacementPlayer: Player | null = null;

  const clubEntry = findAiClubRosterInSeason(nextSeason, params.sellingClub.id);
  const blockedIds = collectAllManagedPlayerIds(state);
  blockedIds.add(params.targetPlayer.id);

  if (clubEntry) {
    if (isSoleClubGoalkeeper(clubEntry.roster, params.targetPlayer.id)) {
      return {
        state,
        acquiredPlayer: null,
        replacementPlayer: null,
        error: '상대 팀에 하나뿐인 골키퍼라 데려올 수 없습니다.',
      };
    }
    const remaining = clubEntry.roster.filter((p) => p.id !== params.targetPlayer.id);
    if (remaining.length < clubEntry.roster.length) {
      const rep = pickUnallocatedRealReplacement({
        club: clubEntry.club,
        leagueId: clubEntry.leagueId,
        departedPlayer: params.targetPlayer,
        currentRoster: remaining,
        excludeIds: blockedIds,
        round: nextSeason.currentRound,
      });
      blockedIds.add(rep.id);
      replacementPlayer = rep;
      nextSeason = updateAiClubRosterInSeason({
        season: nextSeason,
        club: clubEntry.club,
        leagueId: clubEntry.leagueId,
        nextRoster: [...remaining, rep],
      });
    }
  } else if (nextStoryMode?.transferPoolClubs) {
    const poolIdx = nextStoryMode.transferPoolClubs.findIndex(
      (e) => e.club.id === params.sellingClub.id,
    );
    if (poolIdx !== -1) {
      const entry = nextStoryMode.transferPoolClubs[poolIdx];
      if (isSoleClubGoalkeeper(entry.roster, params.targetPlayer.id)) {
        return {
          state,
          acquiredPlayer: null,
          replacementPlayer: null,
          error: '상대 팀에 하나뿐인 골키퍼라 데려올 수 없습니다.',
        };
      }
      const remaining = entry.roster.filter((p) => p.id !== params.targetPlayer.id);
      nextStoryMode = {
        ...nextStoryMode,
        transferPoolClubs: nextStoryMode.transferPoolClubs.map((e, idx) =>
          idx === poolIdx ? { ...e, roster: remaining } : e,
        ),
      };
    }
  }

  const basePlayer = stripLoanMetadata(params.targetPlayer);
  const acquiredSeasonNumber =
    state.dynasty?.offseason?.targetSeasonNumber ?? nextSeason.seasonNumber ?? 1;
  const acquiredPlayer: Player = {
    ...basePlayer,
    club: state.userClub.name,
    leagueId: nextSeason.leagueId,
    formerClubs: appendFormerClub(basePlayer, state.userClub.name),
    acquiredSeasonNumber,
    acquiredVia:
      params.isBargainDeal || params.initialMoralePenalty ? 'bargain' : 'transfer',
    ...(params.isLoan
      ? {
          isLoanedIn: true,
          loanOriginClubId: params.sellingClub.id,
          loanOriginClubName: params.sellingClub.name,
          loanOriginLeagueId: params.sellingLeagueId,
          loanFeeM: safeFee,
        }
      : {}),
  };

  const inserted = insertPlayerIntoFluidSquad(
    state.starters,
    state.bench,
    acquiredPlayer,
    FLUID_MAX_SQUAD_SIZE,
    state.formation,
  );
  if (!inserted.inserted) {
    return {
      state,
      acquiredPlayer: null,
      replacementPlayer: null,
      error: '이미 있는 선수이거나 스쿼드가 꽉 찼습니다. 한 명을 내보낸 뒤 다시 시도해 주세요.',
    };
  }

  const nextBudget = nextSeason.budgetState
    ? {
        ...nextSeason.budgetState,
        transferCashM: Math.max(0, nextSeason.budgetState.transferCashM - safeFee),
      }
    : undefined;

  const prevLoans = nextSeason.loanedIn ?? [];
  const nextLoans: LoanedPlayerRecord[] = params.isLoan
    ? [
        ...prevLoans.filter((l) => l.playerId !== acquiredPlayer.id),
        {
          playerId: acquiredPlayer.id,
          playerName: acquiredPlayer.name,
          originClubId: params.sellingClub.id,
          originClubName: params.sellingClub.name,
          originLeagueId: params.sellingLeagueId,
          loanFeeM: safeFee,
          loanedRound: nextSeason.currentRound,
        },
      ]
    : prevLoans;

  const nextConditions = { ...nextSeason.playerConditions };
  if (params.initialMoralePenalty) {
    const existingCond = nextConditions[acquiredPlayer.id] ?? createDefaultCondition();
    nextConditions[acquiredPlayer.id] = {
      ...existingCond,
      morale: clampMorale(existingCond.morale + params.initialMoralePenalty),
    };
  }

  // Ensure acquired player is removed from freeAgentPool if somehow present
  const nextFa = (nextSeason.freeAgentPool ?? []).filter(
    (p) => p.id !== acquiredPlayer.id,
  );
  const prevDeparted = nextSeason.departedPlayerIds ?? [];
  const nextDeparted = prevDeparted.includes(acquiredPlayer.id)
    ? prevDeparted
    : [...prevDeparted, acquiredPlayer.id];

  nextSeason = recordAcquiredInCurrentWindow(
    {
      ...nextSeason,
      ...(nextBudget ? { budgetState: nextBudget } : {}),
      freeAgentPool: nextFa,
      loanedIn: nextLoans,
      playerConditions: nextConditions,
      departedPlayerIds: nextDeparted,
    },
    acquiredPlayer.id,
  );

  const nextState = dedupeRosterPools({
    ...state,
    starters: inserted.starters,
    bench: inserted.bench,
    season: nextSeason,
    ...(nextStoryMode !== state.storyMode ? { storyMode: nextStoryMode } : {}),
  });

  return {
    state: nextState,
    acquiredPlayer,
    replacementPlayer,
  };
}

/**
 * Atomic Free Agent signing from `season.freeAgentPool` (including €0 emergency anti-softlock).
 * v12.6.2 STRICT BALANCE RULES:
 * - `emergencyFree: true` (€0) is STRICTLY capped at OVR 72..76 (NEVER OVR 77+, NEVER drama-shock stars!).
 * - Drama Shock stars (OVR 83..86) ALWAYS require €16M..€26M signing bonus + initial morale -2.
 * - Released OVR 82+ players ALWAYS require 35~45% market value (min €14M+).
 * - General FA OVR 77..79 (€6M..€8M) and 32+ Veteran OVR 80..81 (€8M..€11M) are NEVER €0 free.
 */
export function executeUserSignFromFreeAgentPool(
  state: GameState,
  params: {
    playerId?: string;
    feeM?: number;
    emergencyFree?: boolean;
    preferredPosition?: Position;
  },
): { state: GameState; signedPlayer: Player | null; error?: string } {
  if (!state.season) {
    return { state, signedPlayer: null, error: '시즌 정보를 불러오지 못했습니다. 화면을 닫았다가 다시 열어 주세요.' };
  }
  const currentCount = countSquadPlayers(state.starters, state.bench);
  if (currentCount >= FLUID_MAX_SQUAD_SIZE) {
    return {
      state,
      signedPlayer: null,
      error: `스쿼드 ${FLUID_MAX_SQUAD_SIZE}명이 꽉 찼습니다.`,
    };
  }

  const faPool = (state.season.freeAgentPool ?? []).filter(
    (p) => !isUserDepartureQuarantined(state.season, p.id),
  );
  const market = state.season.alwaysFaMarket;
  const dramaById = market?.dramaShockById ?? {};
  const emergencySlotIds = new Set<string>([
    ...(market?.emergencyFreePlayerId ? [market.emergencyFreePlayerId] : []),
    ...(market?.emergencyFreePlayerIds ?? []),
  ]);
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  const desiredPos: Position | undefined =
    params.preferredPosition ?? (gkCount < 1 ? 'GK' : undefined);

  let chosen: Player | null = null;
  if (params.playerId) {
    chosen = faPool.find((p) => p.id === params.playerId) ?? null;
  } else if (params.emergencyFree) {
    // STRICT: €0 emergency anti-softlock ONLY picks non-drama players with OVR 72..76!
    const eligiblePool = faPool.filter(
      (p) => !dramaById[p.id] && p.ovr <= 76 && (!desiredPos || p.position === desiredPos),
    );
    chosen =
      [...eligiblePool].sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  } else if (desiredPos) {
    chosen =
      [...faPool]
        .filter((p) => !dramaById[p.id] && p.position === desiredPos && p.ovr <= 79)
        .sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  }
  if (!chosen && !params.playerId && !params.emergencyFree && faPool.length > 0 && !desiredPos) {
    chosen =
      [...faPool]
        .filter((p) => !dramaById[p.id] && p.ovr <= 79)
        .sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  }

  // Emergency fallback: if FA pool has no suitable OVR <= 76 player, draw an unallocated real player strictly in OVR 72..76
  if (!chosen && params.emergencyFree) {
    const blocked = collectAllManagedPlayerIds(state);
    const targetPos: Position = desiredPos ?? 'MF';
    const candidates = ACTIVE_PLAYERS.filter(
      (p) => !p.isLegend && !blocked.has(p.id) && p.position === targetPos && p.ovr >= 72 && p.ovr <= 76,
    ).sort((a, b) => b.ovr - a.ovr);
    const fallbackLow = ACTIVE_PLAYERS.filter(
      (p) => !p.isLegend && !blocked.has(p.id) && p.position === targetPos && p.ovr <= 76,
    ).sort((a, b) => b.ovr - a.ovr);
    chosen = candidates[0] ?? fallbackLow[0] ?? null;
    // v15.4 every real keeper is taken: a stand-in, so a squad without a goalkeeper is never stuck
    if (!chosen && targetPos === 'GK') {
      chosen = buildStandInGoalkeeper(state, state.season, blocked);
    }
  }

  if (!chosen) {
    return { state, signedPlayer: null, error: '지금 데려올 수 있는 FA가 없습니다.' };
  }

  const dramaMeta = dramaById[chosen.id];
  const isDramaShock = Boolean(dramaMeta);
  const canBeZeroEmergency =
    !isDramaShock &&
    chosen.ovr <= 76 &&
    (Boolean(params.emergencyFree) || emergencySlotIds.has(chosen.id));

  // Compute canonical minimum signing bonus (prevents any €0 bypass on OVR 77+ / Drama / Released 82+)
  let canonicalMinFeeM = 0;
  if (isDramaShock) {
    const dramaFloor =
      chosen.ovr <= 83 ? 16 : chosen.ovr === 84 ? 19 : chosen.ovr === 85 ? 22 : 26;
    canonicalMinFeeM = Math.max(dramaFloor, dramaMeta?.signingBonusM ?? dramaFloor);
  } else if (canBeZeroEmergency) {
    canonicalMinFeeM = 0;
  } else if (chosen.ovr >= 82) {
    const mv = computePlayerMarketValueM(chosen);
    const ratio =
      chosen.ovr <= 82 ? 0.38 : chosen.ovr === 83 ? 0.4 : chosen.ovr === 84 ? 0.41 : chosen.ovr === 85 ? 0.42 : 0.44;
    canonicalMinFeeM = Math.max(14, Math.round(mv * ratio));
  } else if (chosen.ovr === 81) {
    canonicalMinFeeM = 11;
  } else if (chosen.ovr === 80) {
    canonicalMinFeeM = 8;
  } else if (chosen.ovr === 79) {
    canonicalMinFeeM = 8;
  } else if (chosen.ovr === 78) {
    canonicalMinFeeM = 7;
  } else if (chosen.ovr === 77) {
    canonicalMinFeeM = 6;
  } else if (chosen.ovr === 76) {
    canonicalMinFeeM = 5;
  } else if (chosen.ovr >= 74) {
    canonicalMinFeeM = 4;
  } else if (chosen.ovr === 73) {
    canonicalMinFeeM = 3;
  } else {
    canonicalMinFeeM = 2;
  }

  const requestedFee = Math.max(0, Math.round(params.feeM ?? 0));
  const safeFee = canBeZeroEmergency ? 0 : Math.max(canonicalMinFeeM, requestedFee);

  const availableCash = state.season.budgetState?.transferCashM ?? 0;
  if (availableCash < safeFee) {
    return {
      state,
      signedPlayer: null,
      error: `이적 자금이 모자랍니다. 계약금 €${safeFee}M, 보유 €${availableCash}M.`,
    };
  }

  const signedPlayer: Player = {
    ...stripLoanMetadata(chosen),
    club: state.userClub.name,
    leagueId: state.season.leagueId,
    formerClubs: appendFormerClub(chosen, state.userClub.name),
    acquiredSeasonNumber:
      state.dynasty?.offseason?.targetSeasonNumber ?? state.season.seasonNumber ?? 1,
    acquiredVia: 'fa',
  };

  const inserted = insertPlayerIntoFluidSquad(
    state.starters,
    state.bench,
    signedPlayer,
    FLUID_MAX_SQUAD_SIZE,
    state.formation,
  );
  if (!inserted.inserted) {
    return { state, signedPlayer: null, error: '스쿼드에 넣지 못했습니다. 빈자리가 있는지 봐 주세요.' };
  }

  const nextBudget = state.season.budgetState
    ? {
        ...state.season.budgetState,
        transferCashM: Math.max(0, state.season.budgetState.transferCashM - safeFee),
      }
    : undefined;

  const nextFa = faPool.filter((p) => p.id !== signedPlayer.id);
  const nextUserReleased = (state.season.userReleasedFaIds ?? []).filter(
    (id) => id !== signedPlayer.id,
  );
  const prevDeparted = state.season.departedPlayerIds ?? [];
  const nextDeparted = prevDeparted.includes(signedPlayer.id)
    ? prevDeparted
    : [...prevDeparted, signedPlayer.id];

  // Apply -2 initial morale penalty & clean up drama metadata when signing a locker-room fallout star
  const nextConditions = { ...state.season.playerConditions };
  if (isDramaShock) {
    const existingCond = nextConditions[signedPlayer.id] ?? createDefaultCondition();
    nextConditions[signedPlayer.id] = {
      ...existingCond,
      morale: clampMorale(existingCond.morale - 2),
    };
  }
  const nextDramaHints = (state.season.faDramaShockHints ?? []).map((ev) =>
    ev.playerId === signedPlayer.id && ev.status === 'released'
      ? { ...ev, status: 'signed_by_user' as const }
      : ev,
  );
  let nextAlwaysFaMarket = market;
  if (market) {
    const nextDramaMap = { ...market.dramaShockById };
    delete nextDramaMap[signedPlayer.id];
    const nextEmergIds = (market.emergencyFreePlayerIds ?? []).filter(
      (id) => id !== signedPlayer.id,
    );
    nextAlwaysFaMarket = {
      ...market,
      emergencyFreePlayerId:
        market.emergencyFreePlayerId === signedPlayer.id
          ? (nextEmergIds[0] ?? null)
          : market.emergencyFreePlayerId,
      ...(market.emergencyFreePlayerIds ? { emergencyFreePlayerIds: nextEmergIds } : {}),
      dramaShockById: nextDramaMap,
    };
  }

  const nextSeason = recordAcquiredInCurrentWindow(
    {
      ...state.season,
      ...(nextBudget ? { budgetState: nextBudget } : {}),
      ...(nextAlwaysFaMarket ? { alwaysFaMarket: nextAlwaysFaMarket } : {}),
      freeAgentPool: nextFa,
      userReleasedFaIds: nextUserReleased,
      departedPlayerIds: nextDeparted,
      playerConditions: nextConditions,
      ...(nextDramaHints.length > 0 ? { faDramaShockHints: nextDramaHints } : {}),
    },
    signedPlayer.id,
  );

  const nextState = dedupeRosterPools({
    ...state,
    starters: inserted.starters,
    bench: inserted.bench,
    season: nextSeason,
  });

  return { state: nextState, signedPlayer };
}

/**
 * Season-end / Offseason-entry priority step:
 * Removes EVERY `isLoanedIn === true` player from the user's squad and returns them to their
 * origin club. If the origin club already has 16 players, its lowest-OVR same-position surplus
 * player is evicted straight into `season.freeAgentPool`, ensuring 0 duplicates and 16-man parity.
 */
export function returnAllLoanedPlayersToOriginClubs(
  state: GameState,
): {
  state: GameState;
  returnedPlayers: Array<{
    player: Player;
    originClubName: string;
    evictedToFa: Player[];
  }>;
} {
  if (!state.season) {
    return { state, returnedPlayers: [] };
  }

  const loanRecordsById = new Map(
    (state.season.loanedIn ?? []).map((r) => [r.playerId, r]),
  );
  const loanedInSquad = [...state.starters, ...state.bench].filter(
    (p): p is Player => Boolean(p) && Boolean(p?.isLoanedIn),
  );

  if (loanedInSquad.length === 0 && (state.season.loanedIn ?? []).length === 0) {
    return { state, returnedPlayers: [] };
  }

  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let nextSeason = state.season;
  const returnedPlayers: Array<{
    player: Player;
    originClubName: string;
    evictedToFa: Player[];
  }> = [];

  for (const loaned of loanedInSquad) {
    const removed = removePlayerFromFluidSquad(nextStarters, nextBench, loaned.id);
    nextStarters = removed.starters;
    nextBench = removed.bench;

    const rec = loanRecordsById.get(loaned.id);
    const originClubId = loaned.loanOriginClubId ?? rec?.originClubId;
    const originClubName = loaned.loanOriginClubName ?? rec?.originClubName ?? '원소속 구단';

    const cleanPlayer = stripAwakeningForOtherClub(stripLoanMetadata(loaned));
    const evictedToFa: Player[] = [];
    if (!state.storyMode) nextSeason = recordUserDeparture(nextSeason, cleanPlayer.id);

    if (originClubId) {
      const originEntry = findAiClubRosterInSeason(nextSeason, originClubId);
      if (originEntry) {
        const restored: Player = {
          ...cleanPlayer,
          club: originEntry.club.name,
          leagueId: originEntry.leagueId,
        };
        const merged = [
          ...originEntry.roster.filter((p) => p.id !== restored.id),
          restored,
        ];
        const trimmed = trimAiClubSurplusTo16(
          merged,
          restored.position,
          restored.id,
          AI_CLUB_SQUAD_SIZE,
          getAiSquadKeepIds(nextSeason),
        );
        nextSeason = updateAiClubRosterInSeason({
          season: nextSeason,
          club: originEntry.club,
          leagueId: originEntry.leagueId,
          nextRoster: trimmed.kept,
        });
        for (const surplus of trimmed.evicted) {
          nextSeason = addPlayerToFreeAgentPool(nextSeason, surplus);
          evictedToFa.push(surplus);
        }
      } else {
        // Origin club not in active Big-5 (e.g., replaced club) -> safely register to FA pool instead of deleting
        nextSeason = addPlayerToFreeAgentPool(nextSeason, cleanPlayer);
      }
    } else {
      nextSeason = addPlayerToFreeAgentPool(nextSeason, cleanPlayer);
    }

    returnedPlayers.push({
      player: cleanPlayer,
      originClubName,
      evictedToFa,
    });
  }

  nextSeason = {
    ...nextSeason,
    loanedIn: [],
  };

  const nextState = dedupeRosterPools({
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
  });

  return { state: nextState, returnedPlayers };
}

/**
 * Ensures every non-user Big-5 club across `season.aiRosters` and `season.otherLeagues`
 * sits at exact `AI_CLUB_SQUAD_SIZE` (16):
 * - Clubs with >16 players evict lowest-OVR surplus player(s) into `season.freeAgentPool`.
 * - Clubs with <16 players (e.g., after veteran retirements) refill from unallocated real players.
 */
export function normalizeAllBig5ClubsTo16(state: GameState): GameState {
  if (!state.season || state.storyMode) return state;

  let nextSeason = state.season;
  const blocked = collectAllManagedPlayerIds(state);
  const posCycle: Position[] = ['DF', 'MF', 'FW', 'GK'];
  // nobody who just left the user's club, and nobody already on sale this summer
  const keepIds = getAiSquadKeepIds(state.season);
  for (const b of state.dynasty?.offseason?.buyoutTargets ?? []) keepIds.add(b.player.id);
  for (const b of state.dynasty?.offseason?.summerBargains ?? []) keepIds.add(b.playerId);

  const fixClub = (club: Club, leagueId: LeagueId, roster: Player[]) => {
    if (roster.length === AI_CLUB_SQUAD_SIZE) return;
    if (roster.length > AI_CLUB_SQUAD_SIZE) {
      // v12.89 the over-staffed line gives way (it was always a midfielder, so a midfielder sold in
      // January was cut here every summer) and nobody who just left the user's club is cut
      const trimmed = trimAiClubSurplusTo16(
        roster,
        null,
        undefined,
        AI_CLUB_SQUAD_SIZE,
        keepIds,
      );
      nextSeason = updateAiClubRosterInSeason({
        season: nextSeason,
        club,
        leagueId,
        nextRoster: trimmed.kept,
      });
      for (const surplus of trimmed.evicted) {
        nextSeason = addPlayerToFreeAgentPool(nextSeason, surplus);
        blocked.add(surplus.id);
      }
      return;
    }

    let working = [...roster];
    let guard = 0;
    while (working.length < AI_CLUB_SQUAD_SIZE && guard < 12) {
      guard += 1;
      const hasGk = working.some((p) => p.position === 'GK');
      const neededPos: Position = hasGk
        ? posCycle[(working.length + guard) % 3]
        : 'GK';
      const dummyDeparted: Player = {
        ...(working[0] ?? ACTIVE_PLAYERS[0]),
        id: `vacancy-${club.id}-${guard}`,
        position: neededPos,
      };
      const rep = pickUnallocatedRealReplacement({
        club,
        leagueId,
        departedPlayer: dummyDeparted,
        currentRoster: working,
        excludeIds: blocked,
        round: nextSeason.currentRound,
      });
      blocked.add(rep.id);
      working = [...working, rep];
    }
    nextSeason = updateAiClubRosterInSeason({
      season: nextSeason,
      club,
      leagueId,
      nextRoster: working,
    });
  };

  for (const club of nextSeason.clubs) {
    if (club.isUser) continue;
    const roster = nextSeason.aiRosters[club.id];
    if (roster) fixClub(club, nextSeason.leagueId, roster);
  }
  for (const [lid, bg] of Object.entries(nextSeason.otherLeagues ?? {}) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg?.aiRosters) continue;
    for (const club of bg.clubs) {
      const roster = bg.aiRosters[club.id];
      if (roster) fixClub(club, lid, roster);
    }
  }

  return dedupeRosterPools({
    ...state,
    season: nextSeason,
  });
}

/**
 * Atomic Big-Club Mutual Contract Termination -> Free Agent Pool:
 * - Removes `playerId` from `originClubId` (rejecting sole GK).
 * - Immediately refills `originClubId` with a globally unallocated real player of the same position
 *   to preserve exact 16-player parity across all 95 clubs.
 * - Moves the terminated player straight into `season.freeAgentPool` with `formerClubs` updated and
 *   runs `dedupeRosterPools` for 0% global duplicate guarantee.
 */
export function releaseAiClubPlayerToFreeAgent(
  state: GameState,
  params: {
    playerId: string;
    originClubId: string;
    markRecentlyReleased?: boolean;
  },
): {
  state: GameState;
  releasedPlayer: Player | null;
  replacementPlayer: Player | null;
  originClubName: string | null;
} {
  if (!state.season) {
    return { state, releasedPlayer: null, replacementPlayer: null, originClubName: null };
  }

  const entry = findAiClubRosterInSeason(state.season, params.originClubId);
  if (!entry) {
    return { state, releasedPlayer: null, replacementPlayer: null, originClubName: null };
  }

  const target = entry.roster.find((p) => p.id === params.playerId);
  if (!target || isSoleClubGoalkeeper(entry.roster, target.id)) {
    return { state, releasedPlayer: null, replacementPlayer: null, originClubName: null };
  }

  // Never touch a player who somehow joined the user squad already
  const userIds = new Set(
    [...state.starters, ...state.bench]
      .filter(isValidPlayer)
      .map((p) => p.id),
  );
  if (userIds.has(target.id)) {
    return { state, releasedPlayer: null, replacementPlayer: null, originClubName: null };
  }

  const blockedIds = collectAllManagedPlayerIds(state);
  blockedIds.add(target.id);

  const remaining = entry.roster.filter((p) => p.id !== target.id);
  const replacement = pickUnallocatedRealReplacement({
    club: entry.club,
    leagueId: entry.leagueId,
    departedPlayer: target,
    currentRoster: remaining,
    excludeIds: blockedIds,
    round: state.season.currentRound,
  });
  blockedIds.add(replacement.id);

  let nextSeason = updateAiClubRosterInSeason({
    season: state.season,
    club: entry.club,
    leagueId: entry.leagueId,
    nextRoster: [...remaining, replacement],
  });

  const faReady: Player = {
    ...preparePlayerForFreeAgent(target),
    formerClubs: appendFormerClub(target, '자유계약(FA)'),
  };
  nextSeason = addPlayerToFreeAgentPool(nextSeason, faReady, {
    markRecentlyReleased: params.markRecentlyReleased ?? false,
  });

  const nextState = dedupeRosterPools({
    ...state,
    season: nextSeason,
  });

  return {
    state: nextState,
    releasedPlayer: faReady,
    replacementPlayer: replacement,
    originClubName: entry.club.name,
  };
}

/**
 * Atomic Free Agent -> Rival Club Signing (e.g., when a locker-room fallout star expires from the
 * user's FA window and signs with another Big-5 club):
 * - Removes `player.id` from `season.freeAgentPool`.
 * - Adds `player` to `targetClub`'s roster and trims surplus back to 16 (moving displaced player to
 *   `freeAgentPool`, never evicting a sole GK).
 * - Recalculates club ratings & runs `dedupeRosterPools` for 0% global duplicate guarantee.
 */
export function signFreeAgentToAiClub(
  state: GameState,
  params: {
    targetClub: Club;
    targetLeagueId: LeagueId;
    player: Player;
  },
): GameState {
  if (!state.season) return state;
  const entry = findAiClubRosterInSeason(state.season, params.targetClub.id);
  if (!entry) return state;

  const incoming: Player = {
    ...params.player,
    club: entry.club.name,
    leagueId: entry.leagueId,
    isLoanedIn: false,
    loanOriginClubId: undefined,
    loanOriginClubName: undefined,
    loanOriginLeagueId: undefined,
    formerClubs: appendFormerClub(params.player, entry.club.name),
  };

  const nextRoster = entry.roster.filter((p) => p.id !== incoming.id);
  nextRoster.push(incoming);

  const trimmed = trimAiClubSurplusTo16(
    nextRoster,
    incoming.position,
    incoming.id,
    AI_CLUB_SQUAD_SIZE,
    getAiSquadKeepIds(state.season),
  );

  let nextSeason: SeasonState = {
    ...state.season,
    freeAgentPool: (state.season.freeAgentPool ?? []).filter(
      (p) => p.id !== incoming.id,
    ),
  };
  nextSeason = updateAiClubRosterInSeason({
    season: nextSeason,
    club: entry.club,
    leagueId: entry.leagueId,
    nextRoster: trimmed.kept,
  });
  for (const ev of trimmed.evicted) {
    nextSeason = addPlayerToFreeAgentPool(nextSeason, ev, {
      markRecentlyReleased: false,
    });
  }

  return dedupeRosterPools({
    ...state,
    season: nextSeason,
  });
}


