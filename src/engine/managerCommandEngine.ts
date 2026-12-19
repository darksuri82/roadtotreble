/**
 * v12.78 manager command: three readings of the human manager (tactical command, motivation, crisis
 * management) from his trait and the staff coach he hired.
 *
 * The contract:
 * - Pure and deterministic (no RNG, no clock). 50 on every axis is an ordinary manager and every
 *   multiplier is exactly 1 there, so no rating moves for a side that has no edge.
 * - The axes never touch the squad's ratings. They scale how well the manager's own in-match calls
 *   land: a live order's intended effect (not its cost), the lift of an encouragement, how quickly the
 *   side's heads come back up after conceding, and how sharp the assistant's suggestions are.
 * - The trait / staff effects that already exist (halftime swing, +18% zone edge, ...) are not
 *   applied again here: these multipliers act only on the v12.78 mechanics.
 */
import type { ManagerTraitId, StaffCoachId } from '../types/game';
import type { LiveInterventionLogEntry } from '../types/league';
import type { RoleFamiliarityMap } from '../types/tactics';
import { getRoleFamiliarityKey, ROLE_FAMILIARITY_INITIAL, ROLE_FAMILIARITY_MAX } from '../types/tactics';

export type ManagerCommandAxisId = 'tactical' | 'motivation' | 'crisis';

export const MANAGER_COMMAND_AXES: readonly ManagerCommandAxisId[] = ['tactical', 'motivation', 'crisis'];

export interface ManagerCommandProfile {
  tactical: number;
  motivation: number;
  crisis: number;
}

export const MANAGER_COMMAND_BASE = 50;
export const MANAGER_COMMAND_MIN = 20;
export const MANAGER_COMMAND_MAX = 90;

/** Trait readings (points over the ordinary 50): what the trait is in football terms. */
export const MANAGER_TRAIT_COMMAND: Readonly<Record<ManagerTraitId, Readonly<ManagerCommandProfile>>> = {
  tiki_taka: { tactical: 12, motivation: -2, crisis: 0 },
  gegenpress_guru: { tactical: 6, motivation: 10, crisis: -4 },
  catenaccio: { tactical: 6, motivation: -2, crisis: 16 },
  wing_bomber: { tactical: 2, motivation: 4, crisis: 0 },
  halftime_wizard: { tactical: 16, motivation: 6, crisis: 10 },
  big_game_hunter: { tactical: 2, motivation: 16, crisis: 6 },
  set_piece_master: { tactical: 8, motivation: 0, crisis: 4 },
  underdog_killer: { tactical: 4, motivation: 14, crisis: 8 },
  total_football: { tactical: 18, motivation: 0, crisis: 4 },
  galactico_manager: { tactical: -4, motivation: 18, crisis: -2 },
  direct_football: { tactical: 2, motivation: 8, crisis: 2 },
  defensive_architect: { tactical: 8, motivation: 0, crisis: 14 },
  midfield_maestro: { tactical: 10, motivation: 0, crisis: 2 },
  super_sub: { tactical: 4, motivation: 4, crisis: 14 },
};

