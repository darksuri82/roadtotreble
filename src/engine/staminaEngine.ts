import { FORMATIONS } from '../data/formations';
import type { FormationId, ManagerTraitId, StaffCoachId } from '../types/game';
import type {
  LiveFocusId,
  LiveSubRecord,
  LiveTempoMode,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  TacticId,
} from '../types/league';
import { LIVE_FOCUS_IDS } from '../types/league';
import type { Player, SubPosition } from '../types/player';
import {
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
  type SubstitutionPolicy,
} from '../types/tactics';
import { evaluatePositionFit, getPrimaryPosition } from './positionEngine';
import { resolveLiveFocusStaminaMult } from './teamStyleEngine';
import {
  STAFF_COACH_LATE_STAMINA_REDUCTION,
  STAFF_COACH_SUB_COMBINED_CAP,
  STAFF_COACH_SUB_OVR_LIFT,
} from './staffCoachEngine';

export const MAX_MATCH_SUBS = 5;
export const TEMPO_ALL_OUT_STAMINA_MULT = 1.38;
export const TEMPO_PARK_STAMINA_MULT = 0.78;
export const MAN_MARK_STAMINA_MULT = 1.32;

/**
 * Defensively validates touchline directives against active on-pitch starters.
 * Auto-clears `manMark` if either marker or target was substituted off (or is GK).
 */
export function sanitizeTouchlineDirectives(
  directives: LiveTouchlineDirectives | null | undefined,
  myStarters: (Player | null)[],
  oppStarters: (Player | null)[],
): LiveTouchlineDirectives {
  const tempo: LiveTempoMode =
    directives?.tempo === 'park' ||
    directives?.tempo === 'balanced' ||
    directives?.tempo === 'all_out'
      ? directives.tempo
      : 'balanced';
  // v12.60.0 live focus (one at a time); an old save or an unknown id reads as none
  const focus = sanitizeLiveFocus(directives?.focus);
  const withFocus = focus ? { focus } : {};
  const mark = directives?.manMark ?? null;
  if (!mark) {
    return { tempo, manMark: null, ...withFocus };
  }
  const marker = myStarters.find(
    (p): p is Player => Boolean(p && p.id === mark.markerPlayerId && p.position !== 'GK'),
  );
  const target = oppStarters.find(
    (p): p is Player => Boolean(p && p.id === mark.targetPlayerId && p.position !== 'GK'),
  );
  if (!marker || !target) {
    return { tempo, manMark: null, ...withFocus };
  }
  return {
    tempo,
    manMark: {
      markerPlayerId: marker.id,
      markerPlayerName: marker.name,
      targetPlayerId: target.id,
      targetPlayerName: target.name,
    },
    ...withFocus,
  };
}

/** v12.60.0 a stored live focus id, or null for none / an unknown value. */
export function sanitizeLiveFocus(raw: unknown): LiveFocusId | null {
  return typeof raw === 'string' && (LIVE_FOCUS_IDS as readonly string[]).includes(raw)
    ? (raw as LiveFocusId)
    : null;
}

/**
 * Appends a touchline directive change at `atMinute` to a monotonic segment timeline.
 * Past segments before `atMinute` are strictly preserved (including their tactic) so stamina never retroactively jumps.
 */
export function appendTouchlineSegment(
  prevTimeline: LiveTouchlineSegment[] | undefined,
  atMinute: number,
  directives: LiveTouchlineDirectives,
  tactic?: TacticId,
  initialTactic?: TacticId,
): LiveTouchlineSegment[] {
  const clampedMin = Math.max(0, Math.min(120, Math.round(atMinute)));
  const seedTactic = initialTactic ?? tactic;
  const base: LiveTouchlineSegment[] =
    prevTimeline && prevTimeline.length > 0
      ? prevTimeline.map((s) => ({ ...s }))
      : [
          {
            fromMinute: 0,
            tempo: 'balanced',
            markerPlayerId: null,
            ...(seedTactic ? { tactic: seedTactic } : {}),
          },
        ];

  // Keep only segments strictly before clampedMin; replace any segment starting at/after clampedMin
  const kept = base.filter((s) => s.fromMinute < clampedMin);
  if (kept.length === 0 && clampedMin > 0) {
    kept.push({
      fromMinute: 0,
      tempo: 'balanced',
      markerPlayerId: null,
      ...(seedTactic ? { tactic: seedTactic } : {}),
    });
  }
  const lastKept = kept[kept.length - 1];
  const resolvedTactic = tactic ?? lastKept?.tactic ?? seedTactic;

  const nextFocus = sanitizeLiveFocus(directives.focus);
  const nextSeg: LiveTouchlineSegment = {
    fromMinute: clampedMin,
    tempo: directives.tempo,
    markerPlayerId: directives.manMark?.markerPlayerId ?? null,
    ...(resolvedTactic ? { tactic: resolvedTactic } : {}),
    ...(nextFocus ? { focus: nextFocus } : {}),
  };

  if (
    lastKept &&
    lastKept.tempo === nextSeg.tempo &&
    lastKept.markerPlayerId === nextSeg.markerPlayerId &&
    lastKept.tactic === nextSeg.tactic &&
    sanitizeLiveFocus(lastKept.focus) === nextFocus
  ) {
    return kept;
  }
  return [...kept, nextSeg];
}

