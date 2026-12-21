import type {
  LiveFocusId,
  LiveInterventionKind,
  LiveInterventionLogEntry,
  LiveSubRecord,
  LiveTouchlineDirectives,
  MatchEvent,
} from '../types/league';
import type { InterventionImpactItem } from '../types/tactics';
import { josa } from '../utils/josa';
import { ENCOURAGEMENT_ORDERS } from './liveMoraleEngine';

/**
 * v12.78 touchline intervention impact: what the play looked like in the 15 minutes either side of each
 * of my in-match decisions, read from the finished match's own record. Pure and deterministic.
 */

export const INTERVENTION_WINDOW_MIN = 15;
export const INTERVENTION_REPORT_MAX = 3;
/** a goal counts as this many key chances in the swing */
export const INTERVENTION_GOAL_WEIGHT = 2;
/** v12.88 interventions closer than this (minutes) are one touchline moment */
export const INTERVENTION_MERGE_MIN = 3;
/**
 * v12.79 a save the result engine recorded carries no xG of its own: it is counted at the middle of the
 * engine's open-play chance range (0.11 ~ 0.28), a penalty at the engine's penalty value. Live saves keep theirs.
 */
export const INTERVENTION_SAVE_XG_ESTIMATE = 0.195;
export const INTERVENTION_PENALTY_XG = 0.76;

const TEMPO_LABEL = { park: '잠그기', balanced: '균형 복귀', all_out: '총공세' } as const;
const FOCUS_LABEL: Readonly<Record<LiveFocusId, string>> = {
  hold: '점유',
  flank_top: '측면',
  flank_bottom: '측면',
  behind: '뒷공간',
  press: '전방 압박',
};

/**
 * The interventions a directive change makes (tempo · ace mark · focus · new encouragements).
 * `nameOf` turns a player id into his name (the individual encouragement).
 */
export function diffTouchlineInterventions(params: {
  prev: LiveTouchlineDirectives | null | undefined;
  next: LiveTouchlineDirectives;
  minute: number;
  nameOf?: (playerId: string) => string | null;
}): LiveInterventionLogEntry[] {
  const { prev, next, minute } = params;
  const out: LiveInterventionLogEntry[] = [];
  const prevTempo = prev?.tempo ?? 'balanced';
  if (next.tempo !== prevTempo) out.push({ minute, kind: 'tempo', label: TEMPO_LABEL[next.tempo] });
  const prevMark = prev?.manMark ?? null;
  const nextMark = next.manMark ?? null;
  if (
    (prevMark?.targetPlayerId ?? null) !== (nextMark?.targetPlayerId ?? null) ||
    (prevMark?.markerPlayerId ?? null) !== (nextMark?.markerPlayerId ?? null)
  ) {
    out.push({
      minute,
      kind: 'mark',
      label: nextMark ? `${nextMark.targetPlayerName || '에이스'} 마크` : '마크 해제',
      // v12.83 the marked player, so the report can tell what he did afterwards
      ...(nextMark?.targetPlayerId
        ? { playerId: nextMark.targetPlayerId, playerName: nextMark.targetPlayerName || undefined }
        : {}),
    });
  }
  const prevFocus = prev?.focus ?? null;
  const nextFocus = next.focus ?? null;
  if (prevFocus !== nextFocus) {
    out.push({ minute, kind: 'focus', label: nextFocus ? `${FOCUS_LABEL[nextFocus]} 지시` : '지시 해제' });
  }
  const prevCount = prev?.encouragements?.length ?? 0;
  for (const r of (next.encouragements ?? []).slice(prevCount)) {
    const who = r.kind === 'player' && r.playerId ? (params.nameOf?.(r.playerId) ?? null) : null;
    out.push({
      minute: r.minute,
      kind: 'encourage',
      label: who ? `${who} 격려` : ENCOURAGEMENT_ORDERS[r.kind].label,
    });
  }
  return out;
}

/** Every intervention of the match: the touchline log plus the live substitutions. */
export function collectMatchInterventions(params: {
  log: readonly LiveInterventionLogEntry[] | null | undefined;
  liveSubs: readonly LiveSubRecord[] | null | undefined;
}): LiveInterventionLogEntry[] {
  const subs: LiveInterventionLogEntry[] = (params.liveSubs ?? [])
    // a half-time change is the locker room, not the touchline
    .filter((s) => s.minute !== 45 && s.minute !== 90)
    .map((s) => ({
      minute: s.minute,
      kind: 'sub' as const,
      label: `${josa(s.inPlayerName, '이/가')} 투입`,
      playerId: s.inPlayerId,
      playerName: s.inPlayerName,
    }));
  return [...(params.log ?? []), ...subs]
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.minute - b.e.minute || a.i - b.i)
    .map(({ e }) => e);
}

