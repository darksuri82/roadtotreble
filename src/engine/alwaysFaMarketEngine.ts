import type { AlwaysFaMarketState, GameState, SeasonState } from '../types/game';
import type { Player, Position } from '../types/player';
import { REGULAR_TRANSFER_ADAPTATION_MATCHES } from './chemistryEngine';
import { ACTIVE_PLAYERS } from './dataLoader';
import { getPlayerAge } from './dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from './offseasonEngine';
import {
  addPlayerToFreeAgentPool,
  collectAllManagedPlayerIds,
  dedupeRosterPools,
  FLUID_MAX_SQUAD_SIZE,
  insertPlayerIntoFluidSquad,
  isSoleClubGoalkeeper,
  preparePlayerForFreeAgent,
  removePlayerFromFluidSquad,
} from './rosterIntegrity';
import { isHomegrownYouthPlayer } from './youthAcademyEngine';

export const MAX_ALWAYS_FA_SIGNINGS_PER_SEASON = 2;
export const ALWAYS_FA_MIN_LISTINGS = 6;
export const ALWAYS_FA_MAX_LISTINGS = 8;
export const ALWAYS_FA_ROTATION_MIN_ROUNDS = 5;
export const ALWAYS_FA_ROTATION_MAX_ROUNDS = 6;
export const ALWAYS_FA_GENERAL_MIN_OVR = 73;
export const ALWAYS_FA_GENERAL_MAX_OVR = 80;
export const ALWAYS_FA_RARE_VET_OVR = 81;
export const ALWAYS_FA_RARE_VET_MIN_AGE = 32;