/**
 * Appends a team tactic change at a checkpoint (`45`, `90`, `105`) while preserving
 * all earlier segments and current tempo/man-mark directives.
 */
export function appendTacticSegment(
  prevTimeline: LiveTouchlineSegment[] | undefined,
  atMinute: number,
  nextTactic: TacticId,
  initialTactic: TacticId,
  currentDirectives?: LiveTouchlineDirectives | null,
): LiveTouchlineSegment[] {
  const clampedMin = Math.max(0, Math.min(120, Math.round(atMinute)));
  const sortedPrev =
    prevTimeline && prevTimeline.length > 0
      ? [...prevTimeline].sort((a, b) => a.fromMinute - b.fromMinute)
      : [];
  const lastPrev = sortedPrev[sortedPrev.length - 1];
  const lastFocus = sanitizeLiveFocus(lastPrev?.focus);
  const directives: LiveTouchlineDirectives = currentDirectives ?? {
    tempo: lastPrev?.tempo ?? 'balanced',
    manMark: lastPrev?.markerPlayerId
      ? {
          markerPlayerId: lastPrev.markerPlayerId,
          markerPlayerName: '',
          targetPlayerId: '',
          targetPlayerName: '',
        }
      : null,
    ...(lastFocus ? { focus: lastFocus } : {}),
  };
  return appendTouchlineSegment(
    prevTimeline,
    clampedMin,
    directives,
    nextTactic,
    initialTactic,
  );
}

export const TACTIC_STAMINA_MULT: Record<TacticId, number> = {
  gegenpressing: 1.35,
  wingplay: 1.15,
  possession: 1.0,
  balanced: 1.0,
  counter: 0.9,
};

export const POSITION_STAMINA_MULT: Record<SubPosition, number> = {
  GK: 0.22,
  CB: 0.78,
  LB: 1.16,
  RB: 1.16,
  LWB: 1.24,
  RWB: 1.24,
  CDM: 1.18,
  CM: 1.22,
  CAM: 1.1,
  LM: 1.16,
  RM: 1.16,
  LW: 1.14,
  RW: 1.14,
  ST: 0.95,
};

export type StaminaTier = 'fresh' | 'tired' | 'fatigued' | 'exhausted';

export interface StaminaPenaltyResult {
  ovrPenalty: number; // 0, -1.5, -3.5, or -6.0
  tier: StaminaTier;
  label: string;
}

export function getPlayerStaminaStat(player: Pick<Player, 'stamina'> | null | undefined): number {
  if (!player || typeof player.stamina !== 'number' || Number.isNaN(player.stamina)) {
    return 82;
  }
  return Math.max(60, Math.min(99, Math.round(player.stamina)));
}

function getTempoStaminaMult(tempo: LiveTempoMode): number {
  if (tempo === 'all_out') return TEMPO_ALL_OUT_STAMINA_MULT;
  if (tempo === 'park') return TEMPO_PARK_STAMINA_MULT;
  return 1.0;
}

function getTacticStaminaMult(
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null,
): number {
  let tacticMult = TACTIC_STAMINA_MULT[tactic] ?? 1.0;
  // Gegenpress Guru signature: mitigates gegenpressing drain (1.35 -> 1.15)
  if (managerTraitId === 'gegenpress_guru' && tactic === 'gegenpressing') {
    tacticMult = 1.15;
  }
  return tacticMult;
}

function computeSegmentEffectiveMinutes(
  segStart: number,
  segEnd: number,
  hasLateMitigation: boolean,
): number {
  let effDur = segEnd - segStart;
  if (hasLateMitigation && segEnd > 65) {
    const lateDur = segEnd - Math.max(segStart, 65);
    effDur -= lateDur * STAFF_COACH_LATE_STAMINA_REDUCTION;
  }
  return effDur;
}

/**
 * Computes a player's remaining in-match stamina percentage (15..100)
 * given their STA attribute, deployed subPosition, team tactic, touchline tempo/man-marking,
 * and minutes played on the pitch.
 * - When `frozenStaminaPct` & `frozenAtMinute` are provided (e.g. halftime 45', 90', 105' checkpoint),
 *   stamina at `<= frozenAtMinute` is strictly immutable and future drain integrates ONLY forward from `frozenAtMinute`.
 * - When `touchlineTimeline` is provided, integrates fatigue piecewise across segments (including per-segment `tactic`)
 *   so toggling tactic/tempo/man-marking NEVER retroactively heals or spikes past stamina.
 */
