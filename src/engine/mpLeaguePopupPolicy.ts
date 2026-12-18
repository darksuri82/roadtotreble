import type { InjuryAlertItem } from '../types/condition';
import type { MpLeagueFlow, MpLeagueHuman, MpLiteMatch, MpUclLive } from '../types/mpLeague';
import type { UclKnockoutStage } from '../types/ucl';

/**
 * v12.77 which multi-league moments still stop the screen with a popup. Auto-progress used to open a
 * tactics prompt for almost every fixture; now only the moments that change a match do, and the rest
 * wait as small chips the manager can open any time.
 */

/** An injury that needs the manager now: a starter out for two matches or more. */
export function isMpInjuryAlertBlocking(alerts: readonly InjuryAlertItem[] | null | undefined): boolean {
  return (alerts ?? []).some((a) => a.isStarter && (a.injury?.matchesRemaining ?? 0) >= 2);
}

/**
 * How the UCL knockout tactics prep is shown to this manager:
 * - `blocking`: the preview room opens by itself (1st leg against a club the host runs, and the final)
 * - `auto_leg2`: a 2nd leg; a chip readies him after a short countdown unless he opens the room
 * - `friend_tie`: his tie is against a friend; the friend-match room is the prep, so he is ready now
 * - `spectate`: he is out (or the whole room is out); a banner only, the room on demand
 * - null: not a UCL knockout prep step
 */
export type MpUclKoPrepMode = 'blocking' | 'auto_leg2' | 'friend_tie' | 'spectate';

const KO_STAGES: readonly UclKnockoutStage[] = ['playoff', 'r16', 'qf', 'sf', 'final'];

export function resolveMpUclKoPrepMode(params: {
  flow: MpLeagueFlow;
  ucl: MpUclLive | null | undefined;
  humans: readonly MpLeagueHuman[];
  myClubId: string | null;
}): MpUclKoPrepMode | null {
  const { flow, ucl, humans, myClubId } = params;
  if (flow.kind !== 'consent' || !ucl) return null;
  const stage = ucl.stage as UclKnockoutStage;
  if (!KO_STAGES.includes(stage)) return null;
  if (flow.allEliminated) return 'spectate';
  const required =
    flow.requiredClubIds && flow.requiredClubIds.length > 0
      ? flow.requiredClubIds
      : humans.map((h) => h.clubId);
  if (!myClubId || !required.includes(myClubId)) return 'spectate';
  const myTie = (ucl.ties[stage] ?? []).find(
    (t) => t.winnerId === null && (t.teamAId === myClubId || t.teamBId === myClubId),
  );
  if (myTie) {
    const oppId = myTie.teamAId === myClubId ? myTie.teamBId : myTie.teamAId;
    if (humans.some((h) => h.clubId === oppId)) return 'friend_tie';
  }
  if (stage !== 'final' && flow.key.endsWith('-leg2')) return 'auto_leg2';
  return 'blocking';
}

/** Seconds a 2nd-leg prep chip waits before it readies the manager by itself. */
export const MP_UCL_LEG2_AUTO_READY_SECONDS = 10;

/** True when this club lost its last `count` matches (newest last, ET/penalty winner counted). */
export function isMpLosingStreak(
  recent: readonly MpLiteMatch[] | null | undefined,
  clubId: string,
  count = 3,
): boolean {
  const list = recent ?? [];
  if (list.length < count) return false;
  return list.slice(-count).every((m) => {
    const mine = m.homeTeamId === clubId ? m.homeGoals : m.awayGoals;
    const theirs = m.homeTeamId === clubId ? m.awayGoals : m.homeGoals;
    if (mine !== theirs) return mine < theirs;
    return Boolean(m.etWinnerId && m.etWinnerId !== clubId);
  });
}

/**
 * True when the next fixture is a big match: a friend's club, or a club in the top four of the table
 * (this manager not being that club).
 */
export function isMpBigMatch(params: {
  nextOpponentId: string | null | undefined;
  humanClubIds: readonly string[];
  standingsTeamIds: readonly string[];
}): boolean {
  const opp = params.nextOpponentId;
  if (!opp) return false;
  if (params.humanClubIds.includes(opp)) return true;
  const idx = params.standingsTeamIds.indexOf(opp);
  return idx >= 0 && idx < 4;
}
