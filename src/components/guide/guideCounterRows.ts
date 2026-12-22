import {
  estimateCounterSwitchChance,
  evaluateAiPreMatchCounter,
  evaluateTacticalExposure,
} from '../../engine/tacticalAdaptationEngine';

/** Opposing managers the guide shows, from a weak reader to a full one. */
export const GUIDE_COUNTER_MANAGER_OVRS = [75, 80, 85, 90] as const;
/** Straight matches with one formation and tactic: when the warning settles in, and when the read is complete. */
export const GUIDE_COUNTER_STREAKS = [6, 8] as const;

function exposureAfter(streak: number) {
  return evaluateTacticalExposure({
    history: Array.from({ length: streak }, (_, i) => ({
      formation: '4-3-3' as const,
      tactic: 'possession' as const,
      round: i + 1,
      competition: 'league' as const,
    })),
    formation: '4-3-3',
    tactic: 'possession',
  });
}

export const GUIDE_COUNTER_EXPOSURES = GUIDE_COUNTER_STREAKS.map((n) => exposureAfter(n).exposureScore);

/** What each manager does to a repeated plan, read from the match engine's own curves. */
export function buildGuideCounterRows() {
  return GUIDE_COUNTER_MANAGER_OVRS.map((ovr) => {
    const chances = GUIDE_COUNTER_STREAKS.map((n) => {
      const exposure = exposureAfter(n);
      return Math.round(
        estimateCounterSwitchChance({
          exposureScore: exposure.exposureScore,
          aiManagerOvr: ovr,
          consecutiveExactStreak: exposure.consecutiveExactStreak,
        }) * 100,
      );
    });
    const worst = evaluateAiPreMatchCounter({
      exposure: exposureAfter(GUIDE_COUNTER_STREAKS[1]),
      userTactic: 'possession',
      aiDefaultTactic: 'balanced',
      aiManager: { ovr, traitId: 'tiki_taka', preferredTactics: ['balanced'] },
      rng: () => 1,
    });
    return {
      ovr,
      chances,
      att: worst.userAttPenalty,
      mid: worst.userMidPenalty,
      def: worst.userDefPenalty,
    };
  });
}
