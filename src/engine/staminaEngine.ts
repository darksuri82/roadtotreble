import { FORMATIONS } from '../data/formations';
import type { FormationId, ManagerTraitId, StaffCoachId } from '../types/game';
import type {
  LiveSubRecord,
  LiveTempoMode,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  TacticId,
} from '../types/league';
import type { Player, SubPosition } from '../types/player';
import { evaluatePositionFit, getPrimaryPosition } from './positionEngine';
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
 * Appends a touchline directive change at `atMinute` to a monotonic segment timeline.
 * Past segments before `atMinute` are strictly preserved so stamina never retroactively jumps.
 */
export function appendTouchlineSegment(
  prevTimeline: LiveTouchlineSegment[] | undefined,
  atMinute: number,
  directives: LiveTouchlineDirectives,
): LiveTouchlineSegment[] {
  const clampedMin = Math.max(0, Math.min(120, Math.round(atMinute)));
  const base: LiveTouchlineSegment[] =
    prevTimeline && prevTimeline.length > 0
      ? prevTimeline.map((s) => ({ ...s }))
      : [{ fromMinute: 0, tempo: 'balanced', markerPlayerId: null }];

  const nextSeg: LiveTouchlineSegment = {
    fromMinute: clampedMin,
    tempo: directives.tempo,
    markerPlayerId: directives.manMark?.markerPlayerId ?? null,
  };

  // Keep only segments strictly before clampedMin; replace any segment starting at/after clampedMin
  const kept = base.filter((s) => s.fromMinute < clampedMin);
  if (kept.length === 0 && clampedMin > 0) {
    kept.push({ fromMinute: 0, tempo: 'balanced', markerPlayerId: null });
  }
  const lastKept = kept[kept.length - 1];
  if (
    lastKept &&
    lastKept.tempo === nextSeg.tempo &&
    lastKept.markerPlayerId === nextSeg.markerPlayerId
  ) {
    return kept;
  }
  return [...kept, nextSeg];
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

/**
 * Computes a player's remaining in-match stamina percentage (15..100)
 * given their STA attribute, deployed subPosition, team tactic, touchline tempo/man-marking,
 * and minutes played on the pitch.
 * When `touchlineTimeline` is provided, integrates fatigue piecewise across segments so
 * toggling tempo/man-marking NEVER retroactively heals or spikes past stamina.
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
  } = params;
  const startCap = Math.max(50, Math.min(100, Math.round(initialStaminaCap)));
  if (minutesPlayed <= 0) return startCap;

  const clampedStat = Math.max(60, Math.min(99, staminaStat));
  // STA 60 -> 1.48x drain, STA 82 -> 1.07x drain, STA 99 -> 0.76x drain
  const statFactor = 1.48 - ((clampedStat - 60) / 39) * 0.72;
  const posMult = POSITION_STAMINA_MULT[subPosition] ?? 1.0;
  let tacticMult = TACTIC_STAMINA_MULT[tactic] ?? 1.0;
  // Gegenpress Guru signature: mitigates gegenpressing drain (1.35 -> 1.15)
  if (managerTraitId === 'gegenpress_guru' && tactic === 'gegenpressing') {
    tacticMult = 1.15;
  }

  const baseDrainPerMin = 0.44 * statFactor * posMult * tacticMult;
  const hasLateMitigation = staffCoachId === 'sys_supersub_phys';

  if (touchlineTimeline && touchlineTimeline.length > 0) {
    const endMin = currentMinute ?? (entryMinute ?? 0) + minutesPlayed;
    const startMin =
      entryMinute !== undefined
        ? Math.max(0, entryMinute)
        : Math.max(0, endMin - minutesPlayed);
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

      let effDur = segEnd - segStart;
      if (hasLateMitigation && segEnd > 65) {
        const lateDur = segEnd - Math.max(segStart, 65);
        effDur -= lateDur * STAFF_COACH_LATE_STAMINA_REDUCTION;
      }

      const tempoMult = getTempoStaminaMult(seg.tempo);
      const segIsMarking =
        subPosition !== 'GK' &&
        Boolean(playerId && seg.markerPlayerId && seg.markerPlayerId === playerId);
      const markMult = segIsMarking ? MAN_MARK_STAMINA_MULT : 1.0;
      totalDrain += baseDrainPerMin * tempoMult * markMult * effDur;
    }

    // Cover any gap before the first timeline segment with balanced defaults
    if (sorted[0].fromMinute > startMin) {
      const gapEnd = Math.min(endMin, sorted[0].fromMinute);
      if (gapEnd > startMin) {
        let effDur = gapEnd - startMin;
        if (hasLateMitigation && gapEnd > 65) {
          const lateDur = gapEnd - Math.max(startMin, 65);
          effDur -= lateDur * STAFF_COACH_LATE_STAMINA_REDUCTION;
        }
        totalDrain += baseDrainPerMin * effDur;
      }
    }

    const remaining = startCap - totalDrain;
    return Math.max(15, Math.min(startCap, Math.round(remaining)));
  }

  const tempoMult = getTempoStaminaMult(tempoMode);
  const markMult = isManMarking && subPosition !== 'GK' ? MAN_MARK_STAMINA_MULT : 1.0;

  const drainPerMin = baseDrainPerMin * tempoMult * markMult;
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
    const pct = computePlayerStaminaPct({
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
    });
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
 * Plans 3 to 5 realistic automatic substitutions between minutes 60' and 82'
 * for quick-skip / fast-sim matches (or instant-finish matches), prioritizing
 * the most fatigued outfield starters and matching position-compatible bench players.
 * v11.5: the `super_sub` manager always uses 4..5 subs and sends them on earlier (55'~77').
 */
/** v11.5: super_sub manager auto-substitution plan for skip / auto-progress / fast-sim matches */
export const SUPER_SUB_AUTO_MIN_SUBS = 4;
export const SUPER_SUB_AUTO_SUB_WINDOWS: readonly number[] = [56, 60, 65, 70, 75];

export function planAutoSubstitutions(params: {
  starters: Player[];
  bench: Player[];
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  existingSubsCount?: number;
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
    rng = Math.random,
  } = params;

  const availableBench = bench.filter((p) => p.position !== 'GK');
  const maxRemaining = Math.max(0, MAX_MATCH_SUBS - existingSubsCount);
  if (availableBench.length === 0 || maxRemaining === 0 || starters.length === 0) {
    return { subs: [], endingStarters: [...starters] };
  }

  const isSuperSub = managerTraitId === 'super_sub';
  const subCountRoll = 3 + Math.floor(rng() * 3); // 3..5 realistic subs per match
  const desiredSubs = Math.min(
    maxRemaining,
    availableBench.length,
    isSuperSub ? Math.max(SUPER_SUB_AUTO_MIN_SUBS, subCountRoll) : subCountRoll,
  );

  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;

  // Score non-GK starters by fatigue at 65' + mild randomness (representing dip in match form)
  const starterCandidates = starters
    .map((player, slotIndex) => {
      const subPosition = slots[slotIndex]?.subPosition ?? getPrimaryPosition(player);
      const stam65 = computePlayerStaminaPct({
        staminaStat: getPlayerStaminaStat(player),
        subPosition,
        tactic,
        minutesPlayed: 65,
      });
      const fatigueScore = 100 - stam65 + rng() * 14;
      return { player, slotIndex, subPosition, stam65, fatigueScore };
    })
    .filter((c) => c.player.position !== 'GK')
    .sort((a, b) => b.fatigueScore - a.fatigueScore);

  const endingStarters = [...starters];
  const usedBenchIds = new Set<string>();
  const subs: LiveSubRecord[] = [];
  const subMinuteWindows = isSuperSub
    ? SUPER_SUB_AUTO_SUB_WINDOWS
    : [61, 67, 72, 77, 81];
  const minSubMinute = isSuperSub ? 55 : 60;
  const maxSubMinute = isSuperSub ? 77 : 82;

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
      const score = fit.effectiveOvr + fitBonus + rng() * 4;
      if (score > bestScore) {
        bestScore = score;
        bestBench = bp;
      }
    }

    if (!bestBench) continue;

    usedBenchIds.add(bestBench.id);
    const baseMin = subMinuteWindows[subs.length] ?? (isSuperSub ? 74 : 78);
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
