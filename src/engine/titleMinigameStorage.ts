import {
  MINIGAME_100_GOALS_ACHIEVEMENT_ID,
  MINIGAME_100_GOALS_TARGET,
} from '../data/achievements';
import { unlockAchievementsInStorage } from './legacyEngine';
import type { LegacyStorageState } from '../types/legacy';

export const TITLE_MINIGAME_GOALS_STORAGE_KEY = 'rtt_minigame_total_goals';

export function loadMinigameTotalGoals(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(TITLE_MINIGAME_GOALS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return parsed;
  } catch {
    return 0;
  }
}

export function saveMinigameTotalGoals(totalGoals: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalGoals) ? totalGoals : 0));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TITLE_MINIGAME_GOALS_STORAGE_KEY, String(safe));
    } catch {
      // Ignore storage quota/privacy errors
    }
  }
  return safe;
}

export interface RecordMinigameGoalResult {
  totalGoals: number;
  newlyUnlockedIds: string[];
  legacyState: LegacyStorageState | null;
}

/**
 * Permanently increments the title minigame goal counter in localStorage
 * and unlocks the 100-goal Easter Egg achievement once totalGoals >= 100.
 * Pure meta-layer record with zero effect on main season gameplay or saves.
 */
export function recordMinigameGoalAndCheckAchievement(params?: {
  clubName?: string;
  increment?: number;
}): RecordMinigameGoalResult {
  const step = Math.max(0, Math.floor(params?.increment ?? 1));
  const nextTotal = saveMinigameTotalGoals(loadMinigameTotalGoals() + step);

  if (nextTotal >= MINIGAME_100_GOALS_TARGET) {
    const { legacyState, newlyUnlockedIds } = unlockAchievementsInStorage({
      achievementIds: [MINIGAME_100_GOALS_ACHIEVEMENT_ID],
      clubName: params?.clubName?.trim() || '타이틀 미니 축구장',
      leagueName: '이스터에그',
      summaryNote: `타이틀 미니 축구장 누적 ${nextTotal}골`,
    });
    return {
      totalGoals: nextTotal,
      newlyUnlockedIds,
      legacyState,
    };
  }

  return {
    totalGoals: nextTotal,
    newlyUnlockedIds: [],
    legacyState: null,
  };
}
