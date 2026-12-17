import type { LiveTieOverlay } from '../components/ucl/UclBracketTree';

/** v12.61: true when two overlay maps would render the same bracket (lets setState bail out). */
export function areLiveTieOverlaysEqual(
  a: Record<string, LiveTieOverlay> | null | undefined,
  b: Record<string, LiveTieOverlay> | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  for (const key of aKeys) {
    const x = a[key];
    const y = b[key];
    if (!y) return false;
    if (
      x.liveGoalsA !== y.liveGoalsA ||
      x.liveGoalsB !== y.liveGoalsB ||
      x.clockLabel !== y.clockLabel ||
      x.isLive !== y.isLive ||
      Boolean(x.isH2H) !== Boolean(y.isH2H) ||
      x.penaltyScoreA !== y.penaltyScoreA ||
      x.penaltyScoreB !== y.penaltyScoreB
    ) {
      return false;
    }
  }
  return true;
}