export function computePlayerStaminaPct(params: {
  staminaStat: number;
  subPosition: SubPosition;
  tactic: TacticId;
  minutesPlayed: number;
  initialStaminaCap?: number;
  managerTraitId?: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  currentMinute?: number;
  entryMinute?: number;
  tempoMode?: LiveTempoMode;
  isManMarking?: boolean;
  playerId?: string;
  touchlineTimeline?: LiveTouchlineSegment[];
  /** Frozen remaining stamina % captured at `frozenAtMinute` (45 | 90 | 105) */
  frozenStaminaPct?: number;
  /** Match minute at which `frozenStaminaPct` was captured */
  frozenAtMinute?: number;
  /** v12.13.0: Optional individual role / focal-point stamina drain multiplier (default 1.0) */
  roleStaminaMult?: number;
  /**
   * v12.60.0: team style (세부 전술) drain multiplier for the whole side (default 1.0). A live focus
   * rides on the timeline segments instead.
   */
  teamStyleStaminaMult?: number;
}): number {
  const {
    staminaStat,
    subPosition,
    tactic,
    minutesPlayed,
    initialStaminaCap = 100,
    managerTraitId = null,
    staffCoachId = null,
    currentMinute,
    entryMinute,
    tempoMode = 'balanced',
    isManMarking = false,
    playerId,
    touchlineTimeline,
    frozenStaminaPct,
    frozenAtMinute,
    roleStaminaMult = 1.0,
    teamStyleStaminaMult = 1.0,
  } = params;
  const startCap = Math.max(50, Math.min(100, Math.round(initialStaminaCap)));
  const safeStyleMult =
    subPosition === 'GK'
      ? 1.0
      : Math.max(0.7, Math.min(1.4, Number.isFinite(teamStyleStaminaMult) ? teamStyleStaminaMult : 1.0));
  const safeRoleMult =
    (subPosition === 'GK'
      ? 1.0
      : Math.max(0.75, Math.min(1.45, Number.isFinite(roleStaminaMult) ? roleStaminaMult : 1.0))) *
    safeStyleMult;
  const endMin = currentMinute ?? (entryMinute ?? 0) + minutesPlayed;
  const rawEntryMin =
    entryMinute !== undefined
      ? Math.max(0, entryMinute)
      : Math.max(0, endMin - minutesPlayed);

  // Immutable checkpoint anchor: stamina already burned up to `frozenAtMinute` can NEVER recover
  const useFrozenAnchor =
    frozenStaminaPct !== undefined &&
    frozenAtMinute !== undefined &&
    rawEntryMin <= frozenAtMinute;

  if (useFrozenAnchor) {
    const anchoredStamina = Math.max(15, Math.min(startCap, Math.round(frozenStaminaPct)));
    if (endMin <= frozenAtMinute) {
      return anchoredStamina;
    }
    // Integrate ONLY the forward interval [frozenAtMinute, endMin] starting from `anchoredStamina`
    const clampedStat = Math.max(60, Math.min(99, staminaStat));
    const statFactor = 1.48 - ((clampedStat - 60) / 39) * 0.72;
    const posMult = POSITION_STAMINA_MULT[subPosition] ?? 1.0;
    const baseUnitDrain = 0.44 * statFactor * posMult * safeRoleMult;
    const hasLateMitigation = staffCoachId === 'sys_supersub_phys';
    const fwdStart = frozenAtMinute;

    if (touchlineTimeline && touchlineTimeline.length > 0) {
      const sorted = [...touchlineTimeline].sort((a, b) => a.fromMinute - b.fromMinute);
      let forwardDrain = 0;

      for (let i = 0; i < sorted.length; i += 1) {
        const seg = sorted[i];
        const nextStart = i + 1 < sorted.length ? sorted[i + 1].fromMinute : endMin;
        const segStart = Math.max(fwdStart, seg.fromMinute);
        const segEnd = Math.min(endMin, nextStart);
        if (segEnd <= segStart) continue;

        const effDur = computeSegmentEffectiveMinutes(segStart, segEnd, hasLateMitigation);
        const segTactic = seg.tactic ?? tactic;
        const segTacticMult = getTacticStaminaMult(segTactic, managerTraitId);
        const tempoMult = getTempoStaminaMult(seg.tempo);
        const segIsMarking =
          subPosition !== 'GK' &&
          Boolean(playerId && seg.markerPlayerId && seg.markerPlayerId === playerId);
        const markMult = segIsMarking ? MAN_MARK_STAMINA_MULT : 1.0;
        const focusMult = subPosition === 'GK' ? 1.0 : resolveLiveFocusStaminaMult(seg.focus ?? null);
        forwardDrain += baseUnitDrain * segTacticMult * tempoMult * markMult * focusMult * effDur;
      }

      if (sorted[0].fromMinute > fwdStart) {
        const gapEnd = Math.min(endMin, sorted[0].fromMinute);
        if (gapEnd > fwdStart) {
          const effDur = computeSegmentEffectiveMinutes(fwdStart, gapEnd, hasLateMitigation);
          const fallbackMult = getTacticStaminaMult(tactic, managerTraitId);
          forwardDrain += baseUnitDrain * fallbackMult * effDur;
        }
      }

      return Math.max(15, Math.min(anchoredStamina, Math.round(anchoredStamina - forwardDrain)));
    }

    const effDur = computeSegmentEffectiveMinutes(fwdStart, endMin, hasLateMitigation);
    const tacticMult = getTacticStaminaMult(tactic, managerTraitId);
    const tempoMult = getTempoStaminaMult(tempoMode);
    const markMult = isManMarking && subPosition !== 'GK' ? MAN_MARK_STAMINA_MULT : 1.0;
    const forwardDrain = baseUnitDrain * tacticMult * tempoMult * markMult * effDur;
    return Math.max(15, Math.min(anchoredStamina, Math.round(anchoredStamina - forwardDrain)));
  }

  if (minutesPlayed <= 0) return startCap;

  const clampedStat = Math.max(60, Math.min(99, staminaStat));
  // STA 60 -> 1.48x drain, STA 82 -> 1.07x drain, STA 99 -> 0.76x drain
  const statFactor = 1.48 - ((clampedStat - 60) / 39) * 0.72;
  const posMult = POSITION_STAMINA_MULT[subPosition] ?? 1.0;
  const baseUnitDrain = 0.44 * statFactor * posMult * safeRoleMult;
  const hasLateMitigation = staffCoachId === 'sys_supersub_phys';

  if (touchlineTimeline && touchlineTimeline.length > 0) {
    const startMin = rawEntryMin;
    if (endMin <= startMin) return startCap;

    const sorted = [...touchlineTimeline].sort(
      (a, b) => a.fromMinute - b.fromMinute,
    );
    let totalDrain = 0;

    for (let i = 0; i < sorted.length; i += 1) {
      const seg = sorted[i];
      const nextStart =
        i + 1 < sorted.length ? sorted[i + 1].fromMinute : endMin;
      const segStart = Math.max(startMin, seg.fromMinute);
      const segEnd = Math.min(endMin, nextStart);
      if (segEnd <= segStart) continue;

      const effDur = computeSegmentEffectiveMinutes(segStart, segEnd, hasLateMitigation);
      const segTactic = seg.tactic ?? tactic;
      const segTacticMult = getTacticStaminaMult(segTactic, managerTraitId);
      const tempoMult = getTempoStaminaMult(seg.tempo);
      const segIsMarking =
        subPosition !== 'GK' &&
        Boolean(playerId && seg.markerPlayerId && seg.markerPlayerId === playerId);
      const markMult = segIsMarking ? MAN_MARK_STAMINA_MULT : 1.0;
      const focusMult = subPosition === 'GK' ? 1.0 : resolveLiveFocusStaminaMult(seg.focus ?? null);
      totalDrain += baseUnitDrain * segTacticMult * tempoMult * markMult * focusMult * effDur;
    }

    // Cover any gap before the first timeline segment with balanced defaults
    if (sorted[0].fromMinute > startMin) {
      const gapEnd = Math.min(endMin, sorted[0].fromMinute);
      if (gapEnd > startMin) {
        const effDur = computeSegmentEffectiveMinutes(startMin, gapEnd, hasLateMitigation);
        const fallbackMult = getTacticStaminaMult(tactic, managerTraitId);
        totalDrain += baseUnitDrain * fallbackMult * effDur;
      }
    }

    const remaining = startCap - totalDrain;
    return Math.max(15, Math.min(startCap, Math.round(remaining)));
  }

  const tacticMult = getTacticStaminaMult(tactic, managerTraitId);
  const tempoMult = getTempoStaminaMult(tempoMode);
  const markMult = isManMarking && subPosition !== 'GK' ? MAN_MARK_STAMINA_MULT : 1.0;

  const drainPerMin = baseUnitDrain * tacticMult * tempoMult * markMult;
  let effectiveMinutes = minutesPlayed;
  // Physical/Super-Sub Assistant Coach mitigates stamina drain after minute 65 by 25%
  if (hasLateMitigation) {
    const matchMin = currentMinute ?? minutesPlayed;
    if (matchMin > 65) {
      const lateMins = Math.min(minutesPlayed, matchMin - 65);
      effectiveMinutes =
        minutesPlayed - lateMins * STAFF_COACH_LATE_STAMINA_REDUCTION;
    }
  }
  const remaining = startCap - drainPerMin * effectiveMinutes;
  return Math.max(15, Math.min(startCap, Math.round(remaining)));
}