export interface AlwaysFaListing {
  player: Player;
  signingBonusM: number;
  isEmergencyFree: boolean;
  isRecentlyReleased: boolean;
  isRareVeteran: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Computes the Always-On FA signing bonus (€0 for emergency free resource, €3M..€9M otherwise).
 * Transfer fee is always €0.
 */
export function computeAlwaysFaSigningBonusM(
  player: Pick<Player, 'ovr'>,
  isEmergencyFree = false,
): number {
  if (isEmergencyFree) return 0;
  if (player.ovr <= 73) return 3;
  if (player.ovr <= 75) return 4;
  if (player.ovr === 76) return 5;
  if (player.ovr === 77) return 6;
  if (player.ovr === 78) return 7;
  if (player.ovr === 79) return 8;
  return 9;
}

/**
 * Picks globally unallocated REAL players from `ACTIVE_PLAYERS` (2,204 players)
 * within the balanced OVR 73~80 band (rarely 1 veteran 32+yo with OVR 81).
 */
export function pickUnallocatedRealFaCandidates(params: {
  excludeIds: ReadonlySet<string>;
  excludeNames?: ReadonlySet<string>;
  count: number;
  requireGk: boolean;
  allowRareVeteran81?: boolean;
  rng?: () => number;
}): Player[] {
  const {
    excludeIds,
    excludeNames,
    count,
    requireGk,
    allowRareVeteran81 = true,
    rng = Math.random,
  } = params;

  if (count <= 0) return [];
  const blocked = new Set<string>(excludeIds);
  const picked: Player[] = [];

  const available = ACTIVE_PLAYERS.filter(
    (p) =>
      !p.isLegend &&
      !blocked.has(p.id) &&
      !(excludeNames && excludeNames.has(p.name.trim().toLowerCase())),
  );
  const normalBand = available.filter(
    (p) =>
      p.ovr >= ALWAYS_FA_GENERAL_MIN_OVR &&
      p.ovr <= ALWAYS_FA_GENERAL_MAX_OVR,
  );
  const rareVetBand = available.filter(
    (p) =>
      p.ovr === ALWAYS_FA_RARE_VET_OVR &&
      getPlayerAge(p) >= ALWAYS_FA_RARE_VET_MIN_AGE,
  );

  const pushPlayer = (raw: Player) => {
    blocked.add(raw.id);
    picked.push(preparePlayerForFreeAgent(raw));
  };

  // 1) Guarantee at least 1 GK if required
  if (requireGk) {
    const gkCandidates = shuffleWithRng(
      normalBand.filter((p) => p.position === 'GK'),
      rng,
    );
    const gkFallback =
      gkCandidates[0] ??
      shuffleWithRng(
        available.filter((p) => p.position === 'GK' && p.ovr <= 81),
        rng,
      )[0];
    if (gkFallback) {
      pushPlayer(gkFallback);
    }
  }

  // 2) Rare (~28%) 32+ veteran with OVR 81 (at most 1)
  if (
    allowRareVeteran81 &&
    picked.length < count &&
    rareVetBand.length > 0 &&
    rng() < 0.28
  ) {
    const vetPool = shuffleWithRng(
      rareVetBand.filter((p) => !blocked.has(p.id)),
      rng,
    );
    if (vetPool[0]) {
      pushPlayer(vetPool[0]);
    }
  }

  // 3) Fill remaining slots across balanced outfield positions (DF, MF, FW)
  const posOrder: Position[] = shuffleWithRng(['DF', 'MF', 'FW'], rng);
  let cursor = 0;
  let guard = 0;
  while (picked.length < count && guard < 30) {
    guard += 1;
    const targetPos = posOrder[cursor % posOrder.length];
    cursor += 1;
    const posPool = shuffleWithRng(
      normalBand.filter((p) => !blocked.has(p.id) && p.position === targetPos),
      rng,
    );
    if (posPool[0]) {
      pushPlayer(posPool[0]);
      continue;
    }
    const anyNormal = shuffleWithRng(
      normalBand.filter((p) => !blocked.has(p.id)),
      rng,
    );
    if (anyNormal[0]) {
      pushPlayer(anyNormal[0]);
      continue;
    }
    const anyFallback = shuffleWithRng(
      available.filter((p) => !blocked.has(p.id) && p.ovr <= 80),
      rng,
    );
    if (anyFallback[0]) {
      pushPlayer(anyFallback[0]);
    } else {
      break;
    }
  }

  return picked;
}

/**
 * Initializes, maintains, or rotates (every 5~6 rounds) the Always-On FA Market inside `season.freeAgentPool`.
 * - Preserves ALL user/club released players in `freeAgentPool` (never deletes them on rotation).
 * - Maintains 6..8 total visible listings (guaranteeing GK >= 1 & 1 €0 anti-bankruptcy emergency FA).
 * - Guarantees 0 global duplicate IDs via `collectAllManagedPlayerIds` + `dedupeRosterPools`.
 */
export function syncOrRotateAlwaysFaMarket(
  state: GameState,
  options?: { forceRotate?: boolean; rng?: () => number },
): GameState {
  if (!state.season) return state;
  const rng = options?.rng ?? Math.random;
  const season = state.season;
  const currentRound = season.currentRound;
  const prevMarket = season.alwaysFaMarket;

  const releasedSet = new Set<string>([
    ...(season.releasedToFaIds ?? []),
    ...(season.userReleasedFaIds ?? []),
  ]);

  const existingPool = season.freeAgentPool ?? [];
  const releasedPlayers = existingPool.filter((p) => releasedSet.has(p.id));
  const existingGeneral = existingPool.filter((p) => !releasedSet.has(p.id));

  const needsInitialBuild = !prevMarket || existingPool.length < ALWAYS_FA_MIN_LISTINGS;
  const shouldRotate =
    Boolean(options?.forceRotate) ||
    (Boolean(prevMarket) &&
      currentRound > 0 &&
      currentRound >= (prevMarket?.nextRotationRound ?? 999));

  const targetTotal =
    ALWAYS_FA_MIN_LISTINGS +
    Math.floor(rng() * (ALWAYS_FA_MAX_LISTINGS - ALWAYS_FA_MIN_LISTINGS + 1)); // 6..8
  const desiredGeneralCount = clamp(
    Math.max(4, targetTotal - releasedPlayers.length),
    4,
    ALWAYS_FA_MAX_LISTINGS,
  );

  // Build global exclusion set (all allocated clubs + user squad + academy + loans + retired + departed)
  const blocked = collectAllManagedPlayerIds(state);

  // In Story Mode, also exclude normalized names already present in the scenario's era squads
  let excludeNames: Set<string> | undefined;
  if (state.storyMode) {
    excludeNames = new Set<string>();
    const addName = (p: Player | null | undefined) => {
      if (p?.name) excludeNames!.add(p.name.trim().toLowerCase());
    };
    state.starters.forEach(addName);
    state.bench.forEach(addName);
    (season.academyYouth ?? []).forEach(addName);
    for (const roster of Object.values(season.aiRosters ?? {})) {
      (roster ?? []).forEach(addName);
    }
    for (const entry of state.storyMode.transferPoolClubs ?? []) {
      entry.roster.forEach(addName);
    }
    for (const roster of Object.values(state.storyMode.uclR16Prepared?.aiRosters ?? {})) {
      (roster ?? []).forEach(addName);
    }
    for (const roster of Object.values(season.ucl?.aiRosters ?? {})) {
      (roster ?? []).forEach(addName);
    }
  }

  // Note: allow existingGeneral players we keep to stay, but exclude them from newly picked replacements
  let nextGeneral: Player[] = existingGeneral;
  let lastRotationRound = prevMarket?.lastRotationRound ?? currentRound;
  let nextRotationRound =
    prevMarket?.nextRotationRound ??
    currentRound +
      (ALWAYS_FA_ROTATION_MIN_ROUNDS +
        Math.floor(rng() * (ALWAYS_FA_ROTATION_MAX_ROUNDS - ALWAYS_FA_ROTATION_MIN_ROUNDS + 1)));

  if (needsInitialBuild) {
    // Keep any valid existing general players and top up to desiredGeneralCount
    const hasGkAlready = [...releasedPlayers, ...existingGeneral].some(
      (p) => p.position === 'GK',
    );
    const needed = Math.max(0, desiredGeneralCount - existingGeneral.length);
    const added = pickUnallocatedRealFaCandidates({
      excludeIds: blocked,
      excludeNames,
      count: Math.max(needed, hasGkAlready ? 0 : 1),
      requireGk: !hasGkAlready,
      allowRareVeteran81: !existingGeneral.some((p) => p.ovr >= ALWAYS_FA_RARE_VET_OVR),
      rng,
    });
    nextGeneral = [...existingGeneral, ...added].slice(0, ALWAYS_FA_MAX_LISTINGS);
    lastRotationRound = currentRound;
    nextRotationRound =
      currentRound +
      (ALWAYS_FA_ROTATION_MIN_ROUNDS +
        Math.floor(rng() * (ALWAYS_FA_ROTATION_MAX_ROUNDS - ALWAYS_FA_ROTATION_MIN_ROUNDS + 1)));
  } else if (shouldRotate) {
    // Keep ~half of existing general players and rotate out 3..4 uncontracted general FA listings
    const keepCount = Math.min(existingGeneral.length, Math.max(2, Math.floor(desiredGeneralCount / 2)));
    const shuffledExisting = shuffleWithRng(existingGeneral, rng);
    const keptGeneral = shuffledExisting.slice(0, keepCount);
    const rotatedOut = shuffledExisting.slice(keepCount);
    // Prevent immediately re-picking the exact players we just rotated out
    for (const old of rotatedOut) blocked.add(old.id);
    for (const k of keptGeneral) blocked.add(k.id);

    const hasGkInKept = [...releasedPlayers, ...keptGeneral].some(
      (p) => p.position === 'GK',
    );
    const freshCount = Math.max(1, desiredGeneralCount - keptGeneral.length);
    const fresh = pickUnallocatedRealFaCandidates({
      excludeIds: blocked,
      excludeNames,
      count: freshCount,
      requireGk: !hasGkInKept,
      allowRareVeteran81: !keptGeneral.some((p) => p.ovr >= ALWAYS_FA_RARE_VET_OVR),
      rng,
    });
    nextGeneral = [...keptGeneral, ...fresh].slice(0, ALWAYS_FA_MAX_LISTINGS);
    lastRotationRound = currentRound;
    nextRotationRound =
      currentRound +
      (ALWAYS_FA_ROTATION_MIN_ROUNDS +
        Math.floor(rng() * (ALWAYS_FA_ROTATION_MAX_ROUNDS - ALWAYS_FA_ROTATION_MIN_ROUNDS + 1)));
  } else {
    // Health check between rotations: guarantee at least 1 GK exists
    const hasGk = [...releasedPlayers, ...nextGeneral].some(
      (p) => p.position === 'GK',
    );
    if (!hasGk) {
      const gkAdded = pickUnallocatedRealFaCandidates({
        excludeIds: blocked,
        excludeNames,
        count: 1,
        requireGk: true,
        allowRareVeteran81: false,
        rng,
      });
      if (gkAdded[0]) {
        nextGeneral = [
          ...nextGeneral.slice(0, Math.max(0, ALWAYS_FA_MAX_LISTINGS - 1)),
          gkAdded[0],
        ];
      }
    }
  }

  // Merge releasedPlayers (top priority) + nextGeneral without any duplicate IDs
  const seen = new Set<string>();
  const mergedPool: Player[] = [];
  for (const p of [...releasedPlayers, ...nextGeneral]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    mergedPool.push(p);
  }

  // Pick / preserve guaranteed €0 anti-bankruptcy emergency resource (prefer lowest-OVR general FA)
  let emergencyFreePlayerId = prevMarket?.emergencyFreePlayerId ?? null;
  if (
    !emergencyFreePlayerId ||
    !mergedPool.some((p) => p.id === emergencyFreePlayerId)
  ) {
    const emergencyCandidates = (nextGeneral.length > 0 ? nextGeneral : mergedPool)
      .slice()
      .sort((a, b) => a.ovr - b.ovr);
    emergencyFreePlayerId = emergencyCandidates[0]?.id ?? null;
  }

  const signingBonusById: Record<string, number> = {};
  for (const p of mergedPool) {
    const isEmerg = p.id === emergencyFreePlayerId;
    signingBonusById[p.id] = computeAlwaysFaSigningBonusM(p, isEmerg);
  }

  const nextMarket: AlwaysFaMarketState = {
    generalFeaturedIds: nextGeneral.map((p) => p.id),
    signingBonusById,
    emergencyFreePlayerId,
    lastRotationRound,
    nextRotationRound,
  };

  return dedupeRosterPools({
    ...state,
    season: {
      ...season,
      freeAgentPool: mergedPool,
      alwaysFaMarket: nextMarket,
      faSigningsUsed: season.faSigningsUsed ?? 0,
    },
  });
}

/**
 * Returns the formatted, deduplicated Always-On FA Market listings for display:
 * - Recently released players (user & other clubs) always appear at the top with `isRecentlyReleased: true`.
 * - General unallocated real FA listings follow cleanly.
 */
export function getAlwaysFaMarketListings(season: SeasonState): AlwaysFaListing[] {
  const pool = season.freeAgentPool ?? [];
  const market = season.alwaysFaMarket;
  const releasedOrder = new Map<string, number>();
  (season.userReleasedFaIds ?? []).forEach((id, idx) => {
    releasedOrder.set(id, idx);
  });
  const releasedSet = new Set<string>([
    ...(season.userReleasedFaIds ?? []),
    ...(season.releasedToFaIds ?? []),
  ]);

  const seen = new Set<string>();
  const releasedItems: AlwaysFaListing[] = [];
  const generalItems: AlwaysFaListing[] = [];

  for (const p of pool) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const isRecentlyReleased = releasedSet.has(p.id);
    const isEmergencyFree = market?.emergencyFreePlayerId === p.id;
    const signingBonusM =
      market?.signingBonusById?.[p.id] ??
      computeAlwaysFaSigningBonusM(p, isEmergencyFree);
    const isRareVeteran =
      !isRecentlyReleased &&
      p.ovr >= ALWAYS_FA_RARE_VET_OVR &&
      getPlayerAge(p) >= ALWAYS_FA_RARE_VET_MIN_AGE;

    const item: AlwaysFaListing = {
      player: p,
      signingBonusM,
      isEmergencyFree,
      isRecentlyReleased,
      isRareVeteran,
    };
    if (isRecentlyReleased) releasedItems.push(item);
    else generalItems.push(item);
  }

