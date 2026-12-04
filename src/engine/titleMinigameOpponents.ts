import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import type { ManagerAvatarConfig } from '../types/game';
import type { HallOfFameEntry } from '../types/legacy';
import { pickRivalProfile } from './titleMinigameEngine';

export interface MinigameOpponentProfile {
  id: string;
  name: string;
  clubName: string;
  avatar: ManagerAvatarConfig;
  primaryColor: string;
  secondaryColor: string;
  isUserHof?: boolean;
}

/**
 * Builds the deduplicated pool of Hall of Fame managers for the title 1v1 minigame:
 * - All iconic legendary managers from HISTORICAL_BENCHMARK_TEAMS & ERA_BEST_XI_DREAM_TEAMS
 * - Plus any archived user Hall of Fame managers whose name differs from the current active manager
 */
export function buildHofOpponentPool(params?: {
  userHofEntries?: readonly HallOfFameEntry[];
  excludeManagerName?: string;
}): MinigameOpponentProfile[] {
  const excludedName = (params?.excludeManagerName ?? '').trim().toLowerCase();
  const byName = new Map<string, MinigameOpponentProfile>();

  const register = (entry: MinigameOpponentProfile) => {
    const key = entry.name.trim().toLowerCase();
    if (!key) return;
    if (excludedName && key === excludedName) return;
    if (byName.has(key)) return;
    byName.set(key, entry);
  };

  for (const team of HISTORICAL_BENCHMARK_TEAMS) {
    register({
      id: team.id,
      name: team.managerName,
      clubName: team.displayName,
      avatar: team.managerAvatar,
      primaryColor: team.userClub.primaryColor,
      secondaryColor: team.userClub.secondaryColor,
    });
  }

  for (const eraTeam of ERA_BEST_XI_DREAM_TEAMS) {
    register({
      id: eraTeam.id,
      name: eraTeam.managerName,
      clubName: eraTeam.displayName,
      avatar: eraTeam.managerAvatar,
      primaryColor: eraTeam.userClub.primaryColor,
      secondaryColor: eraTeam.userClub.secondaryColor,
    });
  }

  if (params?.userHofEntries) {
    for (const hof of params.userHofEntries) {
      if (!hof.managerName || !hof.managerAvatar) continue;
      register({
        id: `user-hof-${hof.id}`,
        name: hof.managerName,
        clubName: hof.userClub.name,
        avatar: hof.managerAvatar,
        primaryColor: hof.userClub.primaryColor,
        secondaryColor: hof.userClub.secondaryColor,
        isUserHof: true,
      });
    }
  }

  return Array.from(byName.values());
}

/**
 * Randomly selects a Hall of Fame manager opponent from the pool,
 * avoiding immediate repeats whenever multiple candidates exist.
 */
export function pickRandomHofOpponent(
  pool: readonly MinigameOpponentProfile[],
  options?: {
    excludeId?: string | null;
    userPrimaryColor?: string;
    rng?: () => number;
  },
): MinigameOpponentProfile {
  if (pool.length === 0) {
    const fallback = pickRivalProfile(options?.userPrimaryColor);
    return {
      id: 'hof-fallback',
      name: '명전 감독',
      clubName: '명예의 전당',
      avatar: fallback.avatar,
      primaryColor: fallback.primaryColor,
      secondaryColor: fallback.secondaryColor,
    };
  }

  const filtered =
    options?.excludeId && pool.length > 1
      ? pool.filter((m) => m.id !== options.excludeId)
      : pool;
  const candidates = filtered.length > 0 ? filtered : pool;
  const rand = options?.rng ? options.rng() : Math.random();
  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(rand * candidates.length)),
  );
  return candidates[idx];
}
