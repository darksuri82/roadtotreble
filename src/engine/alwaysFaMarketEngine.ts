import type {
  AlwaysFaMarketState,
  FaDramaShockActiveMeta,
  FaDramaShockEvent,
  GameState,
  RecentMarketNewsCue,
  SeasonState,
} from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player, Position } from '../types/player';
import { appendFormerClubOnTransfer } from '../data/formerClubs';
import { REGULAR_TRANSFER_ADAPTATION_MATCHES } from './chemistryEngine';
import { clampMorale, createDefaultCondition } from './conditionEngine';
import { ACTIVE_PLAYERS } from './dataLoader';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from './offseasonEngine';
import {
  addPlayerToFreeAgentPool,
  collectAllManagedPlayerIds,
  dedupeRosterPools,
  FLUID_MAX_SQUAD_SIZE,
  insertPlayerIntoFluidSquad,
  isSoleClubGoalkeeper,
  preparePlayerForFreeAgent,
  recordAcquiredInCurrentWindow,
  releaseAiClubPlayerToFreeAgent,
  removePlayerFromFluidSquad,
  signFreeAgentToAiClub,
} from './rosterIntegrity';
import { computePlayerMarketValueM } from './transferEngine';
import { isHomegrownYouthPlayer } from './youthAcademyEngine';

export const MAX_ALWAYS_FA_SIGNINGS_PER_SEASON = 2;
export const ALWAYS_FA_MIN_LISTINGS = 6;
export const ALWAYS_FA_MAX_LISTINGS = 8;
export const ALWAYS_FA_ROTATION_MIN_ROUNDS = 5;
export const ALWAYS_FA_ROTATION_MAX_ROUNDS = 6;

/** v12.6.2: Strict general FA tier caps — OVR 82+ NEVER enters general unallocated FA! */
export const ALWAYS_FA_GENERAL_MIN_OVR = 72;
export const ALWAYS_FA_GENERAL_MAX_OVR = 79;
export const ALWAYS_FA_VET_MIN_OVR = 80;
export const ALWAYS_FA_VET_MAX_OVR = 81;
/** Legacy alias preserved for compatibility */
export const ALWAYS_FA_RARE_VET_OVR = 81;
export const ALWAYS_FA_RARE_VET_MIN_AGE = 32;
export const ALWAYS_FA_MAX_VETERANS = 2;
export const ALWAYS_FA_GENERAL_HARD_CAP_OVR = 81;

/** v12.6.2: €0 emergency free slots strictly capped at OVR 72..76 (OVR 77+ NEVER €0 free!) */
export const ALWAYS_FA_EMERGENCY_FREE_MIN_OVR = 72;
export const ALWAYS_FA_EMERGENCY_FREE_MAX_OVR = 76;
export const ALWAYS_FA_MAX_EMERGENCY_SLOTS = 2;

/** v12.6.2: Big-club locker-room fallout contract-termination shock FA (sole 82+ generated exception, max 1 concurrent) */
export const FA_DRAMA_MIN_OVR = 83;
export const FA_DRAMA_MAX_OVR = 86;
export const FA_DRAMA_MAX_CONCURRENT = 1;
export const FA_DRAMA_INITIAL_MORALE_PENALTY = -2;

const DRAMA_SHOCK_REASONS: readonly string[] = [
  '감독과 전술 갈등 끝 상호 계약 해지',
  '라커룸 대형 충돌로 구단과 계약 해지 합의',
  '주전 기용 불만·수뇌부 갈등 끝 자유계약 결별',
];

