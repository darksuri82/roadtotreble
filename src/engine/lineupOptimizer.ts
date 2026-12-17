import { FORMATIONS } from '../data/formations';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';
import type { PlayerIndividualRoleAssignment } from '../types/tactics';
import { calculateChemistry } from './chemistryEngine';
import { evaluatePlayerRoleSuitability } from './playerRoleTacticsEngine';
import { evaluatePositionFit } from './positionEngine';

/**
 * v12.61: optional lineup constraints shared by the user-facing optimizers.
 * - `unavailableIds`: injured / suspended players. They are never placed in the XI and stay on the bench.
 * - `individualRoles`: the user's individual role assignments. Role holders earn a continuous
 *   bonus for slots where their role suits them, so a one-click optimize no longer drops an S role to C.
 */
export interface LineupConstraintOptions {
  unavailableIds?: ReadonlySet<string> | null;
  individualRoles?: readonly PlayerIndividualRoleAssignment[] | null;
  /**
   * v12.72.0: 스토리 집중 육성 대상처럼 "선발로 남겨야 하는" 선수. 주 포지션 칸이 있을 때만 우대한다
   * (포지션을 벗어난 기용·부상 선수는 우대하지 않는다).
   */
  preferStartIds?: ReadonlySet<string> | null;
}

/** 주 포지션에 선 우대 선수 1명당 OVR 환산 가산 (선택용 가중치일 뿐 능력치에는 영향 없음). */
const PREFER_START_OVR_BONUS = 8;

/** An injured / suspended starter only stays in the XI when no fit player is left to take the slot. */
const UNAVAILABLE_STARTER_PENALTY = 400;

/** Role suitability (0..100) weight in OVR units: a perfect role fit is worth +3 OVR, never a penalty. */
const ROLE_SUITABILITY_OVR_WEIGHT = 0.03;

function buildRoleLookup(
  roles: readonly PlayerIndividualRoleAssignment[] | null | undefined,
): Map<string, PlayerIndividualRoleAssignment['roleId']> | null {
  if (!roles || roles.length === 0) return null;
  const map = new Map<string, PlayerIndividualRoleAssignment['roleId']>();
  for (const r of roles) {
    if (r?.playerId && r.roleId) map.set(r.playerId, r.roleId);
  }
  return map.size > 0 ? map : null;
}

function roleSuitabilityOvrBonus(
  player: Player,
  slotIndex: number,
  formation: FormationId,
  roleLookup: Map<string, PlayerIndividualRoleAssignment['roleId']> | null,
  managerTraitId: ManagerTraitId | null,
): number {
  if (!roleLookup) return 0;
  const roleId = roleLookup.get(player.id);
  if (!roleId) return 0;
  const slot = FORMATIONS[formation].slots[slotIndex];
  if (!slot) return 0;
  try {
    const suit = evaluatePlayerRoleSuitability(player, slot.subPosition, roleId, managerTraitId);
    return Math.max(0, suit.score) * ROLE_SUITABILITY_OVR_WEIGHT;
  } catch {
    return 0;
  }
}

/**
 * Hungarian Algorithm (Kuhn-Munkres) for maximum-weight bipartite assignment.
 * Given an R x C weight matrix (with R <= C or R > C), returns an array `assignment`
 * of length R where `assignment[r]` is the assigned column index (or -1 if unassigned when R > C).
 */
function solveMaxWeightAssignment(weights: number[][]): number[] {
  const rows = weights.length;
  if (rows === 0) return [];
  const cols = weights[0].length;
  if (cols === 0) return Array.from({ length: rows }, () => -1);

  const transposed = rows > cols;
  const n = transposed ? cols : rows;
  const m = transposed ? rows : cols;

  // Build cost matrix (minimization of -weight)
  const maxVal = weights.reduce(
    (acc, row) => Math.max(acc, ...row),
    Number.NEGATIVE_INFINITY,
  );
  const cost: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => {
      if (i === 0 || j === 0) return 0;
      const w = transposed ? weights[j - 1][i - 1] : weights[i - 1][j - 1];
      return maxVal - w;
    }),
  );

  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);

  for (let i = 1; i <= n; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(Number.POSITIVE_INFINITY);
    const used = new Array<boolean>(m + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;

      for (let j = 1; j <= m; j += 1) {
        if (used[j]) continue;
        const cur = cost[i0][j] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= m; j += 1) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= m; j += 1) {
    if (p[j] > 0) {
      if (transposed) {
        result[j - 1] = p[j] - 1;
      } else {
        result[p[j] - 1] = j - 1;
      }
    }
  }
  return result;
}