  // Sort recently released: most recently released first, then OVR desc
  releasedItems.sort((a, b) => {
    const ra = releasedOrder.get(a.player.id) ?? 9999;
    const rb = releasedOrder.get(b.player.id) ?? 9999;
    if (ra !== rb) return ra - rb;
    return b.player.ovr - a.player.ovr;
  });

  // Sort general listings: rare veteran & higher OVR first, emergency €0 cleanly accessible
  generalItems.sort((a, b) => {
    if (a.isRareVeteran !== b.isRareVeteran) return a.isRareVeteran ? -1 : 1;
    return b.player.ovr - a.player.ovr;
  });

  return [...releasedItems, ...generalItems];
}

/**
 * Atomic Always-On Free Agent Signing:
 * - Enforces MAX_ALWAYS_FA_SIGNINGS_PER_SEASON (2/season).
 * - Permitted even under FFP Tier 2 embargo!
 * - Transfer fee €0 + small signing bonus (€3~9M, or €0 for emergency free resource).
 * - If squad >= 16: swaps out 1 chosen non-loaned, non-sole-GK 1st-team player ->
 *   released player IMMEDIATELY enters `season.freeAgentPool` & `userReleasedFaIds` ([최근 방출]).
 * - Guarantees 0 duplicate IDs via `dedupeRosterPools`.
 */