interface WindowTally {
  chancesFor: number;
  chancesAgainst: number;
  goalsFor: number;
  goalsAgainst: number;
  xgFor: number;
  xgAgainst: number;
}

/** the xG a recorded shot stands for (an own goal is no shot of theirs) */
function eventXg(e: MatchEvent): number {
  if (e.isOwnGoal) return 0;
  if (typeof e.xgDelta === 'number' && e.xgDelta > 0) return e.xgDelta;
  if (e.type === 'save') return e.isPenalty ? INTERVENTION_PENALTY_XG : INTERVENTION_SAVE_XG_ESTIMATE;
  return 0;
}

function tally(events: readonly MatchEvent[], myTeamId: string, from: number, to: number): WindowTally {
  const t: WindowTally = { chancesFor: 0, chancesAgainst: 0, goalsFor: 0, goalsAgainst: 0, xgFor: 0, xgAgainst: 0 };
  for (const e of events) {
    if (e.minute < from || e.minute >= to) continue;
    if (e.type === 'goal') {
      // an own goal is still the other side's goal on the board
      if (e.teamId === myTeamId) {
        t.goalsFor += 1;
        t.chancesFor += 1;
        t.xgFor += eventXg(e);
      } else {
        t.goalsAgainst += 1;
        t.chancesAgainst += 1;
        t.xgAgainst += eventXg(e);
      }
    } else if (e.type === 'chance') {
      if (e.teamId === myTeamId) {
        t.chancesFor += 1;
        t.xgFor += eventXg(e);
      } else {
        t.chancesAgainst += 1;
        t.xgAgainst += eventXg(e);
      }
    } else if (e.type === 'save') {
      // a save is the shooting side's chance (the record keeps the saving side)
      if (e.teamId === myTeamId) {
        t.chancesAgainst += 1;
        t.xgAgainst += eventXg(e);
      } else {
        t.chancesFor += 1;
        t.xgFor += eventXg(e);
      }
    }
  }
  return t;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** what a player who came on did from his minute to the end (goals for my side only) */
function jokerLine(
  events: readonly MatchEvent[],
  myTeamId: string,
  playerId: string,
  playerName: string,
  fromMinute: number,
): { playerName: string; goals: number; assists: number } {
  let goals = 0;
  let assists = 0;
  for (const e of events) {
    if (e.type !== 'goal' || e.teamId !== myTeamId || e.isOwnGoal || e.minute < fromMinute) continue;
    if (e.scorerId === playerId) goals += 1;
    if (e.assistId === playerId) assists += 1;
  }
  return { playerName, goals, assists };
}

/** v12.83 the score on the board just before a minute (an own goal counts for the side it was scored for) */
function scoreAt(
  events: readonly MatchEvent[],
  myTeamId: string,
  minute: number,
): { scoreForAt: number; scoreAgainstAt: number } {
  let scoreForAt = 0;
  let scoreAgainstAt = 0;
  for (const e of events) {
    if (e.type !== 'goal' || e.minute >= minute) continue;
    if (e.teamId === myTeamId) scoreForAt += 1;
    else scoreAgainstAt += 1;
  }
  return { scoreForAt, scoreAgainstAt };
}

/** v12.83 what the marked player did from the mark to the end (his goals, and the chances he had) */
function markLine(
  events: readonly MatchEvent[],
  myTeamId: string,
  playerId: string,
  playerName: string,
  fromMinute: number,
): { targetName: string; targetGoalsAfter: number; targetChancesAfter: number } {
  let targetGoalsAfter = 0;
  let targetChancesAfter = 0;
  for (const e of events) {
    if (e.minute < fromMinute || e.teamId === myTeamId || e.scorerId !== playerId) continue;
    if (e.type === 'goal' && !e.isOwnGoal) {
      targetGoalsAfter += 1;
      targetChancesAfter += 1;
    } else if (e.type === 'chance') {
      targetChancesAfter += 1;
    }
  }
  return { targetName: playerName, targetGoalsAfter, targetChancesAfter };
}

function net(t: WindowTally): number {
  return t.chancesFor - t.chancesAgainst + (INTERVENTION_GOAL_WEIGHT - 1) * (t.goalsFor - t.goalsAgainst);
}

/**
 * The touchline moments with the biggest swing (interventions in the same minute go together), up to
 * three, in match order. An intervention with no time left to show anything (under 3 minutes after) is
 * left out.
 */
export function computeInterventionImpacts(params: {
  interventions: readonly LiveInterventionLogEntry[];
  events: readonly MatchEvent[];
  myTeamId: string;
  endMinute: number;
}): InterventionImpactItem[] {
  const { events, myTeamId, endMinute } = params;
  const byMinute = new Map<
    number,
    {
      kinds: LiveInterventionKind[];
      labels: string[];
      sub: { id: string; name: string } | null;
      mark: { id: string; name: string } | null;
    }
  >();
  // v12.88 a call made before the clock ticks reads 1' (as the live log shows it), and calls under
  // three minutes apart are one moment, keyed by the first of them
  let clusterMinute: number | null = null;
  for (const it of [...params.interventions].sort((a, b) => a.minute - b.minute)) {
    const m = Math.max(1, it.minute);
    if (clusterMinute === null || m - clusterMinute >= INTERVENTION_MERGE_MIN) clusterMinute = m;
    const key = clusterMinute;
    const g = byMinute.get(key) ?? { kinds: [], labels: [], sub: null, mark: null };
    if (!g.labels.includes(it.label)) {
      g.kinds.push(it.kind);
      g.labels.push(it.label);
    }
    if (it.kind === 'sub' && it.playerId && !g.sub) g.sub = { id: it.playerId, name: it.playerName ?? '' };
    if (it.kind === 'mark' && it.playerId && !g.mark) {
      g.mark = { id: it.playerId, name: it.playerName ?? it.label.replace(/\s*마크$/, '') };
    }
    byMinute.set(key, g);
  }
  const items: InterventionImpactItem[] = [];
  for (const [minute, g] of [...byMinute.entries()].sort((a, b) => a[0] - b[0])) {
    const from = Math.max(0, minute - INTERVENTION_WINDOW_MIN);
    const to = Math.min(endMinute + 1, minute + INTERVENTION_WINDOW_MIN);
    const windowBefore = minute - from;
    const windowAfter = Math.min(endMinute, to) - minute;
    if (windowAfter < 3) continue;
    const before = tally(events, myTeamId, from, minute);
    const after = tally(events, myTeamId, minute, to);
    const per15 = (v: number, w: number) => (w > 0 ? (v * INTERVENTION_WINDOW_MIN) / w : 0);
    const swing = Math.round((per15(net(after), windowAfter) - per15(net(before), windowBefore)) * 100) / 100;
    items.push({
      minute,
      kinds: g.kinds,
      labels: g.labels,
      windowBefore,
      windowAfter,
      chancesForBefore: before.chancesFor,
      chancesAgainstBefore: before.chancesAgainst,
      chancesForAfter: after.chancesFor,
      chancesAgainstAfter: after.chancesAgainst,
      goalsForBefore: before.goalsFor,
      goalsAgainstBefore: before.goalsAgainst,
      goalsForAfter: after.goalsFor,
      goalsAgainstAfter: after.goalsAgainst,
      swing,
      xgForBefore: round2(before.xgFor),
      xgAgainstBefore: round2(before.xgAgainst),
      xgForAfter: round2(after.xgFor),
      xgAgainstAfter: round2(after.xgAgainst),
      ...(g.sub ? { joker: jokerLine(events, myTeamId, g.sub.id, g.sub.name, minute) } : {}),
      ...scoreAt(events, myTeamId, minute),
      ...(g.mark ? { mark: markLine(events, myTeamId, g.mark.id, g.mark.name, minute) } : {}),
    });
  }
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => Math.abs(b.it.swing) - Math.abs(a.it.swing) || a.i - b.i)
    .slice(0, INTERVENTION_REPORT_MAX)
    .sort((a, b) => a.it.minute - b.it.minute)
    .map(({ it }) => it);
}

/** All of a finished match's events, extra time included once. */
export function allMatchEvents(result: { events: readonly MatchEvent[]; extraTime?: { etEvents: readonly MatchEvent[] } }): MatchEvent[] {
  const base = [...result.events];
  const hasEt = base.some((e) => e.minute > 90);
  return hasEt || !result.extraTime ? base : [...base, ...result.extraTime.etEvents];
}