/**
 * Smart Formation Remapping:
 * When switching formations, maps existing starters onto the new formation's 11 slots
 * using optimal 1:1 assignment based on position fit (main/secondary/effective OVR)
 * and spatial pitch proximity (so left-sided players stay left, CBs stay CB, GK stays GK).
 */
export function remapStartersForFormation(
  starters: (Player | null)[],
  prevFormation: FormationId,
  nextFormation: FormationId,
  managerTraitId: ManagerTraitId | null = null,
  options: LineupConstraintOptions = {},
): (Player | null)[] {
  if (prevFormation === nextFormation) {
    return [...starters];
  }
  const roleLookup = buildRoleLookup(options.individualRoles);

  const prevSlots = FORMATIONS[prevFormation].slots;
  const nextSlots = FORMATIONS[nextFormation].slots;

  const filledEntries: { player: Player; prevIndex: number }[] = [];
  for (let i = 0; i < starters.length; i += 1) {
    const p = starters[i];
    if (p) filledEntries.push({ player: p, prevIndex: i });
  }

  if (filledEntries.length === 0) {
    return Array.from({ length: 11 }, () => null);
  }

  const weights = filledEntries.map(({ player, prevIndex }) => {
    const prevSlot = prevSlots[prevIndex];
    return nextSlots.map((nextSlot) => {
      const fit = evaluatePositionFit(
        player,
        nextSlot.subPosition,
        managerTraitId,
        nextSlot.alternateSubPositions,
      );
      const fitTierBonus =
        fit.fit === 'main'
          ? 320
          : fit.fit === 'secondary'
            ? 140
            : fit.fit === 'out_of_pos'
              ? 20
              : -420;
      const sameSubBonus = prevSlot.subPosition === nextSlot.subPosition ? 65 : 0;
      const dist = Math.hypot(prevSlot.x - nextSlot.x, prevSlot.y - nextSlot.y);
      const proximityBonus = Math.max(0, 55 - dist * 0.75);
      const roleBonus =
        roleLookup !== null
          ? roleSuitabilityOvrBonus(
              player,
              nextSlots.indexOf(nextSlot),
              nextFormation,
              roleLookup,
              managerTraitId,
            ) * 10
          : 0;
      return fit.effectiveOvr * 10 + fitTierBonus + sameSubBonus + proximityBonus + roleBonus;
    });
  });

  const assignment = solveMaxWeightAssignment(weights);
  const nextStarters: (Player | null)[] = Array.from({ length: 11 }, () => null);

  for (let i = 0; i < filledEntries.length; i += 1) {
    const slotIdx = assignment[i];
    if (slotIdx >= 0 && slotIdx < 11) {
      nextStarters[slotIdx] = filledEntries[i].player;
    }
  }

  return nextStarters;
}

function evaluateFullLineupObjective(
  starters: (Player | null)[],
  formation: FormationId,
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null,
  userClubName: string | null = null,
  roleLookup: Map<string, PlayerIndividualRoleAssignment['roleId']> | null = null,
  unavailableIds: ReadonlySet<string> | null = null,
  preferStartIds: ReadonlySet<string> | null = null,
): number {
  const slots = FORMATIONS[formation].slots;
  let effectiveOvrSum = 0;
  let fitShapeBonus = 0;
  let roleBonus = 0;
  let unavailablePenalty = 0;
  let preferBonus = 0;

  for (let i = 0; i < slots.length; i += 1) {
    const player = starters[i];
    if (!player) continue;
    const fit = evaluatePositionFit(
      player,
      slots[i].subPosition,
      managerTraitId,
      slots[i].alternateSubPositions,
    );
    effectiveOvrSum += fit.effectiveOvr;
    if (fit.fit === 'main') fitShapeBonus += 1.2;
    else if (fit.fit === 'secondary') fitShapeBonus += 0.3;
    else if (fit.fit === 'severe') fitShapeBonus -= 18;
    if (roleLookup) roleBonus += roleSuitabilityOvrBonus(player, i, formation, roleLookup, managerTraitId);
    if (unavailableIds?.has(player.id)) unavailablePenalty += UNAVAILABLE_STARTER_PENALTY;
    else if (fit.fit === 'main' && preferStartIds?.has(player.id)) preferBonus += PREFER_START_OVR_BONUS;
  }

  const chem = calculateChemistry(formation, starters, tactic, managerTraitId, undefined, { userClubName });
  // Chemistry OVR bonus applies across the whole XI (11 players) plus gentle tie-breaker on total chemistry
  return effectiveOvrSum + chem.chemistryOvrBonus * 11 + chem.total * 0.08 + fitShapeBonus + roleBonus - unavailablePenalty + preferBonus;
}