export interface AlwaysFaListing {
  player: Player;
  signingBonusM: number;
  isEmergencyFree: boolean;
  isRecentlyReleased: boolean;
  isRareVeteran: boolean;
  isDramaShock?: boolean;
  dramaOriginClubName?: string;
  dramaReason?: string;
  dramaExpiresInRounds?: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashDramaSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createDramaRng(seedStr: string): () => number {
  let s = hashDramaSeed(seedStr) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
 * Computes signing bonus (€16M..€26M) for a Big-Club Locker-Room Fallout Shock FA (OVR 83..86).
 * NEVER free (€0).
 */
export function computeDramaShockSigningBonusM(ovr: number): number {
  if (ovr <= 83) return 16;
  if (ovr === 84) return 19;
  if (ovr === 85) return 22;
  return 26;
}

/**
 * Computes signing bonus for a recently released OVR 82+ player (35~45% of market value, min €14M+).
 * Prevents zero-cost or bargain-bin poaching of released stars.
 */
export function computeReleasedHighOvrSigningBonusM(
  player: Pick<Player, 'ovr' | 'age' | 'position' | 'isLegend'>,
): number {
  const mv = computePlayerMarketValueM(player as Player);
  // 35..45% band scaled by OVR (82 -> 38%, 83 -> 40%, 84 -> 41%, 85 -> 42%, 86+ -> 44%)
  const ratio =
    player.ovr <= 82
      ? 0.38
      : player.ovr === 83
        ? 0.4
        : player.ovr === 84
          ? 0.41
          : player.ovr === 85
            ? 0.42
            : 0.44;
  return Math.max(14, Math.round(mv * ratio));
}

/**
 * Computes the canonical Always-On FA signing bonus:
 * - Drama Shock (OVR 83..86): €16M..€26M (NEVER €0)
 * - Released OVR 82+: 35~45% of Market Value, min €14M+ (NEVER €0)
 * - Emergency Free Slot (ONLY OVR 72..76): €0 (OVR 77+ is NEVER €0!)
 * - Veteran 32+ (OVR 80..81): €8M / €11M (strictly within €6M..€12M)
 * - General Rotation/Backup (OVR 72..79): €2M..€8M
 */
export function computeAlwaysFaSigningBonusM(
  player: Pick<Player, 'ovr' | 'age' | 'position' | 'isLegend'>,
  isEmergencyFree = false,
  options?: { isDramaShock?: boolean; isRecentlyReleased?: boolean },
): number {
  if (options?.isDramaShock) {
    return computeDramaShockSigningBonusM(player.ovr);
  }
  if (isEmergencyFree && player.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR) {
    return 0;
  }
  if (player.ovr >= 82) {
    return computeReleasedHighOvrSigningBonusM(player);
  }
  if (player.ovr === 81) return 11;
  if (player.ovr === 80) return 8;
  if (player.ovr <= 72) return 2;
  if (player.ovr === 73) return 3;
  if (player.ovr <= 75) return 4;
  if (player.ovr === 76) return 5;
  if (player.ovr === 77) return 6;
  if (player.ovr === 78) return 7;
  return 8; // OVR 79
}

export function isValidGeneralUnallocatedFa(player: Pick<Player, 'ovr' | 'age' | 'position' | 'isLegend'>): boolean {
  if (player.isLegend) return false;
  if (player.ovr > ALWAYS_FA_GENERAL_HARD_CAP_OVR) return false;
  if (player.ovr >= ALWAYS_FA_VET_MIN_OVR) {
    return getPlayerAge(player) >= ALWAYS_FA_RARE_VET_MIN_AGE;
  }
  return player.ovr >= ALWAYS_FA_GENERAL_MIN_OVR && player.ovr <= ALWAYS_FA_GENERAL_MAX_OVR;
}

/**
 * Picks globally unallocated REAL players from `ACTIVE_PLAYERS` (2,177 players)
 * strictly enforcing:
 * - General rotation/backup: OVR 72..79 ONLY
 * - Veteran 32+: OVR 80..81 ONLY (capped at `maxVeterans` <= 2)
 * - Emergency-free eligible (<= 76) guaranteed when `requireEmergency76` is true
 * - HARD CAP: OVR 82+ NEVER picked!
 */
export function pickUnallocatedRealFaCandidates(params: {
  excludeIds: ReadonlySet<string>;
  excludeNames?: ReadonlySet<string>;
  count: number;
  requireGk: boolean;
  requireEmergency76?: boolean;
  allowRareVeteran81?: boolean;
  maxVeterans?: number;
  rng?: () => number;
}): Player[] {
  const {
    excludeIds,
    excludeNames,
    count,
    requireGk,
    requireEmergency76 = false,
    allowRareVeteran81 = true,
    maxVeterans = 1,
    rng = Math.random,
  } = params;

  if (count <= 0) return [];
  const blocked = new Set<string>(excludeIds);
  const picked: Player[] = [];

  const available = ACTIVE_PLAYERS.filter(
    (p) =>
      !p.isLegend &&
      p.ovr <= ALWAYS_FA_GENERAL_HARD_CAP_OVR &&
      !blocked.has(p.id) &&
      !(excludeNames && excludeNames.has(p.name.trim().toLowerCase())),
  );
  const normalBand = available.filter(
    (p) =>
      p.ovr >= ALWAYS_FA_GENERAL_MIN_OVR &&
      p.ovr <= ALWAYS_FA_GENERAL_MAX_OVR,
  );
  const emergencyBand = normalBand.filter(
    (p) =>
      p.ovr >= ALWAYS_FA_EMERGENCY_FREE_MIN_OVR &&
      p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
  );
  const rareVetBand = available.filter(
    (p) =>
      p.ovr >= ALWAYS_FA_VET_MIN_OVR &&
      p.ovr <= ALWAYS_FA_VET_MAX_OVR &&
      getPlayerAge(p) >= ALWAYS_FA_RARE_VET_MIN_AGE,
  );

  const pushPlayer = (raw: Player) => {
    blocked.add(raw.id);
    picked.push(preparePlayerForFreeAgent(raw));
  };

  // 1) Guarantee at least 1 GK if required (strictly <= 79, or 32+ <= 81)
  if (requireGk) {
    const gkCandidates = shuffleWithRng(
      normalBand.filter((p) => p.position === 'GK'),
      rng,
    );
    const gkFallback =
      gkCandidates[0] ??
      shuffleWithRng(
        available.filter(
          (p) =>
            p.position === 'GK' &&
            (p.ovr <= ALWAYS_FA_GENERAL_MAX_OVR ||
              (p.ovr <= ALWAYS_FA_VET_MAX_OVR &&
                getPlayerAge(p) >= ALWAYS_FA_RARE_VET_MIN_AGE)),
        ),
        rng,
      )[0];
    if (gkFallback) {
      pushPlayer(gkFallback);
    }
  }

  // 2) Guarantee at least 1 emergency-free-eligible (OVR 72..76) player if needed
  if (
    requireEmergency76 &&
    picked.length < count &&
    !picked.some((p) => p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR)
  ) {
    const emergPool = shuffleWithRng(
      emergencyBand.filter((p) => !blocked.has(p.id)),
      rng,
    );
    if (emergPool[0]) {
      pushPlayer(emergPool[0]);
    }
  }

  // 3) Rare (~30%) 32+ veteran with OVR 80..81 (strictly capped at maxVeterans <= 2)
  const allowedVets = allowRareVeteran81 ? Math.min(ALWAYS_FA_MAX_VETERANS, Math.max(0, maxVeterans)) : 0;
  let vetsPicked = picked.filter((p) => p.ovr >= ALWAYS_FA_VET_MIN_OVR).length;
  if (allowedVets > vetsPicked && picked.length < count && rareVetBand.length > 0 && rng() < 0.35) {
    const vetPool = shuffleWithRng(
      rareVetBand.filter((p) => !blocked.has(p.id)),
      rng,
    );
    for (const vet of vetPool) {
      if (vetsPicked >= allowedVets || picked.length >= count) break;
      pushPlayer(vet);
      vetsPicked += 1;
      if (rng() >= 0.35) break; // Usually 1, occasionally 2
    }
  }

  // 4) Fill remaining slots across balanced outfield positions (DF, MF, FW) strictly within OVR 72..79
  const posOrder: Position[] = shuffleWithRng(['DF', 'MF', 'FW'], rng);
  let cursor = 0;
  let guard = 0;
  while (picked.length < count && guard < 36) {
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
      available.filter((p) => !blocked.has(p.id) && p.ovr <= ALWAYS_FA_GENERAL_MAX_OVR),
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
 * Initializes, sanitizes, maintains, or rotates (every 5~6 rounds) the Always-On FA Market inside `season.freeAgentPool`.
 * - PURGES any abnormal OVR 82+ (or age < 32 OVR 80..81) non-drama/non-released players (including legacy saves!).
 * - Caps concurrent Drama Shock stars at max 1 (OVR 83..86, €16M..€26M).
 * - Preserves user/club `[최근 방출]` players with canonical pricing (OVR 82+ => 35~45% MV, min €14M+).
 * - Maintains 6..8 total visible listings (GK >= 1, 1~2 €0 emergency slots STRICTLY OVR 72..76).
 * - Guarantees 0 global duplicate IDs via `collectAllManagedPlayerIds` + `dedupeRosterPools`.
 */
export function syncOrRotateAlwaysFaMarket(
  state: GameState,
  options?: { forceRotate?: boolean; sanitizeOnly?: boolean; rng?: () => number },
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
  const prevDramaById: Record<string, FaDramaShockActiveMeta> = {
    ...prevMarket?.dramaShockById,
  };

  const existingPool = season.freeAgentPool ?? [];
  // Enforce max 1 concurrent drama-shock star in FA pool
  const allDramaPlayers = existingPool.filter((p) => Boolean(prevDramaById[p.id]));
  allDramaPlayers.sort((a, b) => {
    const ea = prevDramaById[a.id]?.enteredRound ?? 0;
    const eb = prevDramaById[b.id]?.enteredRound ?? 0;
    return eb - ea || b.ovr - a.ovr;
  });
  const dramaPlayers = allDramaPlayers.slice(0, FA_DRAMA_MAX_CONCURRENT);
  const dramaIdSet = new Set(dramaPlayers.map((p) => p.id));

  const releasedPlayers = existingPool.filter(
    (p) => !dramaIdSet.has(p.id) && !prevDramaById[p.id] && releasedSet.has(p.id),
  );

  // STRICT PURIFICATION: reject any non-drama, non-released player violating general FA OVR/age caps!
  const rawExistingGeneral = existingPool.filter(
    (p) => !dramaIdSet.has(p.id) && !prevDramaById[p.id] && !releasedSet.has(p.id),
  );
  const existingGeneral: Player[] = [];
  let keptVetCount = 0;
  let purgedAbnormalCount = 0;
  for (const p of rawExistingGeneral) {
    if (!isValidGeneralUnallocatedFa(p)) {
      purgedAbnormalCount += 1;
      continue;
    }
    if (p.ovr >= ALWAYS_FA_VET_MIN_OVR) {
      if (keptVetCount >= ALWAYS_FA_MAX_VETERANS) {
        purgedAbnormalCount += 1;
        continue;
      }
      keptVetCount += 1;
    }
    existingGeneral.push(p);
  }

  // Clean up any stale drama metadata whose player left the pool and clamp bonus to €16M..€26M
  const activeDramaById: Record<string, FaDramaShockActiveMeta> = {};
  for (const dp of dramaPlayers) {
    const prevMeta = prevDramaById[dp.id];
    if (prevMeta) {
      activeDramaById[dp.id] = {
        ...prevMeta,
        signingBonusM: Math.max(
          computeDramaShockSigningBonusM(dp.ovr),
          prevMeta.signingBonusM,
        ),
      };
    }
  }

  const sanitizedPoolCount =
    dramaPlayers.length + releasedPlayers.length + existingGeneral.length;
  const needsInitialBuild =
    !prevMarket ||
    sanitizedPoolCount < ALWAYS_FA_MIN_LISTINGS ||
    purgedAbnormalCount > 0;
  const shouldRotate =
    !options?.sanitizeOnly &&
    (Boolean(options?.forceRotate) ||
      (Boolean(prevMarket) &&
        currentRound > 0 &&
        currentRound >= (prevMarket?.nextRotationRound ?? 999)));

  const targetTotal =
    ALWAYS_FA_MIN_LISTINGS +
    Math.floor(rng() * (ALWAYS_FA_MAX_LISTINGS - ALWAYS_FA_MIN_LISTINGS + 1)); // 6..8
  const desiredGeneralCount = clamp(
    Math.max(4, targetTotal - releasedPlayers.length - dramaPlayers.length),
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

  let nextGeneral: Player[] = existingGeneral;
  let lastRotationRound = prevMarket?.lastRotationRound ?? currentRound;
  let nextRotationRound =
    prevMarket?.nextRotationRound ??
    currentRound +
      (ALWAYS_FA_ROTATION_MIN_ROUNDS +
        Math.floor(rng() * (ALWAYS_FA_ROTATION_MAX_ROUNDS - ALWAYS_FA_ROTATION_MIN_ROUNDS + 1)));

  if (needsInitialBuild) {
    const hasGkAlready = [...dramaPlayers, ...releasedPlayers, ...existingGeneral].some(
      (p) => p.position === 'GK',
    );
    const hasEmerg76Already = existingGeneral.some(
      (p) => p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
    );
    const existingVets = existingGeneral.filter((p) => p.ovr >= ALWAYS_FA_VET_MIN_OVR).length;
    const needed = Math.max(0, desiredGeneralCount - existingGeneral.length);
    const minNeeded = Math.max(
      needed,
      (hasGkAlready ? 0 : 1) + (hasEmerg76Already ? 0 : 1),
    );
    const added = pickUnallocatedRealFaCandidates({
      excludeIds: blocked,
      excludeNames,
      count: minNeeded,
      requireGk: !hasGkAlready,
      requireEmergency76: !hasEmerg76Already,
      allowRareVeteran81: existingVets < ALWAYS_FA_MAX_VETERANS,
      maxVeterans: Math.max(0, ALWAYS_FA_MAX_VETERANS - existingVets),
      rng,
    });
    nextGeneral = [...existingGeneral, ...added].slice(0, ALWAYS_FA_MAX_LISTINGS);
    if (!prevMarket) {
      lastRotationRound = currentRound;
      nextRotationRound =
        currentRound +
        (ALWAYS_FA_ROTATION_MIN_ROUNDS +
          Math.floor(rng() * (ALWAYS_FA_ROTATION_MAX_ROUNDS - ALWAYS_FA_ROTATION_MIN_ROUNDS + 1)));
    }
  } else if (shouldRotate) {
    const keepCount = Math.min(existingGeneral.length, Math.max(2, Math.floor(desiredGeneralCount / 2)));
    const shuffledExisting = shuffleWithRng(existingGeneral, rng);
    const keptGeneral = shuffledExisting.slice(0, keepCount);
    const rotatedOut = shuffledExisting.slice(keepCount);
    for (const old of rotatedOut) blocked.add(old.id);
    for (const k of keptGeneral) blocked.add(k.id);

    const hasGkInKept = [...dramaPlayers, ...releasedPlayers, ...keptGeneral].some(
      (p) => p.position === 'GK',
    );
    const hasEmerg76InKept = keptGeneral.some(
      (p) => p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
    );
    const keptVets = keptGeneral.filter((p) => p.ovr >= ALWAYS_FA_VET_MIN_OVR).length;
    const freshCount = Math.max(1, desiredGeneralCount - keptGeneral.length);
    const fresh = pickUnallocatedRealFaCandidates({
      excludeIds: blocked,
      excludeNames,
      count: freshCount,
      requireGk: !hasGkInKept,
      requireEmergency76: !hasEmerg76InKept,
      allowRareVeteran81: keptVets < ALWAYS_FA_MAX_VETERANS,
      maxVeterans: Math.max(0, ALWAYS_FA_MAX_VETERANS - keptVets),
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
    const hasGk = [...dramaPlayers, ...releasedPlayers, ...nextGeneral].some(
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
        blocked.add(gkAdded[0].id);
        nextGeneral = [
          ...nextGeneral.slice(0, Math.max(0, ALWAYS_FA_MAX_LISTINGS - 1)),
          gkAdded[0],
        ];
      }
    }
  }

  // Guarantee at least 1 general player with OVR <= 76 exists for the €0 emergency free slot!
  const hasAnyEmergency76 = [...releasedPlayers, ...nextGeneral].some(
    (p) => !dramaIdSet.has(p.id) && p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
  );
  if (!hasAnyEmergency76) {
    for (const p of nextGeneral) blocked.add(p.id);
    const emergAdded = pickUnallocatedRealFaCandidates({
      excludeIds: blocked,
      excludeNames,
      count: 1,
      requireGk: false,
      requireEmergency76: true,
      allowRareVeteran81: false,
      rng,
    });
    if (emergAdded[0] && emergAdded[0].ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR) {
      // Replace highest-OVR non-GK general slot if already at max cap
      if (nextGeneral.length >= ALWAYS_FA_MAX_LISTINGS) {
        const dropIdx = nextGeneral.findIndex((p) => p.position !== 'GK');
        if (dropIdx !== -1) {
          nextGeneral = [
            ...nextGeneral.slice(0, dropIdx),
            ...nextGeneral.slice(dropIdx + 1),
            emergAdded[0],
          ];
        } else {
          nextGeneral = [...nextGeneral.slice(0, ALWAYS_FA_MAX_LISTINGS - 1), emergAdded[0]];
        }
      } else {
        nextGeneral = [...nextGeneral, emergAdded[0]];
      }
    }
  }

  // Merge dramaPlayers (highest priority) + releasedPlayers + nextGeneral without any duplicate IDs
  const seen = new Set<string>();
  const mergedPool: Player[] = [];
  for (const p of [...dramaPlayers, ...releasedPlayers, ...nextGeneral]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    mergedPool.push(p);
  }

  // STRICT €0 EMERGENCY SLOTS (max 1~2): ONLY players with OVR <= 76 and NEVER drama shock!
  const validEmergencyCandidates = nextGeneral
    .filter((p) => !dramaIdSet.has(p.id) && p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR)
    .sort((a, b) => a.ovr - b.ovr);
  const fallbackEmergencyCandidates =
    validEmergencyCandidates.length > 0
      ? validEmergencyCandidates
      : mergedPool
          .filter((p) => !dramaIdSet.has(p.id) && p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR)
          .sort((a, b) => a.ovr - b.ovr);

  const prevEmergencyId = prevMarket?.emergencyFreePlayerId ?? null;
  const prevEmergencyValid =
    prevEmergencyId &&
    fallbackEmergencyCandidates.some((p) => p.id === prevEmergencyId)
      ? prevEmergencyId
      : null;

  const emergencyFreePlayerIds: string[] = [];
  if (prevEmergencyValid) {
    emergencyFreePlayerIds.push(prevEmergencyValid);
  }
  for (const cand of fallbackEmergencyCandidates) {
    if (emergencyFreePlayerIds.length >= 1) break;
    if (!emergencyFreePlayerIds.includes(cand.id)) {
      emergencyFreePlayerIds.push(cand.id);
    }
  }
  // Optionally grant a 2nd €0 emergency slot when multiple <= 75 backups exist (max 2 total)
  if (
    emergencyFreePlayerIds.length < ALWAYS_FA_MAX_EMERGENCY_SLOTS &&
    fallbackEmergencyCandidates.length >= 2
  ) {
    const second = fallbackEmergencyCandidates.find(
      (c) => !emergencyFreePlayerIds.includes(c.id) && c.ovr <= 75,
    );
    if (second) {
      emergencyFreePlayerIds.push(second.id);
    }
  }
  const emergencyFreePlayerId = emergencyFreePlayerIds[0] ?? null;
  const emergencyIdSet = new Set(emergencyFreePlayerIds);

  const signingBonusById: Record<string, number> = {};
  for (const p of mergedPool) {
    const dramaMeta = activeDramaById[p.id];
    if (dramaMeta) {
      signingBonusById[p.id] = Math.max(
        computeDramaShockSigningBonusM(p.ovr),
        dramaMeta.signingBonusM,
      );
    } else {
      const isEmerg =
        emergencyIdSet.has(p.id) && p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR;
      const isRel = releasedSet.has(p.id);
      signingBonusById[p.id] = computeAlwaysFaSigningBonusM(p, isEmerg, {
        isRecentlyReleased: isRel,
      });
    }
  }

  const nextMarket: AlwaysFaMarketState = {
    generalFeaturedIds: nextGeneral.map((p) => p.id),
    signingBonusById,
    emergencyFreePlayerId,
    emergencyFreePlayerIds,
    lastRotationRound,
    nextRotationRound,
    ...(Object.keys(activeDramaById).length > 0
      ? { dramaShockById: activeDramaById }
      : {}),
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
 * Returns the formatted, deduplicated Always-On FA Market listings for display
 * (SINGLE SOURCE OF TRUTH shared by both `FreeAgentMarketModal` and winter/summer `TransferMarketModal` FA 풀):
 * - Big-Club Locker-Room Fallout Shock FA stars (max 1, OVR 83..86, €16M..€26M) appear at the VERY TOP.
 * - Recently released players (user & other clubs; OVR 82+ strictly priced at 35~45% MV, min €14M+) follow.
 * - General unallocated real FA listings (OVR 72..79 + max 1~2 age 32+ vets 80..81; €0 emergency strictly <= 76) follow cleanly.
 */
export function getAlwaysFaMarketListings(season: SeasonState): AlwaysFaListing[] {
  const pool = season.freeAgentPool ?? [];
  const market = season.alwaysFaMarket;
  const dramaById = market?.dramaShockById ?? {};
  const releasedOrder = new Map<string, number>();
  (season.userReleasedFaIds ?? []).forEach((id, idx) => {
    releasedOrder.set(id, idx);
  });
  const releasedSet = new Set<string>([
    ...(season.userReleasedFaIds ?? []),
    ...(season.releasedToFaIds ?? []),
  ]);
  const emergencySet = new Set<string>([
    ...(market?.emergencyFreePlayerId ? [market.emergencyFreePlayerId] : []),
    ...(market?.emergencyFreePlayerIds ?? []),
  ]);

  const seen = new Set<string>();
  const dramaItems: AlwaysFaListing[] = [];
  const releasedItems: AlwaysFaListing[] = [];
  const generalItems: AlwaysFaListing[] = [];

  for (const p of pool) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const dramaMeta = dramaById[p.id];
    const isDramaShock = Boolean(dramaMeta);
    const isRecentlyReleased = !isDramaShock && releasedSet.has(p.id);

    // Defense-in-depth: hide any unsanitized legacy general OVR 82+ player even before save migration runs
    if (!isDramaShock && !isRecentlyReleased && !isValidGeneralUnallocatedFa(p)) {
      continue;
    }

    // STRICT €0 EMERGENCY CAP: OVR 77+ is NEVER €0 free!
    const isEmergencyFree =
      !isDramaShock &&
      p.ovr <= ALWAYS_FA_EMERGENCY_FREE_MAX_OVR &&
      emergencySet.has(p.id);

    const canonicalBonus = computeAlwaysFaSigningBonusM(p, isEmergencyFree, {
      isDramaShock,
      isRecentlyReleased,
    });
    const storedBonus = dramaMeta
      ? dramaMeta.signingBonusM
      : market?.signingBonusById?.[p.id];
    // Never allow stale/legacy stored fee to undercut canonical floor (e.g. old €0 or €9M on OVR 82+)
    const signingBonusM = isEmergencyFree
      ? 0
      : typeof storedBonus === 'number' && Number.isFinite(storedBonus)
        ? Math.max(canonicalBonus, storedBonus)
        : canonicalBonus;

    const isRareVeteran =
      !isDramaShock &&
      !isRecentlyReleased &&
      p.ovr >= ALWAYS_FA_VET_MIN_OVR &&
      p.ovr <= ALWAYS_FA_VET_MAX_OVR &&
      getPlayerAge(p) >= ALWAYS_FA_RARE_VET_MIN_AGE;

    const item: AlwaysFaListing = {
      player: p,
      signingBonusM,
      isEmergencyFree,
      isRecentlyReleased,
      isRareVeteran,
      ...(dramaMeta
        ? {
            isDramaShock: true,
            dramaOriginClubName: dramaMeta.originClubName,
            dramaReason: dramaMeta.reason,
            dramaExpiresInRounds: Math.max(
              1,
              dramaMeta.expiresRound - season.currentRound,
            ),
          }
        : {}),
    };
    if (isDramaShock) dramaItems.push(item);
    else if (isRecentlyReleased) releasedItems.push(item);
    else generalItems.push(item);
  }

  // Sort drama shock stars by OVR desc and enforce max 1 concurrent
  dramaItems.sort((a, b) => b.player.ovr - a.player.ovr);
  const cappedDramaItems = dramaItems.slice(0, FA_DRAMA_MAX_CONCURRENT);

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

  return [...cappedDramaItems, ...releasedItems, ...generalItems];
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
    // v12.41: keep the real pre-signing club so genuine former-teammate links survive the move
    formerClubs: appendFormerClubOnTransfer(target.player, state.userClub.name),
    leagueId: nextSeason.leagueId,
    acquiredSeasonNumber: nextSeason.seasonNumber ?? 1,
    acquiredVia: 'fa',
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

  // v12.5.0: Apply initial morale -2 penalty when signing a locker-room fallout drama FA star
  const nextConditions = { ...nextSeason.playerConditions };
  if (target.isDramaShock) {
    const existingCond = nextConditions[signedPlayer.id] ?? createDefaultCondition();
    nextConditions[signedPlayer.id] = {
      ...existingCond,
      morale: clampMorale(existingCond.morale + FA_DRAMA_INITIAL_MORALE_PENALTY),
    };
  }

  const nextDramaHints = (nextSeason.faDramaShockHints ?? []).map((ev) =>
    ev.playerId === signedPlayer.id && ev.status === 'released'
      ? { ...ev, status: 'signed_by_user' as const }
      : ev,
  );
  const prevDramaMap = { ...nextSeason.alwaysFaMarket?.dramaShockById };
  delete prevDramaMap[signedPlayer.id];
  const nextAlwaysFaMarket: AlwaysFaMarketState | undefined = nextSeason.alwaysFaMarket
    ? {
        ...nextSeason.alwaysFaMarket,
        dramaShockById: prevDramaMap,
      }
    : undefined;

  nextSeason = recordAcquiredInCurrentWindow(
    {
      ...nextSeason,
      ...(nextBudget ? { budgetState: nextBudget } : {}),
      ...(nextAlwaysFaMarket ? { alwaysFaMarket: nextAlwaysFaMarket } : {}),
      freeAgentPool: nextFaPool,
      userReleasedFaIds: nextUserReleased,
      departedPlayerIds: nextDeparted,
      faSigningsUsed: used + 1,
      playerAdaptationMatches: nextAdapt,
      focusedDevelopmentPlayerIds: nextFocused,
      awakeningPremonitions: nextPremonitions,
      playerConditions: nextConditions,
      ...(nextDramaHints.length > 0 ? { faDramaShockHints: nextDramaHints } : {}),
    },
    signedPlayer.id,
  );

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

interface DramaClubCandidate {
  club: Club;
  leagueId: LeagueId;
  roster: Player[];
  clubAvg: number;
  isOtherLeague: boolean;
}

function collectDramaEligibleClubs(season: SeasonState): DramaClubCandidate[] {
  const out: DramaClubCandidate[] = [];
  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {}) as [
    LeagueId,
    SeasonState['otherLeagues'][LeagueId],
  ][]) {
    if (!bg?.aiRosters) continue;
    for (const club of bg.clubs ?? []) {
      const roster = bg.aiRosters[club.id] ?? [];
      if (roster.length === 0) continue;
      const clubAvg = (club.att + club.mid + club.def) / 3;
      out.push({ club, leagueId: lid, roster, clubAvg, isOtherLeague: true });
    }
  }
  // Fallback: domestic non-user big clubs if otherLeagues had none
  if (out.length === 0) {
    for (const club of season.clubs ?? []) {
      if (club.isUser) continue;
      const roster = season.aiRosters?.[club.id] ?? [];
      if (roster.length === 0) continue;
      const clubAvg = (club.att + club.mid + club.def) / 3;
      out.push({
        club,
        leagueId: season.leagueId,
        roster,
        clubAvg,
        isOtherLeague: false,
      });
    }
  }
  return out;
}

/**
 * Deterministically pre-seeds 2 Big-Club Locker-Room Fallout Contract-Termination FA Shock events
 * per season (1st half 8~13R, 2nd half 24~30R; scaled cleanly for 18-team leagues).
 * News rumors break 2~3 rounds BEFORE actual release so the player can conserve FA quota & cash!
 */
export function ensureFaDramaShockSchedule(state: GameState): FaDramaShockEvent[] {
  const season = state.season;
  if (!season || state.storyMode) return season?.faDramaShockHints ?? [];
  if (season.faDramaShockHints && season.faDramaShockHints.length > 0) {
    return season.faDramaShockHints;
  }

  const rng = createDramaRng(
    `fa-drama-s${season.seasonNumber ?? 1}-${season.leagueId}-${state.userClub.name}-${season.totalRounds}`,
  );
  const clubs = collectDramaEligibleClubs(season);
  if (clubs.length === 0) return [];

  const userIds = new Set(
    [...state.starters, ...state.bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );
  const faIds = new Set((season.freeAgentPool ?? []).map((p) => p.id));

  // Prefer big clubs (clubAvg >= 80) from other Big-5 leagues
  const bigClubs = clubs.filter((c) => c.clubAvg >= 80);
  const searchClubs = bigClubs.length >= 4 ? bigClubs : clubs;

  interface CandidateStar {
    player: Player;
    club: Club;
    leagueId: LeagueId;
    isStarter: boolean;
  }
  const stars: CandidateStar[] = [];
  for (const c of searchClubs) {
    c.roster.forEach((p, idx) => {
      if (userIds.has(p.id) || faIds.has(p.id)) return;
      if (p.isLegend) return;
      if (p.ovr < FA_DRAMA_MIN_OVR || p.ovr > FA_DRAMA_MAX_OVR) return;
      if (isPlayerRetiringLocked(p)) return;
      if (isSoleClubGoalkeeper(c.roster, p.id)) return;
      stars.push({ player: p, club: c.club, leagueId: c.leagueId, isStarter: idx < 11 });
    });
  }
  if (stars.length === 0) return [];

  // Prefer starters first, then deterministic shuffle within tier
  const starterStars = shuffleWithRng(
    stars.filter((s) => s.isStarter),
    rng,
  );
  const rotationStars = shuffleWithRng(
    stars.filter((s) => !s.isStarter),
    rng,
  );
  const ordered = [...starterStars, ...rotationStars];

  const is18Team = season.totalRounds <= 34;
  const firstReleaseRound = is18Team
    ? 7 + Math.floor(rng() * 5) // 7..11R
    : 8 + Math.floor(rng() * 6); // 8..13R
  const secondReleaseRound = is18Team
    ? 21 + Math.floor(rng() * 6) // 21..26R
    : 24 + Math.floor(rng() * 7); // 24..30R

  const scheduleSpecs: Array<{ half: 'first' | 'second'; releaseRound: number }> = [
    { half: 'first', releaseRound: firstReleaseRound },
    { half: 'second', releaseRound: secondReleaseRound },
  ];

  const usedPlayerIds = new Set<string>();
  const usedClubIds = new Set<string>();
  const events: FaDramaShockEvent[] = [];

  for (const spec of scheduleSpecs) {
    const pick = ordered.find(
      (s) => !usedPlayerIds.has(s.player.id) && !usedClubIds.has(s.club.id),
    );
    if (!pick) break;
    usedPlayerIds.add(pick.player.id);
    usedClubIds.add(pick.club.id);

    const leadRounds = rng() < 0.5 ? 2 : 3; // 2..3 rounds before release
    const stayRounds = rng() < 0.5 ? 4 : 5; // 4..5 rounds in FA before another big club signs him
    const rumorRound = Math.max(1, spec.releaseRound - leadRounds);
    const expiresRound = Math.min(season.totalRounds, spec.releaseRound + stayRounds);
    const reason =
      DRAMA_SHOCK_REASONS[Math.floor(rng() * DRAMA_SHOCK_REASONS.length)];

    events.push({
      id: `fa-drama-s${season.seasonNumber ?? 1}-${spec.half}-${pick.player.id}`,
      half: spec.half,
      playerId: pick.player.id,
      playerName: pick.player.name,
      position: pick.player.position,
      ovr: pick.player.ovr,
      originClubId: pick.club.id,
      originClubName: pick.club.name,
      originLeagueId: pick.leagueId,
      rumorRound,
      releaseRound: spec.releaseRound,
      expiresRound,
      signingBonusM: computeDramaShockSigningBonusM(pick.player.ovr),
      reason,
      status: 'scheduled',
    });
  }

  return events;
}

/**
 * Advances Big-Club Locker-Room Fallout FA Shock events for the current league round:
 * 1) `rumorRound <= currentRound < releaseRound`: marks `rumored` (newsEngine publishes 2~3R warning)
 * 2) `currentRound >= releaseRound`: atomically terminates contract from origin club (refilling origin
 *    club to 16 players) and moves star straight into `freeAgentPool` + `dramaShockById`
 * 3) `currentRound >= expiresRound`: if user didn't sign within 4~5R, another big club snaps him up
 *    (trimming surplus to FA) so global roster integrity remains 100% duplicate-free.
 */
export function processFaDramaShockRoundEvents(state: GameState): GameState {
  if (!state.season || state.storyMode) return state;

  let working = state;
  let season = working.season!;
  const currentRound = season.currentRound;
  let events: FaDramaShockEvent[] =
    season.faDramaShockHints && season.faDramaShockHints.length > 0
      ? season.faDramaShockHints.map((e) => ({ ...e }))
      : ensureFaDramaShockSchedule(working);

  if (events.length === 0) return state;

  let stateMutated = !season.faDramaShockHints || season.faDramaShockHints.length === 0;
  const addedNewsCues: RecentMarketNewsCue[] = [];
  const nextDramaById: Record<string, FaDramaShockActiveMeta> = {
    ...season.alwaysFaMarket?.dramaShockById,
  };
  let dramaMetaChanged = false;

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];

    // 1) Pre-announcement rumor window (2~3R prior)
    if (
      ev.status === 'scheduled' &&
      currentRound >= ev.rumorRound &&
      currentRound < ev.releaseRound
    ) {
      events[i] = { ...ev, status: 'rumored' };
      stateMutated = true;
      continue;
    }

    // 2) Actual mutual contract termination -> atomic move to FA pool
    if (
      (ev.status === 'scheduled' || ev.status === 'rumored') &&
      currentRound >= ev.releaseRound
    ) {
      const rel = releaseAiClubPlayerToFreeAgent(working, {
        playerId: ev.playerId,
        originClubId: ev.originClubId,
        markRecentlyReleased: false,
      });
      if (rel.releasedPlayer && rel.state.season) {
        working = rel.state;
        season = working.season!;
        events[i] = { ...ev, status: 'released' };
        nextDramaById[ev.playerId] = {
          eventId: ev.id,
          originClubId: ev.originClubId,
          originClubName: ev.originClubName,
          signingBonusM: ev.signingBonusM,
          enteredRound: currentRound,
          expiresRound: ev.expiresRound,
          reason: ev.reason,
        };
        dramaMetaChanged = true;
        stateMutated = true;
        addedNewsCues.push({
          id: `fa-drama-rel-${ev.id}`,
          kind: 'fa_drama_released',
          round: currentRound,
          playerId: ev.playerId,
          playerName: ev.playerName,
          position: ev.position,
          ovr: ev.ovr,
          clubName: ev.originClubName,
          feeM: ev.signingBonusM,
          reason: ev.reason,
        });
      }
      continue;
    }

    // 3) Natural expiry after 4~5 rounds -> another big club signs him away cleanly
    if (ev.status === 'released' && currentRound >= ev.expiresRound) {
      const inFa = (season.freeAgentPool ?? []).find((p) => p.id === ev.playerId);
      if (inFa) {
        const clubs = collectDramaEligibleClubs(season)
          .filter((c) => c.club.id !== ev.originClubId && c.clubAvg >= 80)
          .sort((a, b) => b.clubAvg - a.clubAvg);
        const fallbackClubs = collectDramaEligibleClubs(season).filter(
          (c) => c.club.id !== ev.originClubId,
        );
        const pool = clubs.length > 0 ? clubs : fallbackClubs;
        const rng = createDramaRng(`fa-expire-${ev.id}-${currentRound}`);
        const buyer = pool[Math.floor(rng() * Math.min(pool.length, 10))];
        if (buyer) {
          working = signFreeAgentToAiClub(working, {
            targetClub: buyer.club,
            targetLeagueId: buyer.leagueId,
            player: inFa,
          });
          season = working.season!;
          events[i] = {
            ...ev,
            status: 'signed_by_other',
            signedByClubName: buyer.club.name,
          };
          delete nextDramaById[ev.playerId];
          dramaMetaChanged = true;
          stateMutated = true;
        }
      } else {
        delete nextDramaById[ev.playerId];
        dramaMetaChanged = true;
        events[i] = { ...ev, status: 'signed_by_other' };
        stateMutated = true;
      }
    }
  }

  if (!stateMutated && !dramaMetaChanged) return state;

  const prevMarket = season.alwaysFaMarket;
  const nextSigningBonusById: Record<string, number> = {
    ...prevMarket?.signingBonusById,
  };
  for (const [pid, meta] of Object.entries(nextDramaById)) {
    nextSigningBonusById[pid] = meta.signingBonusM;
  }

  const nextMarket: AlwaysFaMarketState | undefined = prevMarket
    ? {
        ...prevMarket,
        signingBonusById: nextSigningBonusById,
        dramaShockById: nextDramaById,
      }
    : undefined;

  const prevCues = season.recentMarketNewsCues ?? [];
  const mergedCues =
    addedNewsCues.length > 0
      ? [
          ...addedNewsCues.filter((c) => !prevCues.some((p) => p.id === c.id)),
          ...prevCues,
        ].slice(0, 12)
      : prevCues;

  const updatedState: GameState = {
    ...working,
    season: {
      ...season,
      faDramaShockHints: events,
      ...(nextMarket ? { alwaysFaMarket: nextMarket } : {}),
      recentMarketNewsCues: mergedCues,
    },
  };

  return dramaMetaChanged ? syncOrRotateAlwaysFaMarket(updatedState) : updatedState;
}

/**
 * v12.88 An expiring player the user lets go in the offseason now really joins a Big-5 club, as the
 * offseason copy promises. Before this he stayed in the free-agent pool, so releasing and re-signing
 * him (Step 4 "최근 방출") cost less than renewing. Deterministic: the club comes from a seeded pick.
 */
export function signUserReleasedPlayerToAiClub(
  state: GameState,
  player: Player,
  seedKey: string,
): GameState {
  if (!state.season || player.isLegend) return state;
  const inPool = (state.season.freeAgentPool ?? []).find((p) => p.id === player.id);
  if (!inPool) return state;
  const all = collectDramaEligibleClubs(state.season).filter((c) => !c.club.isUser);
  const strong = all.filter((c) => c.clubAvg >= 78).sort((a, b) => b.clubAvg - a.clubAvg);
  const pool = strong.length > 0 ? strong : all;
  if (pool.length === 0) return state;
  const rng = createDramaRng(`user-expiry-release-${seedKey}-${player.id}`);
  const buyer = pool[Math.floor(rng() * Math.min(pool.length, 10))];
  if (!buyer) return state;
  return signFreeAgentToAiClub(state, {
    targetClub: buyer.club,
    targetLeagueId: buyer.leagueId,
    player: inPool,
  });
}
