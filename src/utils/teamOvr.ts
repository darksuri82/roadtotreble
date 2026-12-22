import type { Player } from '../types/player';

function toOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * v12.91.0 '선발 OVR' on every screen: the plain average of the starters on the pitch, one decimal.
 * Chemistry, the manager and morale are not in it (that number is called '실효 OVR').
 */
export function starterAverageOvr(players: readonly (Player | null | undefined)[]): number {
  const filled = players.filter((p): p is Player => !!p);
  if (filled.length === 0) return 0;
  return toOneDecimal(filled.reduce((sum, p) => sum + p.ovr, 0) / filled.length);
}

/** '실효 OVR': the mean of the attack / midfield / defence values after every bonus, one decimal. */
export function effectiveTeamOvr(ratings: {
  effectiveAtt: number;
  effectiveMid: number;
  effectiveDef: number;
}): number {
  return toOneDecimal((ratings.effectiveAtt + ratings.effectiveMid + ratings.effectiveDef) / 3);
}