const BENCH_LINE_ORDER: Record<Player['position'], number> = {
  GK: 0,
  DF: 1,
  MF: 2,
  FW: 3,
};

function organizeBenchSlots(
  benchPlayers: Player[],
  minSlots = 5,
): (Player | null)[] {
  const sorted = [...benchPlayers].sort(
    (a, b) =>
      (BENCH_LINE_ORDER[a.position] ?? 9) - (BENCH_LINE_ORDER[b.position] ?? 9) ||
      b.ovr - a.ovr,
  );
  const slotCount = Math.max(minSlots, sorted.length);
  return Array.from({ length: slotCount }, (_, i) => sorted[i] ?? null);
}

/**
 * One-Click Auto-Optimal Best XI + Bench (`[빠른 선발]`):
 * Evaluates all owned players (16 standard or larger Story Mode squads) for the current formation,
 * tactic, and manager trait, maximizing Effective OVR + Chemistry without dropping any bench player.
 */
export function optimizeBestLineup(
  currentStarters: (Player | null)[],
  currentBench: (Player | null)[],
  formation: FormationId,
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null = null,
  /** v12.41: the user's club name (no fake same-club lines in the chemistry tie-breaker). */
  userClubName: string | null = null,
  /** v12.61: keep injured / suspended players out of the XI and keep individual roles at a good grade. */
  options: LineupConstraintOptions = {},
): { starters: (Player | null)[]; bench: (Player | null)[] } {
  const targetBenchSize = Math.max(5, currentBench.length);
  const roleLookup = buildRoleLookup(options.individualRoles);
  const unavailableIds =
    options.unavailableIds && options.unavailableIds.size > 0 ? options.unavailableIds : null;
  const preferStartIds =
    options.preferStartIds && options.preferStartIds.size > 0 ? options.preferStartIds : null;
  const pool: Player[] = [];
  const seen = new Set<string>();

  for (const p of [...currentStarters, ...currentBench]) {
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      pool.push(p);
    }
  }

  if (pool.length === 0) {
    return {
      starters: Array.from({ length: 11 }, () => null),
      bench: Array.from({ length: targetBenchSize }, () => null),
    };
  }

  const slots = FORMATIONS[formation].slots;

  // Phase 1: Exact Hungarian assignment maximizing positional Effective OVR
  const seedWeights = pool.map((player) =>
    slots.map((slot) => {
      const fit = evaluatePositionFit(
        player,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      const fitBonus =
        fit.fit === 'main'
          ? 45
          : fit.fit === 'secondary'
            ? 14
            : fit.fit === 'out_of_pos'
              ? -12
              : -220;
      const roleBonus = roleLookup
        ? roleSuitabilityOvrBonus(player, slots.indexOf(slot), formation, roleLookup, managerTraitId) * 10
        : 0;
      const unavailable = unavailableIds?.has(player.id) ? UNAVAILABLE_STARTER_PENALTY * 10 : 0;
      const prefer =
        !unavailable && fit.fit === 'main' && preferStartIds?.has(player.id)
          ? PREFER_START_OVR_BONUS * 10
          : 0;
      return fit.effectiveOvr * 10 + fitBonus + roleBonus - unavailable + prefer;
    }),
  );

  const assignment = solveMaxWeightAssignment(seedWeights);
  const starters: (Player | null)[] = Array.from({ length: 11 }, () => null);
  const usedInXI = new Set<number>();

  for (let i = 0; i < pool.length; i += 1) {
    const slotIdx = assignment[i];
    if (slotIdx >= 0 && slotIdx < 11) {
      starters[slotIdx] = pool[i];
      usedInXI.add(i);
    }
  }

  const benchPool: Player[] = [];
  for (let i = 0; i < pool.length; i += 1) {
    if (!usedInXI.has(i)) benchPool.push(pool[i]);
  }

  // Phase 2: 2-opt local optimization for combined Effective OVR + Chemistry (club, nation, playstyle)
  let bestScore = evaluateFullLineupObjective(
    starters,
    formation,
    tactic,
    managerTraitId,
    userClubName,
    roleLookup,
    unavailableIds,
    preferStartIds,
  );

  for (let pass = 0; pass < 6; pass += 1) {
    let improved = false;

    // 2a) Starter <-> Starter swaps (optimizes chemistry link adjacency and multi-position layout)
    for (let i = 0; i < 11; i += 1) {
      for (let j = i + 1; j < 11; j += 1) {
        if (!starters[i] && !starters[j]) continue;
        [starters[i], starters[j]] = [starters[j], starters[i]];
        const candidateScore = evaluateFullLineupObjective(
          starters,
          formation,
          tactic,
          managerTraitId,
          userClubName,
          roleLookup,
          unavailableIds,
          preferStartIds,
        );
        if (candidateScore > bestScore + 0.001) {
          bestScore = candidateScore;
          improved = true;
        } else {
          [starters[i], starters[j]] = [starters[j], starters[i]];
        }
      }
    }

    // 2b) Starter <-> Bench swaps (brings in bench players if Effective OVR + Chemistry improves)
    for (let s = 0; s < 11; s += 1) {
      for (let b = 0; b < benchPool.length; b += 1) {
        const prevStarter = starters[s];
        const prevBench = benchPool[b];
        starters[s] = prevBench;
        const candidateScore = evaluateFullLineupObjective(
          starters,
          formation,
          tactic,
          managerTraitId,
          userClubName,
          roleLookup,
          unavailableIds,
          preferStartIds,
        );
        if (candidateScore > bestScore + 0.001) {
          bestScore = candidateScore;
          if (prevStarter) {
            benchPool[b] = prevStarter;
          } else {
            benchPool.splice(b, 1);
          }
          improved = true;
        } else {
          starters[s] = prevStarter;
        }
      }
    }

    if (!improved) break;
  }

  return {
    starters,
    bench: organizeBenchSlots(benchPool, targetBenchSize),
  };
}

