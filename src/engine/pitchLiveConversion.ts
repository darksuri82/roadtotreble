/**
 * v12.79 the finishing / keeper match-up in a live half's chance volume.
 *
 * A live half plays for the record's chance volume (its xG), and the record's xG already holds who
 * shoots and who keeps goal (the side's attack against the other's defence). The pitch then plays each
 * shot for real - the striker's finishing against the keeper's reflexes, diving, handling and
 * positioning - so counting the record's xG in plain location xG gave the match-up twice: the better
 * side made more chances AND finished them better, the weaker side made fewer AND was denied more.
 *
 * The side's live chance volume (location xG) is the record's volume over how this match-up converts
 * on the pitch (measured over 1,200 live halves across the five leagues: goals per location xG rise
 * ~1.5% a point of the side's finishing and fall ~5% a point of the keeper it faces). A great keeper
 * still makes his saves on the pitch; the side in front of him just keeps making chances, as the
 * record says it does. Chance volume only - no shot, save or goal is decided here.
 */
import type { PlayerAgentState } from './pitchSimTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Goals per location xG, per point of the side's weighted finishing (log scale). */
export const LIVE_CONVERSION_SHO_PER_POINT = 0.015;
/** ... per point of the keeper it faces (reflexes, diving, handling, positioning). */
export const LIVE_CONVERSION_KEEPER_PER_POINT = 0.05;
/** The five leagues' average match-up (the outlook is 1 here). */
export const LIVE_CONVERSION_SHO_REF = 72.5;
export const LIVE_CONVERSION_KEEPER_REF = 78.5;
export const LIVE_CONVERSION_MIN = 0.7;
export const LIVE_CONVERSION_MAX = 1.45;

/** The side's finishing: forwards count most, midfielders half as much, defenders a little. */
export function resolveSideFinishing(agents: readonly PlayerAgentState[]): number {
  let sum = 0;
  let w = 0;
  for (let i = 1; i < agents.length; i += 1) {
    const a = agents[i];
    if (a.sentOff) continue;
    const wt = a.profile.position === 'FW' ? 3 : a.profile.position === 'MF' ? 1.5 : 0.4;
    sum += a.profile.attrs.sho * wt;
    w += wt;
  }
  return w > 0 ? sum / w : LIVE_CONVERSION_SHO_REF;
}

/** The keeper's shot-stopping (reflexes, diving, handling, positioning). */
export function resolveKeeperShotStopping(keeper: PlayerAgentState | undefined): number {
  const gk = keeper?.profile.attrs.gk;
  if (!gk) return LIVE_CONVERSION_KEEPER_REF - 8;
  return (gk.ref + gk.div + gk.han + gk.pos) / 4;
}

/** How this side's chances convert against this keeper, relative to the leagues' average match-up. */
export function resolveLiveConversionOutlook(finishing: number, keeperStopping: number): number {
  const v = Math.exp(
    LIVE_CONVERSION_SHO_PER_POINT * (finishing - LIVE_CONVERSION_SHO_REF) -
      LIVE_CONVERSION_KEEPER_PER_POINT * (keeperStopping - LIVE_CONVERSION_KEEPER_REF),
  );
  return Math.round(clamp(v, LIVE_CONVERSION_MIN, LIVE_CONVERSION_MAX) * 1000) / 1000;
}

/** Both sides' outlooks from the players on the pitch now. */
export function resolveLiveConversionPair(
  homeAgents: readonly PlayerAgentState[],
  awayAgents: readonly PlayerAgentState[],
): { home: number; away: number } {
  return {
    home: resolveLiveConversionOutlook(resolveSideFinishing(homeAgents), resolveKeeperShotStopping(awayAgents[0])),
    away: resolveLiveConversionOutlook(resolveSideFinishing(awayAgents), resolveKeeperShotStopping(homeAgents[0])),
  };
}
