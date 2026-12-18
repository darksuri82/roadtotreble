import type { MatchEvent } from '../types/league';
import type { PitchSimTeamInput } from './pitchSimTypes';

/**
 * v12.62 what a side's 2D input actually is, as one string. The broadcast rebuilds its props on every
 * render; the pitch resyncs (doctrine, profiles, scheduled events) only when this changes, so a parent
 * re-render no longer re-plans the half mid-move.
 */
export function pitchTeamInputSignature(team: PitchSimTeamInput): string {
  return JSON.stringify([
    team.formation,
    team.tactic,
    team.starters.map((p) => (p ? `${p.id}:${p.ovr}` : '')),
    team.chemistry ?? null,
    team.managerTraitId,
    team.managerOvr,
    team.staffCoachId ?? null,
    team.enteredAtMinute ?? null,
    Boolean(team.halftimeAdjusted),
    team.tacticalCounterSeverity ?? 0,
    team.touchlineDirectives ?? null,
    team.playerTactics ?? null,
    team.preMatchGambit ?? null,
    team.teamStyle ?? null,
  ]);
}

export function pitchSyncSignature(
  home: PitchSimTeamInput,
  away: PitchSimTeamInput,
  events: readonly { key: string; event: MatchEvent }[],
): string {
  return `${pitchTeamInputSignature(home)}#${pitchTeamInputSignature(away)}#${events.map((e) => e.key).join(',')}`;
}