/**
 * Halftime / In-Match Quick Best Arrangement (`하프타임 [빠른 선발]`):
 * Optimizes slot positions ONLY among the 11 players currently on the pitch
 * for the selected formation and tactic, maximizing Effective OVR + Chemistry
 * without touching the bench (so subbed-out players are never illegally re-entered
 * and substitution counts are preserved).
 */
export function optimizeCurrentStartersForFormation(
  currentStarters: (Player | null)[],
  formation: FormationId,
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null = null,
  /** v12.41: the user's club name (no fake same-club lines in the chemistry tie-breaker). */
  userClubName: string | null = null,
  /** v12.61: individual roles stay at a good grade (players on the pitch are never swapped out here). */
  options: Pick<LineupConstraintOptions, 'individualRoles'> = {},
): (Player | null)[] {
  const roleLookup = buildRoleLookup(options.individualRoles);
  const activePlayers = currentStarters.filter((p): p is Player => p !== null);
  if (activePlayers.length === 0) {
    return Array.from({ length: 11 }, () => null);
  }

  const slots = FORMATIONS[formation].slots;

  // Phase 1: Hungarian assignment maximizing positional Effective OVR
  const weights = activePlayers.map((player) =>
    slots.map((slot) => {
      const fit = evaluatePositionFit(
        player,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      const fitBonus =
        fit.fit === 'main'
          ? 55
          : fit.fit === 'secondary'
            ? 18
            : fit.fit === 'out_of_pos'
              ? -12
              : -260;
      const roleBonus = roleLookup
        ? roleSuitabilityOvrBonus(player, slots.indexOf(slot), formation, roleLookup, managerTraitId) * 10
        : 0;
      return fit.effectiveOvr * 10 + fitBonus + roleBonus;
    }),
  );

  const assignment = solveMaxWeightAssignment(weights);
  const starters: (Player | null)[] = Array.from({ length: 11 }, () => null);
  for (let i = 0; i < activePlayers.length; i += 1) {
    const slotIdx = assignment[i];
    if (slotIdx >= 0 && slotIdx < 11) {
      starters[slotIdx] = activePlayers[i];
    }
  }

  // Phase 2: 2-opt starter <-> starter swaps to maximize combined Effective OVR + Chemistry
  let bestScore = evaluateFullLineupObjective(
    starters,
    formation,
    tactic,
    managerTraitId,
    userClubName,
    roleLookup,
  );

  for (let pass = 0; pass < 5; pass += 1) {
    let improved = false;
    for (let i = 0; i < 11; i += 1) {
      for (let j = i + 1; j < 11; j += 1) {
        if (!starters[i] && !starters[j]) continue;
        [starters[i], starters[j]] = [starters[j], starters[i]];
        const candidateScore = evaluateFullLineupObjective(
          starters,
          formation,
          tactic,
          managerTraitId,
          userClubName,
          roleLookup,
        );
        if (candidateScore > bestScore + 0.001) {
          bestScore = candidateScore;
          improved = true;
        } else {
          [starters[i], starters[j]] = [starters[j], starters[i]];
        }
      }
    }
    if (!improved) break;
  }

  return starters;
}

/**
 * Re-optimizes an AI club's roster array after a trade or squad mutation so that:
 * - Indices `0..10` ALWAYS hold the optimal Best XI mapped 1:1 to `formation`'s slots
 *   (maximizing positional Effective OVR so newly acquired starter-grade players immediately start).
 * - Remaining bench/depth players follow at indices `11+` sorted by OVR descending.
 */
export function reoptimizeAiClubRoster(params: {
  roster: readonly Player[];
  formation: FormationId;
  managerTraitId?: ManagerTraitId | null;
}): Player[] {
  const { roster, formation, managerTraitId = null } = params;
  const deduped: Player[] = [];
  const seen = new Set<string>();
  for (const p of roster) {
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      deduped.push(p);
    }
  }
  if (deduped.length <= 1) return deduped;

  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
  const weights = deduped.map((player) =>
    slots.map((slot) => {
      const fit = evaluatePositionFit(
        player,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      const fitBonus =
        fit.fit === 'main'
          ? 42
          : fit.fit === 'secondary'
            ? 14
            : fit.fit === 'out_of_pos'
              ? -14
              : -260;
      return fit.effectiveOvr * 10 + fitBonus;
    }),
  );

  const assignment = solveMaxWeightAssignment(weights);
  const starters: (Player | null)[] = Array.from({ length: 11 }, () => null);
  const used = new Set<number>();
  for (let i = 0; i < deduped.length; i += 1) {
    const slotIdx = assignment[i];
    if (slotIdx >= 0 && slotIdx < 11) {
      starters[slotIdx] = deduped[i];
      used.add(i);
    }
  }

  const bench: Player[] = [];
  for (let i = 0; i < deduped.length; i += 1) {
    if (!used.has(i)) bench.push(deduped[i]);
  }
  bench.sort((a, b) => b.ovr - a.ovr);

  // Fill any rare unassigned starter slot from bench before returning compact array
  const orderedStarters: Player[] = [];
  for (let s = 0; s < 11; s += 1) {
    const p = starters[s];
    if (p) {
      orderedStarters.push(p);
    } else if (bench.length > 0) {
      orderedStarters.push(bench.shift()!);
    }
  }

  return [...orderedStarters, ...bench];
}

function avgLineOvr(xi: readonly Player[], positions: Player['position'][]): number {
  const matching = xi.filter((p) => positions.includes(p.position));
  if (matching.length === 0) {
    return xi.length > 0 ? xi.reduce((s, p) => s + p.ovr, 0) / xi.length : 78;
  }
  return matching.reduce((s, p) => s + p.ovr, 0) / matching.length;
}

/**
 * Smoothly updates an AI club's static `att / mid / def` ratings in proportion to the
 * Best-XI line OVR shift caused by a trade so acquired superstars tangibly lift the club's
 * match strength without distorting league baselines.
 */
export function adjustAiClubRatingsForRosterChange<
  TClub extends { att: number; mid: number; def: number },
>(club: TClub, prevRoster: readonly Player[], nextRoster: readonly Player[]): TClub {
  const prevXi = prevRoster.slice(0, 11);
  const nextXi = nextRoster.slice(0, 11);
  if (prevXi.length === 0 || nextXi.length === 0) return club;

  const attDelta = (avgLineOvr(nextXi, ['FW']) - avgLineOvr(prevXi, ['FW'])) * 0.75;
  const midDelta = (avgLineOvr(nextXi, ['MF']) - avgLineOvr(prevXi, ['MF'])) * 0.75;
  const defDelta =
    (avgLineOvr(nextXi, ['DF', 'GK']) - avgLineOvr(prevXi, ['DF', 'GK'])) * 0.75;

  const clampRating = (base: number, delta: number): number => {
    const boundedDelta = Math.max(-5, Math.min(5, Math.round(delta)));
    return Math.max(65, Math.min(95, base + boundedDelta));
  };

  const att = clampRating(club.att, attDelta);
  const mid = clampRating(club.mid, midDelta);
  const def = clampRating(club.def, defDelta);
  if (att === club.att && mid === club.mid && def === club.def) return club;
  return { ...club, att, mid, def };
}