/**
 * Captures an immutable remaining-stamina snapshot (%) for all active starters at a
 * completed match checkpoint (`45'`, `90'`, or `105'`), preserving any earlier frozen
 * entries for players who were previously substituted off.
 */
export function captureLineupStaminaSnapshot(params: {
  starters: (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  minute: number;
  enteredAtMinute?: Record<string, number>;
  prevSnapshot?: Record<string, number>;
  prevSnapshotMinute?: number;
  managerTraitId?: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  tempoMode?: LiveTempoMode;
  manMarkMarkerId?: string | null;
  touchlineTimeline?: LiveTouchlineSegment[];
  roleStaminaMultByPlayerId?: Record<string, number>;
  /** v12.60.0 team style drain multiplier (default 1.0) */
  teamStyleStaminaMult?: number;
}): Record<string, number> {
  const {
    starters,
    formation,
    tactic,
    minute,
    enteredAtMinute = {},
    prevSnapshot = {},
    prevSnapshotMinute,
    managerTraitId = null,
    staffCoachId = null,
    tempoMode = 'balanced',
    manMarkMarkerId = null,
    touchlineTimeline,
    roleStaminaMultByPlayerId,
    teamStyleStaminaMult,
  } = params;
  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
  const nextSnapshot: Record<string, number> = { ...prevSnapshot };

  starters.forEach((player, idx) => {
    if (!player) return;
    const subPos = slots[idx]?.subPosition ?? getPrimaryPosition(player);
    const entryMin = enteredAtMinute[player.id] ?? 0;
    const minsOnPitch = Math.max(0, minute - entryMin);
    nextSnapshot[player.id] = computePlayerStaminaPct({
      staminaStat: getPlayerStaminaStat(player),
      subPosition: subPos,
      tactic,
      minutesPlayed: minsOnPitch,
      entryMinute: entryMin,
      currentMinute: minute,
      managerTraitId,
      staffCoachId,
      tempoMode,
      isManMarking: Boolean(manMarkMarkerId && manMarkMarkerId === player.id),
      playerId: player.id,
      touchlineTimeline,
      frozenStaminaPct: prevSnapshot[player.id],
      frozenAtMinute: prevSnapshotMinute,
      roleStaminaMult: roleStaminaMultByPlayerId?.[player.id] ?? 1.0,
      teamStyleStaminaMult,
    });
  });

  return nextSnapshot;
}

/**
 * Evaluates in-game performance OVR penalty from current stamina percentage:
 * - >= 70%: 0
 * - 55..69%: -1.5 OVR
 * - 40..54%: -3.5 OVR
 * - < 40%: -6.0 OVR
 */
export function getStaminaPenalty(staminaPct: number): StaminaPenaltyResult {
  if (staminaPct >= 70) {
    return { ovrPenalty: 0, tier: 'fresh', label: '정상' };
  }
  if (staminaPct >= 55) {
    return { ovrPenalty: -1.5, tier: 'tired', label: '소폭 피로' };
  }
  if (staminaPct >= 40) {
    return { ovrPenalty: -3.5, tier: 'fatigued', label: '피로 누적' };
  }
  return { ovrPenalty: -6.0, tier: 'exhausted', label: '방전' };
}

/**
 * Computes per-line (ATT / MID / DEF) average stamina OVR delta for an 11-player lineup
 * at a given match minute, plus a fresh-sub energy bonus when fresh bench players
 * face fatigued opponents in the 2nd half.
 */
export function computeLineupStaminaImpact(params: {
  starters: Player[];
  formation: FormationId;
  tactic: TacticId;
  minute: number;
  enteredAtMinute?: Record<string, number>;
  managerTraitId?: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  tempoMode?: LiveTempoMode;
  manMarkMarkerId?: string | null;
  touchlineTimeline?: LiveTouchlineSegment[];
  staminaSnapshotByPlayerId?: Record<string, number>;
  staminaSnapshotMinute?: number;
  roleStaminaMultByPlayerId?: Record<string, number>;
  /** v12.15.0: Additional flat stamina drain % applied to 1st-half starters (e.g. +9% from high_press_h1 gambit) */
  extraStaminaDrainPct?: number;
  /** v12.60.0 team style drain multiplier (default 1.0) */
  teamStyleStaminaMult?: number;
}): {
  attDelta: number;
  midDelta: number;
  defDelta: number;
  freshSubXgBonus: number;
  avgStaminaPct: number;
} {
  const {
    starters,
    formation,
    tactic,
    minute,
    enteredAtMinute = {},
    managerTraitId = null,
    staffCoachId = null,
    tempoMode = 'balanced',
    manMarkMarkerId = null,
    touchlineTimeline,
    staminaSnapshotByPlayerId,
    staminaSnapshotMinute,
    roleStaminaMultByPlayerId,
    extraStaminaDrainPct = 0,
    teamStyleStaminaMult,
  } = params;
  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;

  let attSum = 0;
  let attCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;
  let totalPct = 0;
  let freshSubCount = 0;

  const isSuperSub = managerTraitId === 'super_sub';
  const hasSubPhysCoach = staffCoachId === 'sys_supersub_phys';

  starters.forEach((player, idx) => {
    const subPos = slots[idx]?.subPosition ?? getPrimaryPosition(player);
    const entryMin = enteredAtMinute[player.id] ?? 0;
    const minsOnPitch = Math.max(0, minute - entryMin);
    const basePct = computePlayerStaminaPct({
      staminaStat: getPlayerStaminaStat(player),
      subPosition: subPos,
      tactic,
      minutesPlayed: minsOnPitch,
      entryMinute: entryMin,
      managerTraitId,
      staffCoachId,
      currentMinute: minute,
      tempoMode,
      isManMarking: Boolean(manMarkMarkerId && manMarkMarkerId === player.id),
      playerId: player.id,
      touchlineTimeline,
      frozenStaminaPct: staminaSnapshotByPlayerId?.[player.id],
      frozenAtMinute: staminaSnapshotMinute,
      roleStaminaMult: roleStaminaMultByPlayerId?.[player.id] ?? 1.0,
      teamStyleStaminaMult,
    });
    const pct =
      extraStaminaDrainPct > 0 && entryMin === 0
        ? Math.max(25, Math.round(basePct - extraStaminaDrainPct))
        : basePct;
    const penalty = getStaminaPenalty(pct).ovrPenalty;
    totalPct += pct;

    // Fresh substitute in 2nd half provides an energetic boost against tired legs
    // Default +1.4 | super_sub manager +3.0 | sys_supersub_phys coach +3.0 (combined capped at +4.0)
    const isFreshSub = entryMin >= 45 && pct >= 80 && player.position !== 'GK';
    const baseJoker = isSuperSub ? 3.0 : 1.4;
    const coachJoker = hasSubPhysCoach
      ? isSuperSub
        ? STAFF_COACH_SUB_COMBINED_CAP
        : STAFF_COACH_SUB_OVR_LIFT
      : baseJoker;
    const jokerOvrLift = isFreshSub ? coachJoker : 0;
    if (isFreshSub) freshSubCount += 1;

    const netDelta = penalty + jokerOvrLift;
    if (player.position === 'FW') {
      attSum += netDelta;
      attCount += 1;
    } else if (player.position === 'MF') {
      midSum += netDelta;
      midCount += 1;
    } else {
      defSum += netDelta;
      defCount += 1;
    }
  });

  const avgStaminaPct =
    starters.length > 0 ? Math.round(totalPct / starters.length) : 100;

  const subXgPerPlayer = isSuperSub || hasSubPhysCoach ? 0.085 : 0.06;
  const subXgCap = isSuperSub || hasSubPhysCoach ? 0.34 : 0.24;

  return {
    attDelta: attCount > 0 ? Math.round((attSum / attCount) * 100) / 100 : 0,
    midDelta: midCount > 0 ? Math.round((midSum / midCount) * 100) / 100 : 0,
    defDelta: defCount > 0 ? Math.round((defSum / defCount) * 100) / 100 : 0,
    freshSubXgBonus: Math.min(subXgCap, freshSubCount * subXgPerPlayer),
    avgStaminaPct,
  };
}

/**
 * Plans realistic automatic substitutions for quick-skip / fast-sim / instant-finish matches,
 * respecting optional `substitutionPolicy` (`conservative` 70'~84' 2~3 subs / `balanced` 60'~82' 3~4 subs /
 * `aggressive` 52'~76' 4~5 subs), `priority` (`stamina` / `tactical` / `youth_dev`), and `protectedPlayerIds`
 * (protected from auto-subbing unless stamina drops below 42%).
 * v11.5: the `super_sub` manager always uses 4..5 subs and sends them on earlier (55'~77') under default/balanced policy.
 */
/** v11.5: super_sub manager auto-substitution plan for skip / auto-progress / fast-sim matches */
export const SUPER_SUB_AUTO_MIN_SUBS = 4;
export const SUPER_SUB_AUTO_SUB_WINDOWS: readonly number[] = [56, 60, 65, 70, 75];

const CONSERVATIVE_SUB_WINDOWS: readonly number[] = [71, 77, 83];
const BALANCED_POLICY_SUB_WINDOWS: readonly number[] = [61, 68, 75, 81];
const AGGRESSIVE_SUB_WINDOWS: readonly number[] = [53, 58, 64, 70, 75];

function isYouthOrFocusedPlayer(
  player: Player,
  focusedSet: Set<string>,
): boolean {
  return Boolean(
    focusedSet.has(player.id) ||
      player.isHomegrownYouth ||
      player.isYouthAcademy ||
      (typeof player.age === 'number' && player.age <= 21),
  );
}

export function planAutoSubstitutions(params: {
  starters: Player[];
  bench: Player[];
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  existingSubsCount?: number;
  substitutionPolicy?: SubstitutionPolicy | null;
  focusedDevelopmentPlayerIds?: readonly string[];
  roleStaminaMultByPlayerId?: Record<string, number>;
  /** v12.60.0 team style drain multiplier (default 1.0) */
  teamStyleStaminaMult?: number;
  /** Optional score differential (myGoals - oppGoals) used by tactical & youth_dev priorities */
  scoreDiff?: number;
  rng?: () => number;
}): {
  subs: LiveSubRecord[];
  endingStarters: Player[];
} {
  const {
    starters,
    bench,
    formation,
    tactic,
    managerTraitId,
    existingSubsCount = 0,
    substitutionPolicy = null,
    focusedDevelopmentPlayerIds = [],
    roleStaminaMultByPlayerId,
    teamStyleStaminaMult,
    scoreDiff = 0,
    rng = Math.random,
  } = params;

  const availableBench = bench.filter((p) => p.position !== 'GK');
  const maxRemaining = Math.max(0, MAX_MATCH_SUBS - existingSubsCount);
  if (availableBench.length === 0 || maxRemaining === 0 || starters.length === 0) {
    return { subs: [], endingStarters: [...starters] };
  }

  const isSuperSub = managerTraitId === 'super_sub';
  const hasCustomPolicy = Boolean(
    substitutionPolicy &&
      (substitutionPolicy.frequency !== 'balanced' ||
        substitutionPolicy.priority !== 'stamina' ||
        substitutionPolicy.protectedPlayerIds.length > 0),
  );

  let desiredSubs: number;
  let subMinuteWindows: readonly number[];
  let minSubMinute: number;
  let maxSubMinute: number;
  let evalStaminaMinute = 65;

  if (substitutionPolicy && hasCustomPolicy) {
    if (substitutionPolicy.frequency === 'conservative') {
      const roll = 2 + Math.floor(rng() * 2); // 2..3 subs
      desiredSubs = Math.min(maxRemaining, availableBench.length, roll);
      subMinuteWindows = CONSERVATIVE_SUB_WINDOWS;
      minSubMinute = 70;
      maxSubMinute = 84;
      evalStaminaMinute = 74;
    } else if (substitutionPolicy.frequency === 'aggressive') {
      const roll = 4 + Math.floor(rng() * 2); // 4..5 subs
      desiredSubs = Math.min(maxRemaining, availableBench.length, roll);
      subMinuteWindows = AGGRESSIVE_SUB_WINDOWS;
      minSubMinute = 52;
      maxSubMinute = 76;
      evalStaminaMinute = 58;
    } else {
      // balanced with custom priority/protection
      const roll = 3 + Math.floor(rng() * 2); // 3..4 subs (super_sub keeps min 4)
      desiredSubs = Math.min(
        maxRemaining,
        availableBench.length,
        isSuperSub ? Math.max(SUPER_SUB_AUTO_MIN_SUBS, roll) : roll,
      );
      subMinuteWindows = isSuperSub
        ? SUPER_SUB_AUTO_SUB_WINDOWS
        : BALANCED_POLICY_SUB_WINDOWS;
      minSubMinute = isSuperSub ? 55 : 60;
      maxSubMinute = isSuperSub ? 77 : 82;
      evalStaminaMinute = 65;
    }
  } else {
    // 100% legacy-identical default behavior when policy is omitted or neutral
    const subCountRoll = 3 + Math.floor(rng() * 3); // 3..5 realistic subs per match
    desiredSubs = Math.min(
      maxRemaining,
      availableBench.length,
      isSuperSub ? Math.max(SUPER_SUB_AUTO_MIN_SUBS, subCountRoll) : subCountRoll,
    );
    subMinuteWindows = isSuperSub
      ? SUPER_SUB_AUTO_SUB_WINDOWS
      : [61, 67, 72, 77, 81];
    minSubMinute = isSuperSub ? 55 : 60;
    maxSubMinute = isSuperSub ? 77 : 82;
    evalStaminaMinute = 65;
  }

  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
  const protectedSet = new Set(substitutionPolicy?.protectedPlayerIds ?? []);
  const focusedSet = new Set(focusedDevelopmentPlayerIds);
  const priority = substitutionPolicy?.priority ?? 'stamina';

  // Score non-GK starters by fatigue (+ optional policy priority) & enforce protectedPlayerIds (<42% exhaustion override)
  const starterCandidates = starters
    .map((player, slotIndex) => {
      const subPosition = slots[slotIndex]?.subPosition ?? getPrimaryPosition(player);
      const stamAtWindow = computePlayerStaminaPct({
        staminaStat: getPlayerStaminaStat(player),
        subPosition,
        tactic,
        minutesPlayed: evalStaminaMinute,
        managerTraitId,
        roleStaminaMult: roleStaminaMultByPlayerId?.[player.id] ?? 1.0,
        teamStyleStaminaMult,
      });
      const isProtected =
        protectedSet.has(player.id) &&
        stamAtWindow >= PROTECTED_STAMINA_OVERRIDE_THRESHOLD;

      let priorityBias = 0;
      if (hasCustomPolicy) {
        if (priority === 'tactical') {
          if (scoreDiff < 0 && (player.position === 'DF' || subPosition === 'CDM')) {
            priorityBias += 6;
          } else if (scoreDiff > 0 && (player.position === 'FW' || subPosition === 'CAM')) {
            priorityBias += 6;
          }
        } else if (priority === 'youth_dev') {
          // Keep already-playing youth/focused starters on pitch; prefer rotating veterans/non-youth
          if (isYouthOrFocusedPlayer(player, focusedSet)) {
            priorityBias -= 16;
          } else if (scoreDiff >= 0) {
            priorityBias += 6;
          }
        }
      }

      const fatigueScore = 100 - stamAtWindow + priorityBias + rng() * 14;
      return {
        player,
        slotIndex,
        subPosition,
        stam65: stamAtWindow,
        isProtected,
        fatigueScore,
      };
    })
    .filter((c) => c.player.position !== 'GK' && !c.isProtected)
    .sort((a, b) => b.fatigueScore - a.fatigueScore);

  const endingStarters = [...starters];
  const usedBenchIds = new Set<string>();
  const subs: LiveSubRecord[] = [];

  for (const cand of starterCandidates) {
    if (subs.length >= desiredSubs) break;

    let bestBench: Player | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const bp of availableBench) {
      if (usedBenchIds.has(bp.id)) continue;
      const fit = evaluatePositionFit(bp, cand.subPosition, managerTraitId);
      // Avoid completely incompatible substitutions (severe out-of-position)
      if (fit.fit === 'severe') continue;
      const fitBonus =
        fit.fit === 'main' ? 18 : fit.fit === 'secondary' ? 9 : 0;

      let policyBenchBonus = 0;
      if (hasCustomPolicy) {
        if (priority === 'youth_dev') {
          if (isYouthOrFocusedPlayer(bp, focusedSet)) {
            policyBenchBonus += scoreDiff >= 0 ? 28 : 14;
          }
        } else if (priority === 'tactical') {
          if (scoreDiff < 0) {
            if (bp.position === 'FW' || bp.mainPositions.includes('CAM')) {
              policyBenchBonus += 10;
            }
            policyBenchBonus += (bp.att - 75) * 0.25;
          } else if (scoreDiff > 0) {
            if (bp.position === 'DF' || bp.mainPositions.includes('CDM')) {
              policyBenchBonus += 10;
            }
            policyBenchBonus += (bp.def - 75) * 0.25;
          } else {
            policyBenchBonus += (fit.effectiveOvr - cand.player.ovr) * 0.6;
          }
        } else if (priority === 'stamina') {
          policyBenchBonus += (getPlayerStaminaStat(bp) - 78) * 0.15;
        }
      }

      const score = fit.effectiveOvr + fitBonus + policyBenchBonus + rng() * 4;
      if (score > bestScore) {
        bestScore = score;
        bestBench = bp;
      }
    }

    if (!bestBench) continue;

    usedBenchIds.add(bestBench.id);
    const baseMin =
      subMinuteWindows[subs.length] ??
      subMinuteWindows[subMinuteWindows.length - 1] ??
      (isSuperSub ? 74 : 78);
    const subMinute = Math.min(
      maxSubMinute,
      Math.max(minSubMinute, baseMin + Math.floor(rng() * 3) - 1),
    );

    endingStarters[cand.slotIndex] = bestBench;
    subs.push({
      minute: subMinute,
      outPlayerId: cand.player.id,
      outPlayerName: cand.player.name,
      inPlayerId: bestBench.id,
      inPlayerName: bestBench.name,
      slotIndex: cand.slotIndex,
    });
  }

  subs.sort((a, b) => a.minute - b.minute);
  return { subs, endingStarters };
}