export function executeAlwaysFaSigning(
  state: GameState,
  params: {
    faPlayerId: string;
    releasePlayerId?: string;
    rng?: () => number;
  },
): {
  state: GameState;
  signedPlayer: Player | null;
  releasedPlayer: Player | null;
  signingBonusM: number;
  error?: string;
} {
  if (!state.season) {
    return {
      state,
      signedPlayer: null,
      releasedPlayer: null,
      signingBonusM: 0,
      error: '시즌 정보를 찾을 수 없습니다.',
    };
  }

  const season = state.season;
  const used = season.faSigningsUsed ?? 0;
  if (used >= MAX_ALWAYS_FA_SIGNINGS_PER_SEASON) {
    return {
      state,
      signedPlayer: null,
      releasedPlayer: null,
      signingBonusM: 0,
      error: `시즌당 상시 FA 영입 한도(${MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명)를 모두 사용했습니다.`,
    };
  }

  const listings = getAlwaysFaMarketListings(season);
  const target = listings.find((l) => l.player.id === params.faPlayerId);
  if (!target) {
    return {
      state,
      signedPlayer: null,
      releasedPlayer: null,
      signingBonusM: 0,
      error: 'FA 시장에서 해당 선수를 찾을 수 없습니다.',
    };
  }

  const bonusM = target.signingBonusM;
  const availableCash = season.budgetState?.transferCashM ?? 0;
  if (availableCash < bonusM) {
    return {
      state,
      signedPlayer: null,
      releasedPlayer: null,
      signingBonusM: bonusM,
      error: `보유 예산(€${availableCash}M)이 부족합니다. (필요 계약금: €${bonusM}M)`,
    };
  }

  const currentCount = countSquadPlayers(state.starters, state.bench);
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let nextSeason: SeasonState = season;
  let releasedPlayer: Player | null = null;
  let releaseSlotArea: 'starter' | 'bench' | null = null;
  let releaseSlotIdx = -1;

  if (currentCount >= 16) {
    if (!params.releasePlayerId) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '16명 스쿼드 상태에서는 방출할 기존 1군 선수 1명을 선택해야 합니다.',
      };
    }

    const allSquad = [...nextStarters, ...nextBench].filter(
      (p): p is Player => p !== null,
    );
    const targetRelease = allSquad.find((p) => p.id === params.releasePlayerId);
    if (!targetRelease) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '방출 대상 선수를 스쿼드에서 찾을 수 없습니다.',
      };
    }
    if (targetRelease.isLoanedIn) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '6개월 단기 임대 선수는 교체 방출할 수 없습니다.',
      };
    }
    const gkCount = countSquadGoalkeepers(nextStarters, nextBench);
    if (
      (isSoleClubGoalkeeper(allSquad, targetRelease.id) ||
        (targetRelease.position === 'GK' && gkCount <= 1)) &&
      target.player.position !== 'GK'
    ) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '팀의 유일한 골키퍼(GK)는 방출할 수 없습니다.',
      };
    }

    const sIdx = nextStarters.findIndex((p) => p?.id === targetRelease.id);
    if (sIdx !== -1) {
      releaseSlotArea = 'starter';
      releaseSlotIdx = sIdx;
    } else {
      const bIdx = nextBench.findIndex((p) => p?.id === targetRelease.id);
      if (bIdx !== -1) {
        releaseSlotArea = 'bench';
        releaseSlotIdx = bIdx;
      }
    }

    const removed = removePlayerFromFluidSquad(
      nextStarters,
      nextBench,
      targetRelease.id,
    );
    if (!removed.removed) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '선수 방출 처리에 실패했습니다.',
      };
    }
    nextStarters = removed.starters;
    nextBench = removed.bench;
    releasedPlayer = removed.removed;
    nextSeason = addPlayerToFreeAgentPool(nextSeason, removed.removed, {
      markRecentlyReleased: true,
    });
  }

  const signedPlayer: Player = {
    ...target.player,
    club: state.userClub.name,
    leagueId: nextSeason.leagueId,
  };

  if (releaseSlotArea === 'starter' && releaseSlotIdx >= 0 && nextStarters[releaseSlotIdx] === null) {
    nextStarters[releaseSlotIdx] = signedPlayer;
  } else if (releaseSlotArea === 'bench' && releaseSlotIdx >= 0 && nextBench[releaseSlotIdx] === null) {
    nextBench[releaseSlotIdx] = signedPlayer;
  } else {
    const inserted = insertPlayerIntoFluidSquad(
      nextStarters,
      nextBench,
      signedPlayer,
      FLUID_MAX_SQUAD_SIZE,
    );
    if (!inserted.inserted) {
      return {
        state,
        signedPlayer: null,
        releasedPlayer: null,
        signingBonusM: bonusM,
        error: '스쿼드에 빈 슬롯이 없습니다.',
      };
    }
    nextStarters = inserted.starters;
    nextBench = inserted.bench;
  }

  const nextFaPool = (nextSeason.freeAgentPool ?? []).filter(
    (p) => p.id !== signedPlayer.id,
  );
  const nextUserReleased = (nextSeason.userReleasedFaIds ?? []).filter(
    (id) => id !== signedPlayer.id,
  );
  const nextDeparted = Array.from(
    new Set([
      ...(nextSeason.departedPlayerIds ?? []),
      signedPlayer.id,
      ...(releasedPlayer ? [releasedPlayer.id] : []),
    ]),
  );

  const nextBudget = nextSeason.budgetState
    ? {
        ...nextSeason.budgetState,
        transferCashM: Math.max(0, nextSeason.budgetState.transferCashM - bonusM),
      }
    : undefined;

  const nextAdapt = { ...nextSeason.playerAdaptationMatches };
  if (releasedPlayer) delete nextAdapt[releasedPlayer.id];
  if (isHomegrownYouthPlayer(signedPlayer)) {
    delete nextAdapt[signedPlayer.id];
  } else {
    nextAdapt[signedPlayer.id] = REGULAR_TRANSFER_ADAPTATION_MATCHES;
  }

  const nextFocused = (nextSeason.focusedDevelopmentPlayerIds ?? []).filter(
    (id) => !releasedPlayer || id !== releasedPlayer.id,
  );
  const nextPremonitions = { ...nextSeason.awakeningPremonitions };
  if (releasedPlayer) delete nextPremonitions[releasedPlayer.id];

  nextSeason = {
    ...nextSeason,
    ...(nextBudget ? { budgetState: nextBudget } : {}),
    freeAgentPool: nextFaPool,
    userReleasedFaIds: nextUserReleased,
    departedPlayerIds: nextDeparted,
    faSigningsUsed: used + 1,
    playerAdaptationMatches: nextAdapt,
    focusedDevelopmentPlayerIds: nextFocused,
    awakeningPremonitions: nextPremonitions,
  };

  const withSign: GameState = {
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    ...(state.dynasty
      ? {
          dynasty: {
            ...state.dynasty,
            freeAgentPool: nextFaPool,
            releasedToFaIds: nextSeason.releasedToFaIds ?? [],
            userReleasedFaIds: nextUserReleased,
          },
        }
      : {}),
  };

  // Maintain healthy FA pool (guarantee GK >= 1 & emergency €0 resource & 0 duplicates)
  const synced = syncOrRotateAlwaysFaMarket(withSign, { rng: params.rng });

  return {
    state: synced,
    signedPlayer,
    releasedPlayer,
    signingBonusM: bonusM,
  };
}
