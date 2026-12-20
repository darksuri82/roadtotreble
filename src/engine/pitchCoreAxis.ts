/**
 * v12.84.0 the defensive core axis on the 2D pitch (a team-level leader, not an individual role):
 *
 *  - the line commander (라인 지휘): while he is on, his back line reads their passer earlier and
 *    steps up together a little harder as he shapes to play it (the offside picture), and the men of
 *    it not on a runner hold one flat line on the step (the cover in behind stays square) - scaled by
 *    how good he is at it (DEF / IQ / PAC; a keeper who commands it: positioning / IQ / kicking).
 *  - the breakwater (방파제): he picks the opposing ace up goal-side as the ace comes into our half,
 *    and steps in first on whoever carries it into the danger zone in front of our box.
 *
 * Pure reads of the state (no RNG, no clock): the same seed plays the same at 1x / 2x / 4x. The regain
 * ledger at the end is telemetry only (never read back by the simulation).
 */
import type { DefensiveFocalPointMode } from '../types/tactics';
import { resolveAttrPac } from './attributeEngine';
import type { PitchSimState, PlayerAgentProfile, PlayerAgentState } from './pitchSimTypes';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function attackDepth(isHome: boolean, x: number): number {
  return isHome ? x : 1 - x;
}

// ── strength ────────────────────────────────────────────────────────────────

/** Weakest / best read of a core axis (0.15 at ~64 of his key attributes, 1 at 90). */
export const CORE_AXIS_STRENGTH_MIN = 0.15;

/** How well this man leads his axis (0.15..1), from the attributes his job asks for. */
export function resolveCoreAxisStrength(
  profile: Pick<PlayerAgentProfile, 'attrs' | 'subPosition' | 'coreAxisMode' | 'footballIq'>,
): number {
  const a = profile.attrs;
  const pac = resolveAttrPac(a);
  const iq = profile.footballIq ?? a.iq ?? 70;
  let skill: number;
  if (profile.coreAxisMode === 'breakwater') {
    skill = a.def * 0.45 + a.phy * 0.35 + pac * 0.2;
  } else if (profile.subPosition === 'GK' && a.gk) {
    skill = a.gk.pos * 0.45 + iq * 0.35 + a.gk.kic * 0.2;
  } else {
    skill = a.def * 0.45 + iq * 0.35 + pac * 0.2;
  }
  return clamp((skill - 60) / 30, CORE_AXIS_STRENGTH_MIN, 1);
}

/** The side's defensive core axis of this kind still on the pitch (not sent off), or null. */
export function findCoreAxisAgent(
  agents: readonly PlayerAgentState[],
  mode: DefensiveFocalPointMode,
): PlayerAgentState | null {
  for (const a of agents) {
    if (!a.sentOff && a.profile.coreAxisMode === mode) return a;
  }
  return null;
}

// ── the line commander ──────────────────────────────────────────────────────

/** Line discipline he adds to his back line at his best (0.62 is where a line plays the trap). */
export const LINE_MARSHAL_DISC_LIFT = 0.12;
/** How much harder the line steps up at his best (the step x 1.4). */
export const LINE_MARSHAL_TRAP_STEP_GAIN = 0.4;
/** How much tighter the back four hold the stepped line at his best (pull weight +0.2). */
export const LINE_MARSHAL_PIN_GAIN = 0.2;
/** How much earlier the line reads their passer at his best (the 0.3 s read x 1.8). */
export const LINE_MARSHAL_READ_GAIN = 0.8;
/** His call at the end: the back-line men not on a runner are pulled onto the one line by this at his best. */
export const LINE_MARSHAL_HOLD_GAIN = 0.5;

export interface LineMarshalLift {
  /** Added to the doctrine's line discipline for the trap and the line (0..0.12). */
  discLift: number;
  /** Multiplies the offside-trap step (1..1.4). */
  trapStepMult: number;
  /** Added to the back four's pull onto the stepped line (0..0.2). */
  pinLift: number;
  /** Multiplies how early the line reads their passer for the step (1..1.8). */
  readWindowMult: number;
  /** The last pull of the back-line men not on a runner onto the one line (0..0.5). */
  holdGain: number;
}

export const NO_LINE_MARSHAL_LIFT: LineMarshalLift = {
  discLift: 0,
  trapStepMult: 1,
  pinLift: 0,
  readWindowMult: 1,
  holdGain: 0,
};

/** What the side's line commander (if on) adds to its back line this tick. */
export function resolveLineMarshalLift(agents: readonly PlayerAgentState[]): LineMarshalLift {
  const m = findCoreAxisAgent(agents, 'line_marshal');
  if (!m) return NO_LINE_MARSHAL_LIFT;
  const s = resolveCoreAxisStrength(m.profile);
  return {
    discLift: LINE_MARSHAL_DISC_LIFT * s,
    trapStepMult: 1 + LINE_MARSHAL_TRAP_STEP_GAIN * s,
    pinLift: LINE_MARSHAL_PIN_GAIN * s,
    readWindowMult: 1 + LINE_MARSHAL_READ_GAIN * s,
    holdGain: LINE_MARSHAL_HOLD_GAIN * s,
  };
}

// ── the breakwater ──────────────────────────────────────────────────────────

