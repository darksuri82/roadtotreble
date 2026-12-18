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
    .map((s) => ({ minute: s.minute, kind: 'sub' as const, label: `${josa(s.inPlayerName, '이/가')} 투입` }));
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
}

function tally(events: readonly MatchEvent[], myTeamId: string, from: number, to: number): WindowTally {
  const t: WindowTally = { chancesFor: 0, chancesAgainst: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const e of events) {
    if (e.minute < from || e.minute >= to) continue;
    if (e.type === 'goal') {
      // an own goal is still the other side's goal on the board
      if (e.teamId === myTeamId) {
        t.goalsFor += 1;
        t.chancesFor += 1;
      } else {
        t.goalsAgainst += 1;
        t.chancesAgainst += 1;
      }
    } else if (e.type === 'chance') {
      if (e.teamId === myTeamId) t.chancesFor += 1;
      else t.chancesAgainst += 1;
    } else if (e.type === 'save') {
      // a save is the shooting side's chance (the record keeps the saving side)
      if (e.teamId === myTeamId) t.chancesAgainst += 1;
      else t.chancesFor += 1;
    }
  }
  return t;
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
  const byMinute = new Map<number, { kinds: LiveInterventionKind[]; labels: string[] }>();
  for (const it of params.interventions) {
    const g = byMinute.get(it.minute) ?? { kinds: [], labels: [] };
    if (!g.labels.includes(it.label)) {
      g.kinds.push(it.kind);
      g.labels.push(it.label);
    }
    byMinute.set(it.minute, g);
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