/** Staff coach readings (a tactic coach counts double on the tactic he coaches). */
export const STAFF_COACH_COMMAND: Readonly<Partial<Record<StaffCoachId, Readonly<Partial<ManagerCommandProfile>>>>> = {
  sys_tactical_mastery: { tactical: 12 },
  sys_locker_room: { motivation: 12 },
  sys_supersub_phys: { crisis: 8 },
  line_attack: { tactical: 3 },
  line_midfield: { tactical: 3 },
  line_defense: { tactical: 3, crisis: 2 },
  tactic_possession: { tactical: 3 },
  tactic_gegenpressing: { tactical: 3 },
  tactic_counter: { tactical: 3 },
  tactic_wingplay: { tactical: 3 },
  tactic_balanced: { tactical: 3 },
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function resolveManagerCommandProfile(params: {
  traitId: ManagerTraitId | null | undefined;
  staffCoachId?: StaffCoachId | null;
}): ManagerCommandProfile {
  const t = params.traitId ? MANAGER_TRAIT_COMMAND[params.traitId] : null;
  const c = params.staffCoachId ? STAFF_COACH_COMMAND[params.staffCoachId] : null;
  const axis = (k: ManagerCommandAxisId) =>
    clamp(MANAGER_COMMAND_BASE + (t?.[k] ?? 0) + (c?.[k] ?? 0), MANAGER_COMMAND_MIN, MANAGER_COMMAND_MAX);
  return { tactical: axis('tactical'), motivation: axis('motivation'), crisis: axis('crisis') };
}

/** -1..+1 around the ordinary manager. */
function centred(v: number): number {
  return clamp((v - MANAGER_COMMAND_BASE) / (MANAGER_COMMAND_MAX - MANAGER_COMMAND_BASE), -1, 1);
}

/** Largest share a command axis adds to (or takes from) the intended effect of a call. */
export const COMMAND_SWITCH_EFFICIENCY_SPAN = 0.15;
export const COMMAND_ADAPTATION_SPAN = 0.12;
export const COMMAND_ENCOURAGE_SPAN = 0.25;
export const COMMAND_RECOVERY_SPAN = 0.35;
export const COMMAND_LATE_CHASE_SPAN = 0.3;
/** The re-played rest of a match counts as the late chase when its centre minute is at or past this */
export const LATE_CHASE_EVAL_MINUTE = 75;

/** 잠그기 / 총공세: share of the intended effect (the defensive gain / the attacking push) that lands. */
export function resolveCrisisSwitchEfficiency(profile: ManagerCommandProfile | null | undefined): number {
  return 1 + COMMAND_SWITCH_EFFICIENCY_SPAN * centred(profile?.crisis ?? MANAGER_COMMAND_BASE);
}

/** A live focus / role change: share of its intended effect the side takes on in the remaining time. */
export function resolveTacticalAdaptation(profile: ManagerCommandProfile | null | undefined): number {
  return 1 + COMMAND_ADAPTATION_SPAN * centred(profile?.tactical ?? MANAGER_COMMAND_BASE);
}

/**
 * v12.79 a role handed out during the match: the side plays it for the rest of the game at its familiarity
 * scaled by the manager's tactical command (a sharp tactician's change beds in quicker, ±12% at the axis
 * ends). Only roles changed in this match are touched; the stored season familiarity is not.
 */
export function adaptLiveRoleFamiliarity(
  map: RoleFamiliarityMap | undefined,
  log: readonly LiveInterventionLogEntry[] | null | undefined,
  profile: ManagerCommandProfile | null | undefined,
): RoleFamiliarityMap | undefined {
  const mult = resolveTacticalAdaptation(profile);
  if (mult === 1 || !log?.length) return map;
  let out: RoleFamiliarityMap | undefined;
  for (const e of log) {
    if (e.kind !== 'role' || !e.playerId || !e.roleId) continue;
    const key = getRoleFamiliarityKey(e.playerId, e.roleId);
    const base = map?.[key] ?? ROLE_FAMILIARITY_INITIAL;
    out ??= { ...map };
    out[key] = Math.max(0, Math.min(ROLE_FAMILIARITY_MAX, Math.round(base * mult * 10) / 10));
  }
  return out ?? map;
}

/**
 * v12.79 trailing late on (the re-played rest centred at 75'+): how hard the side throws itself forward
 * (multiplier on the trailing side's attacking urgency; the push only, its cost is untouched).
 */
export function resolveLateChaseDrive(
  profile: ManagerCommandProfile | null | undefined,
  evalMinute: number,
  trailing: boolean,
): number {
  if (!profile || !trailing || evalMinute < LATE_CHASE_EVAL_MINUTE) return 1;
  return 1 + COMMAND_LATE_CHASE_SPAN * centred(profile.motivation);
}

/** An encouragement: share of its morale lift (and of its order's effect) that lands. */
export function resolveEncouragementEfficiency(profile: ManagerCommandProfile | null | undefined): number {
  return 1 + COMMAND_ENCOURAGE_SPAN * centred(profile?.motivation ?? MANAGER_COMMAND_BASE);
}

/** How quickly heads come back up after a setback (multiplier on the morale recovery per minute). */
export function resolveMoraleRecoveryRate(profile: ManagerCommandProfile | null | undefined): number {
  return 1 + COMMAND_RECOVERY_SPAN * centred(profile?.motivation ?? MANAGER_COMMAND_BASE);
}

/**
 * The assistant reads tired legs earlier under a manager who handles a crisis well: the stamina line he
 * flags at (percent), 55 for the ordinary manager.
 */
export function resolveAssistantStaminaFlag(profile: ManagerCommandProfile | null | undefined): number {
  return Math.round(55 + 4 * centred(profile?.crisis ?? MANAGER_COMMAND_BASE));
}

/** A letter for the guide and the badge (no numbers on the match screen). */
export function managerCommandGrade(v: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (v >= 72) return 'S';
  if (v >= 62) return 'A';
  if (v >= 48) return 'B';
  if (v >= 38) return 'C';
  return 'D';
}

export const MANAGER_COMMAND_AXIS_LABEL: Readonly<Record<ManagerCommandAxisId, string>> = {
  tactical: '전술 지휘',
  motivation: '동기 부여',
  crisis: '위기 관리',
};

/** Percent the multiplier moves the intended effect (rounded, signed): 1.07 -> +7. */
export function commandPercent(mult: number): number {
  return Math.round((mult - 1) * 100);
}