/** Their ace's depth (from his own goal) where the breakwater starts to pick him up / is fully on him. */
export const BREAKWATER_SHADOW_START_DEPTH = 0.46;
export const BREAKWATER_SHADOW_FULL_DEPTH = 0.72;
/** The furthest the breakwater leans off his own spot onto the ace's goal side. */
export const BREAKWATER_SHADOW_MAX_BLEND = 0.62;
/** Carrier depth (from his own goal) of the danger zone in front of our box (~36 m from our goal). */
export const BREAKWATER_STEP_DEPTH = 0.66;
/** How near the breakwater has to be to go in first (pitch units of length, ~17 m). */
export const BREAKWATER_STEP_RANGE = 0.16;

/** How dangerous a man is on the ball (finishing, dribbling, pace, the final pass; their focal point first). */
export function resolveAceThreatScore(
  p: Pick<PlayerAgentProfile, 'attrs' | 'isFocalPoint' | 'subPosition'>,
): number {
  if (p.subPosition === 'GK') return -1;
  const a = p.attrs;
  return a.sho * 0.4 + a.dri * 0.3 + resolveAttrPac(a) * 0.15 + a.pas * 0.15 + (p.isFocalPoint ? 4 : 0);
}

/** Their ace: the most dangerous outfielder still on (the lowest slot on a tie), or null. */
export function findOpponentAce(oppAgents: readonly PlayerAgentState[]): PlayerAgentState | null {
  let best: PlayerAgentState | null = null;
  let bestScore = -Infinity;
  for (let j = 1; j < oppAgents.length; j += 1) {
    const o = oppAgents[j];
    if (o.sentOff) continue;
    const sc = resolveAceThreatScore(o.profile);
    if (sc > bestScore) {
      best = o;
      bestScore = sc;
    }
  }
  return best;
}

/** How far the breakwater leans onto the ace's goal side (0 while the ace is in his own half). */
export function resolveBreakwaterShadowBlend(aceDepth: number, strength: number): number {
  const t = clamp(
    (aceDepth - BREAKWATER_SHADOW_START_DEPTH) / (BREAKWATER_SHADOW_FULL_DEPTH - BREAKWATER_SHADOW_START_DEPTH),
    0,
    1,
  );
  return t * (0.55 + 0.45 * clamp(strength, 0, 1)) * BREAKWATER_SHADOW_MAX_BLEND;
}

/** The breakwater goes in first on this carrier: in the danger zone and within his reach. */
export function shouldBreakwaterStepIn(
  breakwater: Pick<PlayerAgentState, 'x' | 'y'>,
  carrier: Pick<PlayerAgentState, 'x' | 'y' | 'isHome'>,
): boolean {
  if (attackDepth(carrier.isHome, carrier.x) < BREAKWATER_STEP_DEPTH) return false;
  return Math.hypot(breakwater.x - carrier.x, breakwater.y - carrier.y) <= BREAKWATER_STEP_RANGE;
}

// ── telemetry: regains, line steps, step-ins (read-only) ────────────────────

/** A regain this deep in our own end (from our goal line) counts as a stop in the danger area. */
export const CORE_DEEP_REGAIN_DEPTH = 0.36;

export interface CoreAxisLedger {
  /** The side that last had the ball at its feet in open play (null after a restart / kick-off). */
  lastOwnerHome: boolean | null;
  regainsBySlotHome: number[];
  regainsBySlotAway: number[];
  deepRegainsBySlotHome: number[];
  deepRegainsBySlotAway: number[];
  /** Times each side's line stepped up together as their passer shaped to play it [home, away]. */
  trapStepsBySide: number[];
  /** Whether the side's line is stepping right now (the onset of a step is counted once). */
  trapActiveBySide: boolean[];
  /** Times the breakwater went in first on the man on the ball [home, away]. */
  breakwaterStepIns: number[];
  /** Whether the side's breakwater is the man on the ball right now (the onset is counted once). */
  breakwaterActiveBySide?: boolean[];
}

function zeros(n: number): number[] {
  return Array.from({ length: n }, () => 0);
}

export function ensureCoreAxisLedger(state: PitchSimState): CoreAxisLedger {
  if (!state.stats.coreAxis) {
    state.stats.coreAxis = {
      lastOwnerHome: null,
      regainsBySlotHome: zeros(11),
      regainsBySlotAway: zeros(11),
      deepRegainsBySlotHome: zeros(11),
      deepRegainsBySlotAway: zeros(11),
      trapStepsBySide: [0, 0],
      trapActiveBySide: [false, false],
      breakwaterStepIns: [0, 0],
      breakwaterActiveBySide: [false, false],
    };
  }
  return state.stats.coreAxis;
}

/**
 * After every step: the ball at a man's feet in open play, after the other side last had it, is a
 * regain for him (a tackle, an interception, a loose ball won, a keeper's claim).
 */
export function updateCoreAxisLedger(state: PitchSimState): void {
  const ledger = ensureCoreAxisLedger(state);
  if (state.restart !== null || state.kickoffPending) {
    ledger.lastOwnerHome = null;
    return;
  }
  const b = state.ball;
  if (b.ownerTeamIsHome === null || b.ownerIdx === null) return;
  const team = b.ownerTeamIsHome;
  if (ledger.lastOwnerHome !== null && ledger.lastOwnerHome !== team) {
    const slot = b.ownerIdx;
    if (slot >= 0 && slot < 11) {
      (team ? ledger.regainsBySlotHome : ledger.regainsBySlotAway)[slot] += 1;
      if (attackDepth(team, b.x) <= CORE_DEEP_REGAIN_DEPTH) {
        (team ? ledger.deepRegainsBySlotHome : ledger.deepRegainsBySlotAway)[slot] += 1;
      }
    }
  }
  ledger.lastOwnerHome = team;
}
