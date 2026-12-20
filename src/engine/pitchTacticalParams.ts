import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy } from '../data/managerTraits';
import type { FormationId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, PlayerAttributes, PlaystyleId, SubPosition } from '../types/player';
import { getPlayerAttributes, resolveAttrPac } from './attributeEngine';
import { calculateChemistry } from './chemistryEngine';
import { resolvePlayerAppearance } from './playerAppearanceEngine';
import type {
  FormationPhaseMode,
  PitchSimTeamInput,
  PlayerAgentProfile,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { computePlayerStaminaPct, getPlayerStaminaStat } from './staminaEngine';
import { evaluatePlayerRoleMatchups } from './playerRoleTacticsEngine';
import { ENCOURAGEMENT_ORDERS, resolveActiveTeamOrder } from './liveMoraleEngine';
import { resolveEncouragementEfficiency, resolveManagerCommandProfile } from './managerCommandEngine';
import {
  resolveLiveFocusBehind,
  resolveLiveFocusDoctrineDelta,
  resolveLiveFocusSideBias,
  resolveLiveFocusStaminaMult,
  resolveStyleCounterPressWindowSec,
  resolveStyleEngagementLift,
  resolveStyleFreedom,
  resolveStyleLineLift,
  resolveStyleRiskShift,
  resolveTeamStyleDoctrineDelta,
  resolveTeamStyleShift,
  resolveTeamStyleStaminaMult,
} from './teamStyleEngine';
import {
  evaluateUnifiedTacticalMatchup,
  FORMATION_PROFILES,
} from './unifiedTacticsEngine';
import {
  hasActiveOnPitchTactics,
  isDefensiveFocalMode,
  PLAYER_ROLE_DEFINITIONS,
  type DefensiveFocalPointMode,
  type FocalPointMode,
  type PlayerRoleId,
} from '../types/tactics';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts a formation's vertical tactical pitch slots into horizontal match pitch base coordinates.
 * Home attacks left -> right (+x); Away attacks right -> left (-x).
 */
export function buildBaseFormationCoords(
  formationId: FormationId,
  isHome: boolean,
): SimVec2[] {
  const slots = (FORMATIONS[formationId] ?? FORMATIONS['4-3-3']).slots;
  return slots.map((slot) => {
    const depth = clamp((92 - slot.y) / 80, 0, 1);
    const nx = isHome ? 0.065 + depth * 0.44 : 0.935 - depth * 0.44;
    const ny = isHome
      ? 0.08 + (slot.x / 100) * 0.84
      : 0.92 - (slot.x / 100) * 0.84;
    return { x: nx, y: ny };
  });
}

/**
 * Computes the live stamina-based kinematic multiplier (speed & acceleration).
 * Matches staminaEngine tiers smoothly so tired starters visibly lose pace and fresh subs shine.
 */
export function getStaminaKinematicFactor(staminaPct: number): number {
  if (staminaPct >= 75) return 1.0;
  if (staminaPct >= 55) {
    return 0.92 + ((staminaPct - 55) / 20) * 0.08;
  }
  if (staminaPct >= 40) {
    return 0.84 + ((staminaPct - 40) / 15) * 0.08;
  }
  return clamp(0.74 + ((staminaPct - 15) / 25) * 0.1, 0.72, 0.84);
}

/**
 * Karun Singh-style 12x8 Expected Threat (xT) spatial grid (rows = width 0..7, cols = attacking depth 0..11).
 * Measures probability of scoring within the next few actions from each pitch zone.
 */
/**
 * v12.54 top sprint (m/s, sim seconds) = base + pacNorm x pac term: field 10.3 + 4.15 (v12.53 9.4 + 3.75),
 * keeper 8.8 + 2.1 (8.3 + 2.0); every push (acceleration) x 1.12. The faster tempo is the 2D picture
 * only - the result engine never reads these.
 */
export const FIELD_TOP_SPRINT_BASE_MS = 10.3;
export const FIELD_TOP_SPRINT_PAC_MS = 4.15;
export const GK_TOP_SPRINT_BASE_MS = 8.8;
export const GK_TOP_SPRINT_PAC_MS = 2.1;
export const PLAYER_ACCEL_TEMPO_MULT = 1.12;

export const XT_GRID_12X8: readonly (readonly number[])[] = [
  [0.0063, 0.0078, 0.0094, 0.0112, 0.0138, 0.0169, 0.0208, 0.0257, 0.0321, 0.0406, 0.0528, 0.0645],
  [0.0074, 0.0090, 0.0108, 0.0128, 0.0156, 0.0191, 0.0236, 0.0298, 0.0384, 0.0524, 0.0752, 0.0985],
  [0.0084, 0.0102, 0.0121, 0.0144, 0.0176, 0.0216, 0.0272, 0.0352, 0.0478, 0.0715, 0.1180, 0.1780],
  [0.0090, 0.0109, 0.0129, 0.0154, 0.0189, 0.0233, 0.0295, 0.0392, 0.0558, 0.0885, 0.1650, 0.2580],
  [0.0090, 0.0109, 0.0129, 0.0154, 0.0189, 0.0233, 0.0295, 0.0392, 0.0558, 0.0885, 0.1650, 0.2580],
  [0.0084, 0.0102, 0.0121, 0.0144, 0.0176, 0.0216, 0.0272, 0.0352, 0.0478, 0.0715, 0.1180, 0.1780],
  [0.0074, 0.0090, 0.0108, 0.0128, 0.0156, 0.0191, 0.0236, 0.0298, 0.0384, 0.0524, 0.0752, 0.0985],
  [0.0063, 0.0078, 0.0094, 0.0112, 0.0138, 0.0169, 0.0208, 0.0257, 0.0321, 0.0406, 0.0528, 0.0645],
];

/**
 * Bilinearly samples Expected Threat (xT) in attacking coordinates for any normalized pitch coordinate.
 */
export function sampleExpectedThreat(isHome: boolean, x: number, y: number): number {
  const depth = clamp(isHome ? x : 1 - x, 0, 0.9999);
  const width = clamp(y, 0, 0.9999);
  const fx = depth * 11;
  const fy = width * 7;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(11, x0 + 1);
  const y1 = Math.min(7, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const v00 = XT_GRID_12X8[y0][x0];
  const v10 = XT_GRID_12X8[y0][x1];
  const v01 = XT_GRID_12X8[y1][x0];
  const v11 = XT_GRID_12X8[y1][x1];
  const top = v00 + (v10 - v00) * tx;
  const bot = v01 + (v11 - v01) * tx;
  return top + (bot - top) * ty;
}

export interface GameStateUrgency {
  timeFactor: number;
  effectiveDiff: number;
  attackUrgency: number;
  protectUrgency: number;
  cbBoxJoin: boolean;
}

/** v12.37 late-game clutch windows (second half, regular time). */
export const CLUTCH_CHASE_START_MINUTE = 72;
export const CLUTCH_GAMBLE_START_MINUTE = 70;
export const PROTECT_LEAD_START_MINUTE = 78;

function isSecondHalfRegularTime(minute: number): boolean {
  return minute > 46.5 && minute <= 90;
}

/**
 * v12.37 how hard a side chases the game in the second half.
 * Trailing by one or two: 72-79' 0.40-0.65, 80-84' 0.68-0.85, 85'+ 0.85-1.00 (a soft 65-72' ramp
 * leads in). Trailing by three or more, or level with an all-out mentality: 0.35-0.55 from 70'.
 */
export function resolveAttackUrgency(params: {
  minute: number;
  scoreDiff: number;
  allOutMentality?: boolean;
}): number {
  const { minute, scoreDiff, allOutMentality = false } = params;
  if (!isSecondHalfRegularTime(minute)) return 0;
  const gamble = clamp(0.35 + ((minute - CLUTCH_GAMBLE_START_MINUTE) / 20) * 0.2, 0.35, 0.55);
  if (scoreDiff <= -3) {
    if (minute >= CLUTCH_GAMBLE_START_MINUTE) return gamble;
    return minute >= 65 ? ((minute - 65) / 5) * 0.35 : 0;
  }
  if (scoreDiff < 0) {
    if (minute >= 85) return clamp(0.86 + ((minute - 85) / 3) * 0.14, 0.85, 1);
    if (minute >= 80) return 0.68 + ((minute - 80) / 5) * 0.17;
    if (minute >= CLUTCH_CHASE_START_MINUTE) return 0.4 + ((minute - CLUTCH_CHASE_START_MINUTE) / 8) * 0.25;
    return minute >= 65 ? ((minute - 65) / 7) * 0.38 : 0;
  }
  if (scoreDiff === 0 && allOutMentality && minute >= CLUTCH_GAMBLE_START_MINUTE) return gamble;
  return 0;
}

/**
 * v12.37 how hard a leading side shuts the game down in the second half: 0.50 at 78' for a one-goal
 * lead, 1.00 from 88' (a two-goal cushion protects at three quarters of that).
 */
export function resolveProtectUrgency(params: { minute: number; scoreDiff: number }): number {
  const { minute, scoreDiff } = params;
  if (scoreDiff <= 0 || !isSecondHalfRegularTime(minute)) return 0;
  let base = 0;
  if (minute >= 88) base = 1;
  else if (minute >= PROTECT_LEAD_START_MINUTE) base = 0.5 + ((minute - PROTECT_LEAD_START_MINUTE) / 10) * 0.5;
  else if (minute >= 65) base = ((minute - 65) / (PROTECT_LEAD_START_MINUTE - 65)) * 0.5;
  return clamp(base * (scoreDiff === 1 ? 1 : 0.75), 0, 1);
}

/**
 * Continuous Game State Urgency curve (remaining time x effective goal difference).
 * Covers end-of-1st-half (40'~45'+), end-of-2nd-half (75'~90'+, max 82'+),
 * end-of-ET1 (100'~105'+), end-of-ET2 (112'~120'+, max 115'+), and 2-legged knockout aggregates.
 */
export function computeGameStateUrgency(params: {
  minute: number;
  scoreDiff: number;
  isKnockoutDecider?: boolean;
  ballDepth?: number;
  /** v12.37 touchline mentality `all_out`: a level side also gambles from 70' */
  allOutMentality?: boolean;
}): GameStateUrgency {
  const {
    minute,
    scoreDiff,
    isKnockoutDecider = false,
    ballDepth = 0.5,
    allOutMentality = false,
  } = params;
  const secondHalf = isSecondHalfRegularTime(minute);

  let timeFactor = 0;
  let periodPushFloor = 0;

  if (minute > 90) {
    // Extra Time: ET1 closing push (100'~105'+) & ET2 all-out climax (112'~120'+, max 115'+)
    if (minute <= 105.5) {
      const baseEt1 = 0.36 + ((minute - 91) / 14) * 0.24;
      const et1CloseBoost =
        minute >= 100 ? clamp((minute - 99.5) / 5.5, 0, 1) * 0.28 : 0;
      timeFactor = clamp(baseEt1 + et1CloseBoost, 0, 0.88);
      if (minute >= 100 && (scoreDiff <= 0 || ballDepth >= 0.50)) {
        periodPushFloor = clamp((minute - 99.5) / 5.5, 0, 1) * (scoreDiff < 0 ? 0.68 : 0.42);
      }
    } else if (minute < 112) {
      timeFactor = 0.66 + ((minute - 105.5) / 6.5) * 0.22;
    } else if (minute < 115) {
      timeFactor = 0.88 + ((minute - 112) / 3) * 0.12;
      periodPushFloor = scoreDiff <= 0 ? 0.55 : 0;
    } else {
      timeFactor = 1.0;
      periodPushFloor = scoreDiff < 0 ? 0.95 : scoreDiff === 0 ? 0.64 : 0;
    }
  } else if (minute >= 39.5 && minute <= 46.5) {
    // End of 1st half (40'~45'+): stop sterile recycling and attempt a final attacking thrust
    const fhWindow = clamp((minute - 39.5) / 5.0, 0, 1);
    timeFactor = fhWindow * 0.60;
    if (scoreDiff < 0) {
      periodPushFloor = 0.26 + fhWindow * 0.34; // 0.26..0.60
    } else if (scoreDiff === 0 && ballDepth >= 0.48) {
      periodPushFloor = 0.20 + fhWindow * 0.24; // 0.20..0.44
    } else if (ballDepth >= 0.60) {
      periodPushFloor = 0.18 + fhWindow * 0.18;
    }
  } else if (minute >= 88) {
    timeFactor = 1.0;
  } else if (minute >= 82) {
    timeFactor = 0.78 + ((minute - 82) / 6) * 0.22;
  } else if (minute >= 75) {
    timeFactor = 0.42 + ((minute - 75) / 7) * 0.36;
  } else if (minute >= 65) {
    timeFactor = ((minute - 65) / 10) * 0.42;
  }
  timeFactor = clamp(timeFactor, 0, 1);

  let attackUrgency = 0;
  let protectUrgency = 0;

  if (scoreDiff < 0) {
    const deficitMult =
      scoreDiff === -1 ? 1.0 : scoreDiff === -2 ? 0.92 : 0.76;
    attackUrgency = secondHalf
      ? clamp(Math.max(resolveAttackUrgency({ minute, scoreDiff }), periodPushFloor), 0, 1)
      : clamp(Math.max(timeFactor * deficitMult, periodPushFloor), 0, 1);
  } else if (scoreDiff > 0) {
    const isEndOfFirstHalf = minute >= 39.5 && minute <= 46.5;
    if (isEndOfFirstHalf && periodPushFloor > 0) {
      // Attacking half late in 1st half: finish the move rather than turning back to own half
      attackUrgency = clamp(periodPushFloor, 0, 0.36);
    } else if (!isEndOfFirstHalf) {
      const leadMult = scoreDiff === 1 ? 1.0 : 0.75;
      protectUrgency = secondHalf
        ? resolveProtectUrgency({ minute, scoreDiff })
        : clamp(timeFactor * leadMult, 0, 1);
    }
  } else {
    // Tied score: push at end of 1H (if in opp half), late 2H knockout, and ET1/ET2 closing windows
    if (periodPushFloor > 0) {
      attackUrgency = clamp(periodPushFloor, 0, isKnockoutDecider ? 0.68 : 0.46);
    } else if (isKnockoutDecider && minute >= 80) {
      attackUrgency = clamp(timeFactor * 0.42, 0, 0.42);
    }
    if (secondHalf && allOutMentality) {
      attackUrgency = Math.max(
        attackUrgency,
        resolveAttackUrgency({ minute, scoreDiff, allOutMentality: true }),
      );
    }
  }

  const cbBoxJoin =
    scoreDiff === -1 &&
    ((minute >= 85 && minute <= 90.5) || minute >= 115);

  return {
    timeFactor,
    effectiveDiff: scoreDiff,
    attackUrgency,
    protectUrgency,
    cbBoxJoin,
  };
}

/**
 * Applies live GameStateUrgency onto an unmodified base TeamTacticalDoctrine so
 * trailing teams stop recycling and push all-out late, while leading teams manage the game.
 */
/**
 * v12.78 the touchline encouragement in force at `minute` (for its 12 minutes): a demand for more presses
 * sooner and quicker at a stamina cost, a calming word keeps the ball and the nerves. Unchanged doctrine
 * outside the window (the sim refreshes it every match minute).
 */
export function applyEncouragementOrderToDoctrine(
  d: TeamTacticalDoctrine,
  minute: number,
): TeamTacticalDoctrine {
  const order = resolveActiveTeamOrder(d.encouragements, minute);
  if (!order) return d;
  const meta = ENCOURAGEMENT_ORDERS[order.kind];
  const e = d.encourageEfficiency ?? 1;
  return {
    ...d,
    pressTriggerRadius: clamp(d.pressTriggerRadius + meta.pressTrigger * e, 0.12, 0.44),
    tempo: clamp(d.tempo + meta.tempo * e, 0.68, 1.55),
    composure: clamp(d.composure + meta.composure * e, 0.25, 0.98),
    buildUpPatience: clamp(d.buildUpPatience + meta.patience * e, 0.08, 0.98),
    styleStaminaMult: (d.styleStaminaMult ?? 1) * (1 + (meta.staminaMult - 1) * e),
  };
}

export function applyGameStateUrgencyToDoctrine(
  base: TeamTacticalDoctrine,
  urgency: GameStateUrgency,
): TeamTacticalDoctrine {
  const { attackUrgency, protectUrgency, cbBoxJoin } = urgency;
  const mergedAttackUrgency = Math.max(base.attackUrgency ?? 0, attackUrgency);
  const mergedProtectUrgency = Math.max(base.protectUrgency ?? 0, protectUrgency);
  if (attackUrgency <= 0.001 && protectUrgency <= 0.001 && !cbBoxJoin) {
    return {
      ...base,
      attackUrgency: mergedAttackUrgency,
      protectUrgency: mergedProtectUrgency,
      cbBoxJoin: false,
    };
  }

  let buildUpPatience = base.buildUpPatience;
  let tempo = base.tempo;
  let passLengthBias = base.passLengthBias;
  let defensiveLineOffset = base.defensiveLineOffset;
  let pressTriggerRadius = base.pressTriggerRadius;
  let pressersCount = base.pressersCount;
  let defensiveCompactness = base.defensiveCompactness;
  let counterSprintUrgency = base.counterSprintUrgency;
  let flankBias = base.flankBias;

  if (attackUrgency > 0) {
    // Late trailing push: slash back/lateral recycling, raise line & press immediately
    buildUpPatience -= 0.62 * attackUrgency;
    tempo += 0.30 * attackUrgency;
    passLengthBias += 0.55 * attackUrgency;
    defensiveLineOffset += 0.085 * attackUrgency;
    pressTriggerRadius += 0.10 * attackUrgency;
    if (attackUrgency >= 0.55) {
      pressersCount = 3;
    }
    counterSprintUrgency += 0.35 * attackUrgency;
    flankBias += 0.12 * attackUrgency;
  } else if (protectUrgency > 0) {
    // Late lead management: control-oriented teams retain ball; direct/press teams drop into compact low block
    const isControlStyle =
      base.tactic === 'possession' || base.tactic === 'balanced';
    if (isControlStyle) {
      buildUpPatience += 0.20 * protectUrgency;
      tempo -= 0.12 * protectUrgency;
      defensiveLineOffset -= 0.045 * protectUrgency;
      defensiveCompactness -= 0.06 * protectUrgency;
    } else {
      buildUpPatience += 0.08 * protectUrgency;
      defensiveLineOffset -= 0.075 * protectUrgency;
      defensiveCompactness -= 0.10 * protectUrgency;
      pressTriggerRadius -= 0.04 * protectUrgency;
    }
  }

  return {
    ...base,
    buildUpPatience: clamp(buildUpPatience, 0.08, 0.98),
    tempo: clamp(tempo, 0.68, 1.55),
    passLengthBias: clamp(passLengthBias, -0.95, 0.98),
    defensiveLineOffset: clamp(defensiveLineOffset, -0.14, 0.16),
    pressTriggerRadius: clamp(pressTriggerRadius, 0.12, 0.44),
    pressersCount: Math.max(1, Math.min(3, pressersCount)),
    defensiveCompactness: clamp(defensiveCompactness, 0.74, 1.08),
    counterSprintUrgency: clamp(counterSprintUrgency, 0.18, 0.99),
    flankBias: clamp(flankBias, 0.18, 0.96),
    attackUrgency: mergedAttackUrgency,
    protectUrgency: mergedProtectUrgency,
    cbBoxJoin,
  };
}

/**
 * Synthesizes complete TeamTacticalDoctrine from:
 *  Layer 1 (Formation structure) + Layer 2 (Team Tactic & 5-Zone Matchup) +
 *  Layer 3 (Manager OVR & all 14 Manager Traits) + Layer 5 (Team Chemistry & Live Urgency).
 */

/**
 * v12.79 each tactic's own back-line height (normalised pitch length; + higher, − deeper), the one number the
 * doctrine adds for it and the effects guide reads (× 105 m).
 */
export const TACTIC_LINE_OFFSET: Readonly<Record<TacticId, number>> = {
  possession: 0.032,
  gegenpressing: 0.068,
  counter: -0.072,
  wingplay: 0.008,
  balanced: 0,
};

export function buildTeamTacticalDoctrine(params: {
  my: PitchSimTeamInput;
  opp: PitchSimTeamInput;
  minute: number;
  scoreDiff: number; // myGoals - oppGoals (including aggregate in 2nd-leg KO)
  isBigMatch: boolean;
  isKnockoutDecider?: boolean;
  applyUrgency?: boolean;
}): TeamTacticalDoctrine {
  const {
    my,
    opp,
    minute,
    scoreDiff,
    isBigMatch,
    isKnockoutDecider = false,
    applyUrgency = true,
  } = params;
  const fProf = FORMATION_PROFILES[my.formation] ?? FORMATION_PROFILES['4-3-3'];
  const myFilled = my.starters.filter((p): p is Player => p !== null);
  const oppFilled = opp.starters.filter((p): p is Player => p !== null);

  const myAvgOvr =
    myFilled.length > 0
      ? myFilled.reduce((s, p) => s + p.ovr, 0) / myFilled.length
      : 82;
  const oppAvgOvr =
    oppFilled.length > 0
      ? oppFilled.reduce((s, p) => s + p.ovr, 0) / oppFilled.length
      : 82;

  const myChem =
    my.chemistry ??
    calculateChemistry(
      my.formation,
      my.starters,
      my.tactic,
      my.managerTraitId,
      my.managerOvr,
    );

  const matchup =
    myFilled.length >= 11 && oppFilled.length >= 11
      ? evaluateUnifiedTacticalMatchup(
          {
            starters: myFilled.slice(0, 11),
            formation: my.formation,
            tactic: my.tactic,
            managerTraitId: my.managerTraitId,
            managerOvr: my.managerOvr,
            playerTactics: my.playerTactics,
          },
          {
            starters: oppFilled.slice(0, 11),
            formation: opp.formation,
            tactic: opp.tactic,
            managerTraitId: opp.managerTraitId,
            managerOvr: opp.managerOvr,
            playerTactics: opp.playerTactics,
          },
        )
      : null;

  const zoneMap = new Map(
    (matchup?.zones ?? []).map((z) => [z.id, clamp(z.delta / 18, -1, 1)]),
  );

  // Layer 1 + 2: Base tactic doctrine values
  let buildUpPatience = 0.56;
  let tempo = 1.0;
  let passLengthBias = 0.0;
  let defensiveLineOffset = ((fProf.lineHeight - 62) / 100) * 0.16;
  let pressTriggerRadius = 0.21 + ((fProf.pressTrapShape - 78) / 100) * 0.09;
  let pressersCount = 2;
  let attackWidthScale = 0.96 + ((fProf.flankWidth - 80) / 100) * 0.22;
  let defensiveCompactness = 0.94 - ((fProf.boxDefenseDensity - 78) / 100) * 0.14;
  let flankBias = clamp(0.45 + (fProf.flankWidth - 80) * 0.012, 0.22, 0.82);
  let centralBias = clamp(0.48 + (fProf.midfieldDensity - 80) * 0.012, 0.25, 0.85);
  let thirdManFreq = 0.44;
  let counterSprintUrgency = 0.45;
  let gkBuildupSupport = 0.35;
  let positionSwitching = 0.22;
  let lineDiscipline = 0.58;
  let starFocus = 0.30;
  let freshSubBoost = 0.35;
  let composure = 0.52 + ((my.managerOvr - 80) / 25) * 0.22;
  let setPieceFocus = 0.35;

  switch (my.tactic) {
    case 'possession':
      buildUpPatience = 0.86;
      tempo = 0.88;
      passLengthBias = -0.62;
      defensiveLineOffset += TACTIC_LINE_OFFSET.possession;
      pressTriggerRadius += 0.025;
      pressersCount = 2;
      attackWidthScale *= 1.03;
      defensiveCompactness *= 0.95;
      centralBias += 0.18;
      thirdManFreq = 0.76;
      counterSprintUrgency = 0.28;
      gkBuildupSupport = 0.82;
      lineDiscipline += 0.08;
      composure += 0.12;
      break;
    case 'gegenpressing':
      buildUpPatience = 0.30;
      tempo = 1.24;
      passLengthBias = 0.26;
      defensiveLineOffset += TACTIC_LINE_OFFSET.gegenpressing;
      pressTriggerRadius += 0.095;
      pressersCount = 3;
      attackWidthScale *= 0.95;
      defensiveCompactness *= 0.88;
      centralBias += 0.08;
      thirdManFreq = 0.58;
      counterSprintUrgency = 0.78;
      gkBuildupSupport = 0.62;
      break;
    case 'counter':
      buildUpPatience = 0.22;
      tempo = 1.18;
      passLengthBias = 0.76;
      defensiveLineOffset += TACTIC_LINE_OFFSET.counter;
      pressTriggerRadius -= 0.055;
      pressersCount = 1;
      attackWidthScale *= 0.94;
      defensiveCompactness *= 0.78;
      flankBias += 0.05;
      thirdManFreq = 0.42;
      counterSprintUrgency = 0.94;
      gkBuildupSupport = 0.14;
      lineDiscipline += 0.16;
      break;
    case 'wingplay':
      buildUpPatience = 0.54;
      tempo = 1.04;
      passLengthBias = 0.28;
      defensiveLineOffset += TACTIC_LINE_OFFSET.wingplay;
      pressTriggerRadius += 0.005;
      pressersCount = 2;
      attackWidthScale *= 1.14;
      defensiveCompactness *= 0.97;
      flankBias += 0.34;
      centralBias -= 0.08;
      thirdManFreq = 0.54;
      counterSprintUrgency = 0.58;
      gkBuildupSupport = 0.36;
      setPieceFocus += 0.14;
      break;
    case 'balanced':
    default:
      buildUpPatience = 0.58;
      tempo = 1.0;
      passLengthBias = 0.0;
      pressersCount = 2;
      thirdManFreq = 0.52;
      counterSprintUrgency = 0.50;
      gkBuildupSupport = 0.42;
      lineDiscipline += 0.06;
      break;
  }

  // Layer 3: Manager OVR coaching precision + ALL 14 Manager Traits (zero omissions!)
  const mgrOvrNorm = clamp((my.managerOvr - 72) / 26, 0, 1);
  thirdManFreq += mgrOvrNorm * 0.12;
  lineDiscipline += mgrOvrNorm * 0.14;
  composure += mgrOvrNorm * 0.12;

  const isSecondHalf = minute >= 45;
  switch (my.managerTraitId) {
    case 'tiki_taka':
      buildUpPatience += 0.16;
      passLengthBias -= 0.28;
      thirdManFreq += 0.22;
      centralBias += 0.14;
      gkBuildupSupport += 0.22;
      composure += 0.12;
      break;
    case 'gegenpress_guru':
      defensiveLineOffset += 0.042;
      pressTriggerRadius += 0.065;
      pressersCount = 3;
      tempo += 0.14;
      counterSprintUrgency += 0.18;
      break;
    case 'catenaccio':
      defensiveLineOffset -= 0.052;
      defensiveCompactness -= 0.12;
      lineDiscipline += 0.24;
      counterSprintUrgency += 0.24;
      passLengthBias += 0.26;
      buildUpPatience -= 0.12;
      break;
    case 'wing_bomber':
      attackWidthScale += 0.12;
      flankBias += 0.28;
      passLengthBias += 0.14;
      thirdManFreq += 0.10;
      break;
    case 'halftime_wizard':
      if (isSecondHalf) {
        const boost = my.halftimeAdjusted ? 1.0 : 0.55;
        const trailingBoost = scoreDiff < 0 ? 0.12 : 0;
        tempo += 0.16 * boost;
        thirdManFreq += 0.20 * boost;
        counterSprintUrgency += (0.16 + trailingBoost) * boost;
        defensiveLineOffset += (scoreDiff < 0 ? 0.038 : 0.012) * boost;
        composure += 0.14 * boost;
      } else {
        composure += 0.06;
        lineDiscipline += 0.06;
      }
      break;
    case 'big_game_hunter': {
      const bigActive = isBigMatch || oppAvgOvr >= 84;
      const mult = bigActive ? 1.0 : 0.4;
      composure += 0.24 * mult;
      lineDiscipline += 0.16 * mult;
      thirdManFreq += 0.14 * mult;
      counterSprintUrgency += 0.14 * mult;
      pressTriggerRadius += 0.03 * mult;
      break;
    }
    case 'set_piece_master':
      setPieceFocus += 0.42;
      flankBias += 0.14;
      lineDiscipline += 0.12;
      break;
    case 'underdog_killer': {
      const isUnderdog = oppAvgOvr >= myAvgOvr;
      const mult = isUnderdog ? 1.0 : 0.45;
      defensiveCompactness -= 0.10 * mult;
      lineDiscipline += 0.20 * mult;
      counterSprintUrgency += 0.30 * mult;
      passLengthBias += 0.20 * mult;
      break;
    }
    case 'total_football':
      positionSwitching += 0.58;
      thirdManFreq += 0.22;
      buildUpPatience += 0.08;
      centralBias += 0.10;
      flankBias += 0.08;
      break;
    case 'galactico_manager':
      starFocus += 0.55;
      composure += 0.14;
      tempo += 0.06;
      break;
    case 'direct_football':
      buildUpPatience -= 0.26;
      passLengthBias += 0.40;
      tempo += 0.18;
      counterSprintUrgency += 0.28;
      break;
    case 'defensive_architect':
      defensiveLineOffset -= 0.025;
      defensiveCompactness -= 0.11;
      lineDiscipline += 0.32;
      pressTriggerRadius += 0.02;
      composure += 0.10;
      break;
    case 'midfield_maestro':
      buildUpPatience += 0.14;
      centralBias += 0.26;
      thirdManFreq += 0.18;
      passLengthBias -= 0.18;
      composure += 0.12;
      break;
    case 'super_sub':
      freshSubBoost += 0.58;
      if (isSecondHalf) {
        tempo += 0.10;
        counterSprintUrgency += 0.12;
      }
      break;
    default:
      break;
  }

  // Layer 5: Team Chemistry & Live Score Urgency
  const chemNorm = clamp(myChem.total / 100, 0, 1);
  thirdManFreq += (chemNorm - 0.5) * 0.18;
  lineDiscipline += (chemNorm - 0.5) * 0.14;
  composure += (chemNorm - 0.5) * 0.14;

  // v12.60.0 team style (shift from the tactic's preset; zero on the preset) and the live focus
  const styleShift = resolveTeamStyleShift(my.tactic, my.teamStyle);
  const liveFocus = my.touchlineDirectives?.focus ?? null;
  const styleDelta = resolveTeamStyleDoctrineDelta(styleShift);
  const focusDelta = resolveLiveFocusDoctrineDelta(liveFocus);
  let pressersAdjust = 0;
  for (const dl of [styleDelta, focusDelta]) {
    passLengthBias += dl.passLengthBias;
    buildUpPatience += dl.buildUpPatience;
    tempo += dl.tempo;
    thirdManFreq += dl.thirdManFreq;
    gkBuildupSupport += dl.gkBuildupSupport;
    counterSprintUrgency += dl.counterSprintUrgency;
    attackWidthScale += dl.attackWidthScale;
    flankBias += dl.flankBias;
    centralBias += dl.centralBias;
    defensiveLineOffset += dl.defensiveLineOffset;
    pressTriggerRadius += dl.pressTriggerRadius;
    pressersAdjust += dl.pressers;
    positionSwitching += dl.positionSwitching;
    lineDiscipline += dl.lineDiscipline;
  }
  if (pressersAdjust !== 0) pressersCount = Math.round(pressersCount + pressersAdjust);

  // v10.3.0 Live Manager Touchline Directives (Tempo 3-step switch + 1v1 Man-Marking)
  const tempoMode = my.touchlineDirectives?.tempo ?? 'balanced';
  const manMark = my.touchlineDirectives?.manMark ?? null;
  let baseAttackUrgency = 0;
  let baseProtectUrgency = 0;
  if (tempoMode === 'park') {
    defensiveLineOffset -= 0.082;
    defensiveCompactness -= 0.12;
    pressTriggerRadius -= 0.05;
    pressersCount = Math.min(pressersCount, 1);
    buildUpPatience += 0.18;
    tempo -= 0.14;
    lineDiscipline += 0.1;
    baseProtectUrgency = 0.72;
  } else if (tempoMode === 'all_out') {
    defensiveLineOffset += 0.09;
    pressTriggerRadius += 0.095;
    pressersCount = 3;
    buildUpPatience -= 0.34;
    tempo += 0.24;
    passLengthBias += 0.3;
    counterSprintUrgency += 0.24;
    baseAttackUrgency = 0.74;
  }

  const baseDoctrine: TeamTacticalDoctrine = {
    formation: my.formation,
    tactic: my.tactic,
    managerTraitId: my.managerTraitId,
    managerOvr: my.managerOvr,
    teamChemistry: myChem.total,
    tacticalFit: matchup?.myProfile.tacticalFit ?? 80,
    buildUpPatience: clamp(buildUpPatience, 0.08, 0.98),
    tempo: clamp(tempo, 0.68, 1.55),
    passLengthBias: clamp(passLengthBias, -0.95, 0.98),
    defensiveLineOffset: clamp(defensiveLineOffset, -0.15, 0.16),
    pressTriggerRadius: clamp(pressTriggerRadius, 0.12, 0.44),
    pressersCount: Math.max(1, Math.min(3, pressersCount)),
    attackWidthScale: clamp(attackWidthScale, 0.78, 1.18),
    defensiveCompactness: clamp(defensiveCompactness, 0.74, 1.08),
    flankBias: clamp(flankBias, 0.18, 0.96),
    centralBias: clamp(centralBias, 0.20, 0.95),
    thirdManFreq: clamp(thirdManFreq, 0.18, 0.95),
    counterSprintUrgency: clamp(counterSprintUrgency, 0.18, 0.99),
    gkBuildupSupport: clamp(gkBuildupSupport, 0.08, 0.95),
    positionSwitching: clamp(positionSwitching, 0.10, 0.92),
    lineDiscipline: clamp(lineDiscipline, 0.30, 0.98),
    starFocus: clamp(starFocus, 0.15, 0.95),
    freshSubBoost: clamp(freshSubBoost, 0.20, 0.98),
    composure: clamp(composure, 0.25, 0.98),
    setPieceFocus: clamp(setPieceFocus, 0.20, 0.95),
    zoneMidEdge: zoneMap.get('midfield') ?? 0,
    zoneFlankEdge: zoneMap.get('flanks') ?? 0,
    zoneTransitionEdge: zoneMap.get('transition') ?? 0,
    zoneBoxEdge: zoneMap.get('box') ?? 0,
    zonePressEdge: zoneMap.get('pressing') ?? 0,
    attackUrgency: baseAttackUrgency,
    protectUrgency: baseProtectUrgency,
    cbBoxJoin: false,
    tempoMode,
    manMark,
    setPieceTakers: my.playerTactics?.setPieceTakers ?? null,
    styleShift,
    styleFreedom: resolveStyleFreedom(styleShift),
    styleRiskShift: resolveStyleRiskShift(styleShift, liveFocus),
    attackSideBias: resolveLiveFocusSideBias(liveFocus),
    behindFocus: resolveLiveFocusBehind(liveFocus),
    liveFocus,
    styleStaminaMult:
      resolveTeamStyleStaminaMult(styleShift) * resolveLiveFocusStaminaMult(liveFocus),
    encouragements: (my.touchlineDirectives?.encouragements ?? []).filter((r) => r.kind !== 'player'),
    encourageEfficiency: resolveEncouragementEfficiency(
      resolveManagerCommandProfile({ traitId: my.managerTraitId, staffCoachId: my.staffCoachId ?? null }),
    ),
  };

  if (!applyUrgency) {
    return baseDoctrine;
  }

  return applyGameStateUrgencyToDoctrine(
    baseDoctrine,
    computeGameStateUrgency({ minute, scoreDiff, isKnockoutDecider }),
  );
}

/**
 * Synthesizes PlayerAgentProfile for all 11 starters mapping:
 *  - Layer 4: ALL 14 Playstyles (zero omissions)
 *  - Layer 5: ALL 7 Field + 5 GK Sub-Attributes, Pair Chemistry Matrix, Live Stamina & Fresh-Sub Status.
 */
export function buildTeamAgentProfiles(
  team: PitchSimTeamInput,
  minute: number,
  oppTeam?: PitchSimTeamInput,
): PlayerAgentProfile[] {
  const formCfg = FORMATIONS[team.formation] ?? FORMATIONS['4-3-3'];
  const chem =
    team.chemistry ??
    calculateChemistry(
      team.formation,
      team.starters,
      team.tactic,
      team.managerTraitId,
      team.managerOvr,
    );

  // Build 11x11 symmetric pair synergy strength matrix (0..4 lines per adjacent link)
  const synergyMatrix: number[][] = Array.from({ length: 11 }, () =>
    Array.from({ length: 11 }, () => 0),
  );
  for (const link of chem.links) {
    if (
      link.fromIndex >= 0 &&
      link.fromIndex < 11 &&
      link.toIndex >= 0 &&
      link.toIndex < 11 &&
      link.score > 0
    ) {
      synergyMatrix[link.fromIndex][link.toIndex] = link.score;
      synergyMatrix[link.toIndex][link.fromIndex] = link.score;
    }
  }

  // v12.13.0 Evaluate player-centric individual roles & focal point once per team when active
  const roleByPlayerId = new Map<string, PlayerRoleId>();
  const focalPoint = team.playerTactics?.focalPoint ?? null;
  const matchupByPlayerId = new Map<
    string,
    { suitability: number; edge: number }
  >();
  let roleStaminaMap: Record<string, number> = {};

  if (hasActiveOnPitchTactics(team.playerTactics)) {
    for (const r of team.playerTactics?.individualRoles ?? []) {
      roleByPlayerId.set(r.playerId, r.roleId);
    }
    const myFilled = team.starters.filter((p): p is Player => p !== null);
    const oppFilled = (oppTeam?.starters ?? []).filter(
      (p): p is Player => p !== null,
    );
    const evalRes = evaluatePlayerRoleMatchups(
      {
        starters: myFilled,
        formation: team.formation,
        tactic: team.tactic,
        managerTraitId: team.managerTraitId,
        managerOvr: team.managerOvr,
        playerTactics: team.playerTactics,
      },
      {
        starters: oppFilled,
        formation: oppTeam?.formation ?? '4-3-3',
        tactic: oppTeam?.tactic ?? 'balanced',
        managerTraitId: oppTeam?.managerTraitId ?? null,
        managerOvr: oppTeam?.managerOvr ?? 78,
        playerTactics: oppTeam?.playerTactics ?? null,
      },
    );
    roleStaminaMap = evalRes.staminaMultByPlayerId;
    for (const [pid, info] of Object.entries(evalRes.roleEdgeByPlayerId)) {
      matchupByPlayerId.set(pid, {
        suitability: clamp(info.suitability, 0.25, 1.0),
        edge: clamp(info.edge, -1, 1),
      });
    }
  }

  return formCfg.slots.map((slot, slotIndex) => {
    const p = team.starters[slotIndex] ?? null;
    const playstyles: PlaystyleId[] = p?.playstyles ?? [];
    const ps = new Set<PlaystyleId>(playstyles);
    const attrs: PlayerAttributes = p
      ? getPlayerAttributes(p)
      : {
          sho: 75,
          pas: 75,
          cro: 75,
          dri: 75,
          aer: 75,
          def: 75,
          pac: slotIndex === 0 ? 58 : 75,
          phy: 75,
          gk: slotIndex === 0 ? { div: 78, han: 76, ref: 78, kic: 74, pos: 77 } : undefined,
        };
    const ovr = p?.ovr ?? 78;
    const staminaStat = getPlayerStaminaStat(p);
    const enteredAt = p ? (team.enteredAtMinute?.[p.id] ?? 0) : 0;
    const isFreshSub = enteredAt >= 45 && minute >= enteredAt && slotIndex !== 0;
    const mgrSynergy = p
      ? evaluateManagerPlayerSynergy(p, team.managerTraitId, team.managerOvr).isMatch
      : false;

    // Kinematics from PAC (speed) & DRI. v12.50 in metres: the top sprint (m/s, sim seconds); the profile
    // keeps it as the x-equivalent normalized pace / 1.1 (so `base * 1.1` is the top pace along the length).
    // v12.53: speed is its own attribute (PAC), strength / duels stay PHY — a big, strong, slow centre-back
    // and a light, quick winger now run as they do. pac 62 ~10.0, pac 75 ~11.2, pac 90 ~12.5, pac 96 ~13.1 m/s
    // (+0.7 line breaker / +0.5 classic winger). Keepers read their own PAC range (40..85 → 8.3-10.3).
    // Acceleration 8.4-13.2 m/s^2 (keeper 7.6-9.8), again x-equivalent normalized.
    const pac = resolveAttrPac(attrs);
    const pacNorm =
      slotIndex === 0 ? clamp((pac - 40) / 45, 0, 1) : clamp((pac - 55) / 42, 0, 1);
    const driNorm = clamp((attrs.dri - 55) / 44, 0, 1);
    // v12.54 a quicker broadcast tempo: pac 70 ~11.8, pac 90 ~13.8 m/s (keeper 8.8-10.9), push +12 %
    const topSprintMs =
      slotIndex === 0
        ? GK_TOP_SPRINT_BASE_MS + pacNorm * GK_TOP_SPRINT_PAC_MS
        : FIELD_TOP_SPRINT_BASE_MS +
          pacNorm * FIELD_TOP_SPRINT_PAC_MS +
          (ps.has('line_breaker') ? 0.7 : 0) +
          (ps.has('classic_winger') ? 0.5 : 0);
    const baseMaxSpeed = topSprintMs / (1.1 * 105);
    const accelMs =
      (slotIndex === 0
        ? 7.6 + pacNorm * 2.2
        : 8.4 + pacNorm * 3.6 + driNorm * 1.2) * PLAYER_ACCEL_TEMPO_MULT;
    const baseMaxAccel = accelMs / 105;
    const baseTurnRate = 4.6 + driNorm * 4.4; // rad/s

    // ALL 14 Playstyles explicitly mapped to distinct behavioral weights!
    const sub: SubPosition = slot.subPosition;
    const isWide = sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM';
    const isFb = sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB';

    let runBehindBias = clamp(
      (sub === 'ST' ? 0.50 : isWide ? 0.42 : 0.18) +
        (ps.has('line_breaker') ? 0.46 : 0) +
        (ps.has('poacher') ? 0.14 : 0) +
        (ps.has('classic_winger') ? 0.16 : 0) +
        (ps.has('complete_forward') ? 0.12 : 0) +
        (pac - 78) * 0.006,
      0.05,
      1.0,
    );
    let dropToLinkBias = clamp(
      (sub === 'CAM' || sub === 'CM' ? 0.52 : sub === 'CDM' ? 0.65 : 0.20) +
        (ps.has('deep_playmaker') ? 0.44 : 0) +
        (ps.has('playmaker_10') ? 0.36 : 0) +
        (ps.has('complete_forward') ? 0.34 : 0) +
        (ps.has('ball_playing_cb') ? 0.20 : 0) -
        (ps.has('poacher') ? 0.25 : 0) -
        (ps.has('line_breaker') ? 0.18 : 0),
      0.04,
      1.0,
    );
    let boxCrashBias = clamp(
      (sub === 'ST' ? 0.62 : sub === 'CAM' ? 0.38 : isWide ? 0.42 : 0.15) +
        (ps.has('poacher') ? 0.44 : 0) +
        (ps.has('complete_forward') ? 0.30 : 0) +
        (ps.has('box_to_box') ? 0.34 : 0) +
        (ps.has('inverted_winger') ? 0.22 : 0) +
        (attrs.aer - 78) * 0.005,
      0.05,
      1.0,
    );
    let cutInsideBias = clamp(
      (isWide ? 0.35 : 0.10) +
        (ps.has('inverted_winger') ? 0.55 : 0) +
        (ps.has('playmaker_10') ? 0.22 : 0) -
        (ps.has('classic_winger') ? 0.35 : 0),
      0.0,
      1.0,
    );
    let hugTouchlineBias = clamp(
      (isWide ? 0.38 : isFb ? 0.42 : 0.05) +
        (ps.has('classic_winger') ? 0.52 : 0) +
        (ps.has('attacking_wingback') ? 0.40 : 0) -
        (ps.has('inverted_winger') ? 0.30 : 0),
      0.0,
      1.0,
    );
    let overlapBias = clamp(
      (isFb ? 0.44 : 0.05) +
        (ps.has('attacking_wingback') ? 0.48 : 0) +
        (ps.has('box_to_box') ? 0.18 : 0) +
        (attrs.cro - 76) * 0.006,
      0.0,
      1.0,
    );
    let pressEagerness = clamp(
      (sub === 'CDM' || sub === 'CM' ? 0.46 : sub === 'ST' || isWide ? 0.38 : 0.28) +
        (ps.has('ball_winner') ? 0.44 : 0) +
        (ps.has('box_to_box') ? 0.34 : 0) +
        (ps.has('stopper_cb') ? 0.22 : 0) +
        (ps.has('line_breaker') ? 0.16 : 0) -
        (ps.has('poacher') ? 0.18 : 0) -
        (ps.has('deep_playmaker') ? 0.10 : 0),
      0.08,
      1.0,
    );
    let holdPositionBias = clamp(
      (sub === 'CB' ? 0.65 : sub === 'CDM' ? 0.52 : 0.22) +
        (ps.has('stopper_cb') ? 0.34 : 0) +
        (ps.has('shot_stopper') ? 0.42 : 0) +
        (ps.has('deep_playmaker') ? 0.20 : 0) -
        (ps.has('attacking_wingback') ? 0.28 : 0) -
        (ps.has('box_to_box') ? 0.22 : 0),
      0.05,
      1.0,
    );
    let longSwitchBias = clamp(
      0.20 +
        (attrs.pas - 75) * 0.011 +
        (attrs.cro - 75) * 0.008 +
        (ps.has('deep_playmaker') ? 0.38 : 0) +
        (ps.has('ball_playing_cb') ? 0.30 : 0) +
        (ps.has('playmaker_10') ? 0.20 : 0) +
        (ps.has('attacking_wingback') ? 0.16 : 0),
      0.05,
      1.0,
    );
    let dribbleBias = clamp(
      0.16 +
        (attrs.dri - 75) * 0.014 +
        (ps.has('inverted_winger') ? 0.34 : 0) +
        (ps.has('classic_winger') ? 0.28 : 0) +
        (ps.has('playmaker_10') ? 0.22 : 0) +
        (ps.has('ball_playing_cb') ? 0.16 : 0) -
        (ps.has('stopper_cb') ? 0.18 : 0),
      0.04,
      1.0,
    );
    let shootBias = clamp(
      0.18 +
        (attrs.sho - 75) * 0.015 +
        (ps.has('poacher') ? 0.32 : 0) +
        (ps.has('complete_forward') ? 0.26 : 0) +
        (ps.has('inverted_winger') ? 0.24 : 0) +
        (ps.has('line_breaker') ? 0.20 : 0),
      0.04,
      1.0,
    );
    let sweeperGkBias = clamp(
      (slotIndex === 0 ? 0.35 : 0) +
        (ps.has('sweeper_keeper') ? 0.52 : 0) -
        (ps.has('shot_stopper') ? 0.28 : 0) +
        ((attrs.gk?.kic ?? 74) - 75) * 0.012,
      0.04,
      0.98,
    );

    // v12.13.0 Apply player-centric individual role & focal point overrides
    const assignedRole: PlayerRoleId | null = p ? (roleByPlayerId.get(p.id) ?? null) : null;
    // v12.84.0 the attacking core keeps `isFocalPoint` / `focalMode`; a defensive core is its own field
    const holdsCoreAxis = Boolean(p && focalPoint && focalPoint.playerId === p.id);
    const coreAxisMode: DefensiveFocalPointMode | null =
      holdsCoreAxis && focalPoint && isDefensiveFocalMode(focalPoint.mode) ? focalPoint.mode : null;
    const isFocalPoint = holdsCoreAxis && coreAxisMode === null;
    const focalMode: FocalPointMode | null = isFocalPoint ? (focalPoint?.mode ?? null) : null;
    const matchupInfo = p ? matchupByPlayerId.get(p.id) : undefined;
    const roleSuitability = matchupInfo?.suitability ?? 0.78;
    const roleMatchupEdge = matchupInfo?.edge ?? 0;
    const roleStaminaMult =
      (p ? roleStaminaMap[p.id] : undefined) ??
      (assignedRole ? PLAYER_ROLE_DEFINITIONS[assignedRole].staminaMult : 1.0);
    // v12.41.0 keeper roles: the sweeper reads the space behind the line, the shot stopper his line
    if (assignedRole === 'sweeper_keeper') sweeperGkBias = Math.max(sweeperGkBias, 0.82);
    else if (assignedRole === 'line_shot_stopper') sweeperGkBias = Math.min(sweeperGkBias, 0.06);

    let ballMagnetBias = 0;
    let carrierHoldMult = 1.0;
    let returnPassBias = 0;
    let crossBias = 0;

    // Suitability scales positive behavioral expression (low suitability still attempts the role,
    // so press-steal / turnover risks apply genuinely, while crisp execution scales with suitability)
    const suitScale = clamp(0.62 + roleSuitability * 0.45, 0.72, 1.08);

    switch (assignedRole) {
      case 'sweeper_keeper':
        // quick short restart to the first build-up man
        returnPassBias += 0.32 * suitScale;
        carrierHoldMult = 0.92;
        longSwitchBias = clamp(longSwitchBias - 0.2, 0.05, 1.0);
        break;
      case 'line_shot_stopper':
        // safety first: the long clearance over the press
        longSwitchBias = clamp(longSwitchBias + 0.3 * suitScale, 0.05, 1.0);
        break;
      case 'regista':
        dropToLinkBias = Math.max(dropToLinkBias, 0.92);
        ballMagnetBias += 0.64 * suitScale;
        carrierHoldMult = clamp(1.32 + (roleSuitability - 0.5) * 0.26, 1.24, 1.46);
        returnPassBias += 0.74 * suitScale;
        longSwitchBias = clamp(longSwitchBias + 0.36 * suitScale, 0.05, 1.0);
        holdPositionBias = clamp(holdPositionBias + 0.18, 0.05, 1.0);
        break;
      case 'ball_winner_anchor':
        holdPositionBias = clamp(holdPositionBias + 0.36, 0.05, 1.0);
        pressEagerness = clamp(pressEagerness + 0.32 * suitScale, 0.08, 1.0);
        dropToLinkBias = clamp(dropToLinkBias + 0.14, 0.04, 1.0);
        boxCrashBias = clamp(boxCrashBias - 0.28, 0.05, 1.0);
        break;
      case 'mezzala':
        boxCrashBias = clamp(boxCrashBias + 0.34 * suitScale, 0.05, 1.0);
        runBehindBias = clamp(runBehindBias + 0.28 * suitScale, 0.05, 1.0);
        dribbleBias = clamp(dribbleBias + 0.16 * suitScale, 0.04, 1.0);
        ballMagnetBias += 0.22 * suitScale;
        break;
      case 'free_roam_10':
        dropToLinkBias = clamp(dropToLinkBias + 0.28 * suitScale, 0.04, 1.0);
        ballMagnetBias += 0.48 * suitScale;
        returnPassBias += 0.36 * suitScale;
        dribbleBias = clamp(dribbleBias + 0.24 * suitScale, 0.04, 1.0);
        carrierHoldMult = clamp(1.16 + (roleSuitability - 0.5) * 0.20, 1.06, 1.28);
        break;
      case 'overlapping_wb':
        overlapBias = Math.max(overlapBias, 0.92);
        hugTouchlineBias = Math.max(hugTouchlineBias, 0.88);
        crossBias += 0.68 * suitScale;
        holdPositionBias = clamp(holdPositionBias - 0.24, 0.05, 1.0);
        ballMagnetBias += 0.24 * suitScale;
        break;
      case 'inverted_fb':
        overlapBias = clamp(overlapBias - 0.34, 0.0, 1.0);
        hugTouchlineBias = clamp(hugTouchlineBias - 0.36, 0.0, 1.0);
        dropToLinkBias = clamp(dropToLinkBias + 0.30 * suitScale, 0.04, 1.0);
        holdPositionBias = clamp(holdPositionBias + 0.18, 0.05, 1.0);
        ballMagnetBias += 0.24 * suitScale;
        break;
      case 'ball_playing_cb':
        longSwitchBias = clamp(longSwitchBias + 0.32 * suitScale, 0.05, 1.0);
        dropToLinkBias = clamp(dropToLinkBias + 0.18, 0.04, 1.0);
        ballMagnetBias += 0.20 * suitScale;
        carrierHoldMult = clamp(1.12 + (roleSuitability - 0.5) * 0.16, 1.04, 1.22);
        break;
      case 'covering_stopper':
        holdPositionBias = clamp(holdPositionBias + 0.40, 0.05, 1.0);
        pressEagerness = clamp(pressEagerness + 0.18, 0.08, 1.0);
        dribbleBias = clamp(dribbleBias - 0.18, 0.04, 1.0);
        break;
      case 'touchline_winger':
        hugTouchlineBias = Math.max(hugTouchlineBias, 0.92);
        cutInsideBias = clamp(cutInsideBias - 0.42, 0.0, 1.0);
        crossBias += 0.62 * suitScale;
        dribbleBias = clamp(dribbleBias + 0.22 * suitScale, 0.04, 1.0);
        ballMagnetBias += 0.26 * suitScale;
        break;
      case 'inside_forward':
        cutInsideBias = Math.max(cutInsideBias, 0.88);
        hugTouchlineBias = clamp(hugTouchlineBias - 0.38, 0.0, 1.0);
        boxCrashBias = clamp(boxCrashBias + 0.28 * suitScale, 0.05, 1.0);
        shootBias = clamp(shootBias + 0.26 * suitScale, 0.04, 1.0);
        dribbleBias = clamp(dribbleBias + 0.18 * suitScale, 0.04, 1.0);
        break;
      case 'target_man':
        boxCrashBias = Math.max(boxCrashBias, 0.88);
        carrierHoldMult = clamp(1.26 + (roleSuitability - 0.5) * 0.22, 1.16, 1.38);
        returnPassBias += 0.40 * suitScale;
        ballMagnetBias += 0.34 * suitScale;
        runBehindBias = clamp(runBehindBias - 0.16, 0.05, 1.0);
        break;
      case 'line_breaker_st':
        runBehindBias = Math.max(runBehindBias, 0.94);
        boxCrashBias = clamp(boxCrashBias + 0.22 * suitScale, 0.05, 1.0);
        shootBias = clamp(shootBias + 0.18 * suitScale, 0.04, 1.0);
        dropToLinkBias = clamp(dropToLinkBias - 0.26, 0.04, 1.0);
        break;
      // v12.54.0
      case 'false_nine':
        // drops off the centre-backs into the pocket, links and slips the runners in
        dropToLinkBias = Math.max(dropToLinkBias, 0.9);
        ballMagnetBias += 0.42 * suitScale;
        returnPassBias += 0.5 * suitScale;
        runBehindBias = clamp(runBehindBias - 0.3, 0.05, 1.0);
        boxCrashBias = clamp(boxCrashBias - 0.12, 0.05, 1.0);
        carrierHoldMult = clamp(1.14 + (roleSuitability - 0.5) * 0.18, 1.06, 1.26);
        break;
      case 'box_to_box':
        // both boxes: the late run into the box and the press after the loss
        boxCrashBias = clamp(boxCrashBias + 0.3 * suitScale, 0.05, 1.0);
        pressEagerness = clamp(pressEagerness + 0.24 * suitScale, 0.08, 1.0);
        runBehindBias = clamp(runBehindBias + 0.12 * suitScale, 0.05, 1.0);
        holdPositionBias = clamp(holdPositionBias - 0.1, 0.05, 1.0);
        break;
      case 'shadow_striker':
        // arrives late from behind the striker: box crash, run beyond, shoots
        boxCrashBias = Math.max(boxCrashBias, 0.86);
        runBehindBias = clamp(runBehindBias + 0.3 * suitScale, 0.05, 1.0);
        shootBias = clamp(shootBias + 0.24 * suitScale, 0.04, 1.0);
        dropToLinkBias = clamp(dropToLinkBias - 0.2, 0.04, 1.0);
        pressEagerness = clamp(pressEagerness - 0.08, 0.08, 1.0);
        break;
      case 'tuck_in_fb':
        // a third centre-back in possession: no overlap, holds the line
        overlapBias = clamp(overlapBias - 0.5, 0.0, 1.0);
        hugTouchlineBias = clamp(hugTouchlineBias - 0.3, 0.0, 1.0);
        holdPositionBias = clamp(holdPositionBias + 0.34, 0.05, 1.0);
        dribbleBias = clamp(dribbleBias - 0.12, 0.04, 1.0);
        break;
      default:
        break;
    }

    if (isFocalPoint && focalMode) {
      if (focalMode === 'finish') {
        ballMagnetBias += 0.36;
        shootBias = clamp(shootBias + 0.24, 0.04, 1.0);
        boxCrashBias = clamp(boxCrashBias + 0.20, 0.05, 1.0);
        runBehindBias = clamp(runBehindBias + 0.14, 0.05, 1.0);
      } else if (focalMode === 'playmaking') {
        ballMagnetBias += 0.52;
        returnPassBias += 0.34;
        carrierHoldMult = Math.max(carrierHoldMult, 1.24);
        longSwitchBias = clamp(longSwitchBias + 0.18, 0.05, 1.0);
      } else if (focalMode === 'iso_crack') {
        ballMagnetBias += 0.44;
        dribbleBias = clamp(dribbleBias + 0.32, 0.04, 1.0);
        cutInsideBias = clamp(cutInsideBias + 0.16, 0.0, 1.0);
        carrierHoldMult = Math.max(carrierHoldMult, 1.20);
      }
    }

    const profileOut: PlayerAgentProfile = {
      slotIndex,
      playerId: p?.id ?? `slot-${slotIndex}`,
      name: p?.name ?? slot.label,
      subPosition: sub,
      position: slot.position,
      ovr,
      attrs,
      playstyles,
      staminaStat,
      enteredAtMinute: enteredAt,
      isFreshSub,
      isStar: Boolean(p?.isLegend || ovr >= 87),
      managerSynergy: mgrSynergy,
      synergyWithSlot: synergyMatrix[slotIndex],
      baseMaxSpeed,
      baseMaxAccel,
      baseTurnRate,
      runBehindBias,
      dropToLinkBias,
      boxCrashBias,
      cutInsideBias,
      hugTouchlineBias,
      overlapBias,
      pressEagerness,
      holdPositionBias,
      longSwitchBias,
      dribbleBias,
      shootBias,
      sweeperGkBias,
      assignedRole,
      roleSuitability,
      isFocalPoint,
      focalMode,
      coreAxisMode,
      ballMagnetBias: clamp(ballMagnetBias, 0, 1.0),
      carrierHoldMult: clamp(carrierHoldMult, 0.85, 1.5),
      returnPassBias: clamp(returnPassBias, 0, 1.0),
      crossBias: clamp(crossBias, 0, 1.0),
      roleMatchupEdge,
      roleStaminaMult,
      // v12.33: body height tier (curated appearance data) for aerial duels / headers
      heightTier: p ? resolvePlayerAppearance(p).height : 'M',
    };
    // v12.39 decision sockets (IQ / composure), resolved once per kick-off
    const ageYears = typeof p?.age === 'number' ? p.age : undefined;
    const socketBase = {
      attrs,
      ovr,
      subPosition: sub,
      playstyles,
      isStar: Boolean(p?.isLegend || ovr >= 87),
      ageYears,
    };
    return {
      ...profileOut,
      ageYears,
      footballIq: resolveAgentFootballIq(socketBase),
      composure: resolveAgentComposure(socketBase),
    };
  });
}

// ============================================================================
// v12.39 Decision sockets: Football IQ & Composure (separate from pas / vision)
// ============================================================================

type DecisionSocketProfile = Pick<
  PlayerAgentProfile,
  'attrs' | 'ovr' | 'subPosition' | 'playstyles' | 'isStar'
> &
  Partial<Pick<PlayerAgentProfile, 'footballIq' | 'composure' | 'ageYears'>>;

/** Optional extra attribute keys (`dec` / `men` / `composure`) read when a save carries them. */
function readFutureAttr(attrs: PlayerAttributes, keys: readonly string[]): number | null {
  const bag = attrs as unknown as Record<string, unknown>;
  for (const k of keys) {
    const v = bag[k];
    if (typeof v === 'number' && Number.isFinite(v)) return clamp(v, 40, 99);
  }
  return null;
}

/** v12.40.0: the `iq` attribute (판단·침착) when present on the profile's attributes. */
export function readProfileIqAttr(attrs: PlayerAttributes): number | null {
  return typeof attrs.iq === 'number' && Number.isFinite(attrs.iq) ? clamp(attrs.iq, 40, 99) : null;
}

/** Position-weighted "reading of the game" blend (CB = defending/positioning heavy, small pas share). */
function positionalReadAttr(sub: SubPosition, a: PlayerAttributes): number {
  switch (sub) {
    case 'GK':
      return a.gk ? a.gk.pos * 0.6 + a.gk.han * 0.2 + a.gk.kic * 0.2 : a.def;
    case 'CB':
      return a.def * 0.6 + a.phy * 0.13 + a.aer * 0.12 + a.pas * 0.15;
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      return a.def * 0.4 + a.pas * 0.22 + a.dri * 0.18 + a.phy * 0.2;
    case 'CDM':
      return a.def * 0.42 + a.pas * 0.33 + a.phy * 0.13 + a.dri * 0.12;
    case 'CM':
      return a.pas * 0.42 + a.def * 0.2 + a.dri * 0.22 + a.phy * 0.16;
    case 'CAM':
      return a.pas * 0.48 + a.dri * 0.32 + a.sho * 0.2;
    case 'LM':
    case 'RM':
    case 'LW':
    case 'RW':
      return a.dri * 0.4 + a.pas * 0.3 + a.sho * 0.2 + a.phy * 0.1;
    case 'ST':
    default:
      return a.sho * 0.5 + a.dri * 0.2 + a.aer * 0.15 + a.pas * 0.15;
  }
}

const IQ_PLAYSTYLE_BONUS: Partial<Record<PlaystyleId, number>> = {
  deep_playmaker: 4,
  playmaker_10: 4,
  ball_playing_cb: 3,
  complete_forward: 3,
  box_to_box: 1.5,
  sweeper_keeper: 2,
};

/**
 * Football IQ socket (40..99): decision quality, self-calibration of risk, 2-move lookahead and
 * (v12.40.0) the relational off-ball intelligence of `pitchRelationalSpatialAi`.
 * Order: the kick-off cached `profile.footballIq` (itself resolved from `attrs.iq`) → `attrs.iq`
 * (the 8th attribute, 판단·침착) → a legacy `dec` key → derived from OVR, the position-weighted reading
 * blend, playstyles and age (only for hand-built test profiles without `iq`).
 */
export function resolveAgentFootballIq(profile: DecisionSocketProfile): number {
  if (typeof profile.footballIq === 'number') return clamp(profile.footballIq, 40, 99);
  const attrIq = readProfileIqAttr(profile.attrs);
  if (attrIq !== null) return attrIq;
  const future = readFutureAttr(profile.attrs, ['dec']);
  if (future !== null) return future;
  let iq = profile.ovr * 0.55 + positionalReadAttr(profile.subPosition, profile.attrs) * 0.45;
  for (const ps of profile.playstyles) iq += IQ_PLAYSTYLE_BONUS[ps] ?? 0;
  const age = profile.ageYears;
  if (typeof age === 'number') {
    if (age >= 30) iq += Math.min(5, (age - 29) * 1.2);
    else if (age < 21) iq -= (21 - age) * 1.2;
  }
  return Math.round(clamp(iq, 40, 99));
}

/**
 * Composure socket (40..99): resistance to tunnel vision and pressure / clutch execution errors.
 * v12.40.0: the base reads `attrs.iq` (판단·침착) first — `0.62 × IQ + 0.38 × (OVR · touch · body blend)`
 * plus a small star bonus; a legacy `men` / `composure` key still wins when present.
 * `live` folds in current fatigue, the team's doctrine composure (manager / chemistry / morale / momentum)
 * and big-match nerves (high IQ / stars steady themselves, low IQ wobbles) without touching the base.
 */
export function resolveAgentComposure(
  profile: DecisionSocketProfile,
  live?: { staminaPct?: number; teamComposure?: number; bigMatch?: boolean },
): number {
  let base: number;
  if (typeof profile.composure === 'number') {
    base = clamp(profile.composure, 40, 99);
  } else {
    const future = readFutureAttr(profile.attrs, ['men', 'composure']);
    if (future !== null) {
      base = future;
    } else {
      const a = profile.attrs;
      const bodyTouch =
        profile.ovr * 0.5 + a.dri * 0.18 + a.phy * 0.12 + a.def * 0.1 + a.sho * 0.1;
      const attrIq = readProfileIqAttr(a);
      if (attrIq !== null) {
        base = attrIq * 0.62 + bodyTouch * 0.38 + (profile.isStar ? 2 : 0);
      } else {
        base = bodyTouch + (profile.isStar ? 3 : 0);
        const age = profile.ageYears;
        if (typeof age === 'number') {
          if (age >= 29) base += Math.min(4, (age - 28) * 0.9);
          else if (age < 21) base -= (21 - age) * 1.1;
        }
      }
      base = Math.round(clamp(base, 40, 99));
    }
  }
  if (!live) return base;
  let v = base;
  if (typeof live.staminaPct === 'number' && live.staminaPct < 60) {
    v -= (60 - live.staminaPct) * 0.22;
  }
  if (typeof live.teamComposure === 'number') {
    v += (live.teamComposure - 0.6) * 12;
  }
  if (live.bigMatch) {
    const iqRef = readProfileIqAttr(profile.attrs) ?? base;
    v += profile.isStar || iqRef >= 85 ? 1.5 : iqRef < 65 ? -2.5 : -1;
  }
  return clamp(v, 40, 99);
}

/** v12.60.0 average of a side's style / focus stamina multiplier over an agent's minutes. */
export function resolveAverageStyleStaminaMult(
  leg: { sum: number; minutes: number; startMult: number } | undefined,
  enteredAtMinute: number,
  simStartMinute: number,
  currentMult: number,
): number {
  if (!leg) return currentMult;
  if (enteredAtMinute >= simStartMinute) {
    // came on inside this sim: read the sim's own average (the per-minute history is not kept)
    return leg.minutes > 0 ? leg.sum / leg.minutes : currentMult;
  }
  const before = Math.max(0, simStartMinute - enteredAtMinute);
  const total = before + leg.minutes;
  return total > 0 ? (before * leg.startMult + leg.sum) / total : currentMult;
}

/**
 * Computes current stamina percentage for a single agent at a given match minute.
 */
export function computeAgentLiveStamina(
  profile: PlayerAgentProfile,
  doctrine: TeamTacticalDoctrine,
  minute: number,
  /** v12.60.0 average style / focus stamina multiplier over his minutes (default: the doctrine's now) */
  avgStyleStaminaMult?: number,
): number {
  const minsPlayed = Math.max(0, minute - profile.enteredAtMinute);
  const isManMarking = Boolean(
    doctrine.manMark && doctrine.manMark.markerPlayerId === profile.playerId,
  );
  return computePlayerStaminaPct({
    staminaStat: profile.staminaStat,
    subPosition: profile.subPosition,
    tactic: doctrine.tactic,
    minutesPlayed: minsPlayed,
    managerTraitId: doctrine.managerTraitId,
    tempoMode: doctrine.tempoMode ?? 'balanced',
    isManMarking,
    roleStaminaMult: profile.roleStaminaMult,
    // v12.60.0 the style's legs (tempo / block) and the live focus (press / hold), averaged per minute
    teamStyleStaminaMult: avgStyleStaminaMult ?? doctrine.styleStaminaMult ?? 1,
  });
}

/** v12.41.0 keeper role depth bands (pitch-length fraction off the own goal line). */
export const SWEEPER_KEEPER_DEPTH_MIN = 0.14;
export const SWEEPER_KEEPER_DEPTH_MAX = 0.2;
export const LINE_KEEPER_DEPTH_MIN = 0.04;
export const LINE_KEEPER_DEPTH_MAX = 0.08;

/**
 * Layer 1 + 2 + 3 + 4 Unified 3-Phase Formation Anchor Calculator.
 * Transforms every one of the 9 formations dynamically across:
 *  - buildup (in-possession own half / deep progression)
 *  - progression (in-possession midfield / final third)
 *  - defend (out-of-possession structured block)
 *  - transition_attack (0..3.5s after recovery — explosive vertical runs)
 *  - transition_defend (0..3.5s after turnover — counterpress vs sprint recovery)
 */
export function computeDynamicFormationTarget(params: {
  slotIndex: number;
  base: SimVec2;
  isHome: boolean;
  mode: FormationPhaseMode;
  ball: SimVec2;
  doctrine: TeamTacticalDoctrine;
  profile: PlayerAgentProfile;
  territorialShiftX: number;
  simTime: number;
}): SimVec2 {
  const {
    slotIndex,
    base,
    isHome,
    mode,
    ball,
    doctrine,
    profile,
    territorialShiftX,
    simTime,
  } = params;

  const dir = isHome ? 1 : -1;
  const sub = profile.subPosition;
  const isTopFlank = base.y < 0.36;
  const isBotFlank = base.y > 0.64;
  const sideSign = isTopFlank ? -1 : isBotFlank ? 1 : 0;

  // Goalkeeper (slot 0)
  if (slotIndex === 0) {
    const ballAdvance = isHome ? Math.max(0, ball.x - 0.38) : Math.max(0, 0.62 - ball.x);
    let gx = isHome ? 0.048 : 0.952;
    const sweepStep =
      (mode === 'buildup' || mode === 'progression'
        ? doctrine.gkBuildupSupport * 0.055 + profile.sweeperGkBias * 0.04
        : profile.sweeperGkBias * 0.048 + Math.max(0, doctrine.defensiveLineOffset) * 0.35) *
      (0.45 + ballAdvance * 0.9);
    gx += dir * sweepStep;
    const gy = clamp(0.5 + (ball.y - 0.5) * 0.24, 0.36, 0.64);
    // v12.41.0 keeper roles: fixed depth bands off the goal line (advance with the ball)
    const keeperRole = profile.assignedRole;
    if (keeperRole === 'sweeper_keeper' || keeperRole === 'line_shot_stopper') {
      const adv01 = clamp(ballAdvance / 0.45, 0, 1);
      const inPossession =
        mode === 'buildup' || mode === 'progression' || mode === 'transition_attack';
      const depth =
        keeperRole === 'sweeper_keeper'
          ? inPossession
            ? SWEEPER_KEEPER_DEPTH_MIN + adv01 * (SWEEPER_KEEPER_DEPTH_MAX - SWEEPER_KEEPER_DEPTH_MIN)
            : 0.07 + adv01 * 0.09
          : LINE_KEEPER_DEPTH_MIN + adv01 * (LINE_KEEPER_DEPTH_MAX - LINE_KEEPER_DEPTH_MIN);
      return { x: isHome ? depth : 1 - depth, y: gy };
    }
    return {
      x: isHome ? clamp(gx, 0.038, 0.18) : clamp(gx, 0.82, 0.962),
      y: gy,
    };
  }

  const isCB = sub === 'CB';
  const isFB = sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB';
  const isCDM = sub === 'CDM';
  const isCM = sub === 'CM';
  const isCAM = sub === 'CAM';
  const isWinger = sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM';
  const isST = sub === 'ST';

  const isInPoss = mode === 'buildup' || mode === 'progression' || mode === 'transition_attack';
  const lineFactor = isST || isWinger ? 1.05 : isCAM || isCM ? 0.95 : isCDM ? 0.86 : 0.72;

  // Ball-coupled team block shift (smooth, cohesive unit movement)
  const ballShiftX = (ball.x - 0.5) * (isInPoss ? 0.40 : 0.44) * lineFactor;
  const ballShiftY =
    (ball.y - 0.5) * (isInPoss ? (isWinger || isFB ? 0.075 : 0.16) : 0.24);

  let x = base.x + ballShiftX + clamp(territorialShiftX * 0.45 * lineFactor, -0.05, 0.05);
  let y = 0.5 + (base.y - 0.5) * (isInPoss ? doctrine.attackWidthScale : doctrine.defensiveCompactness) + ballShiftY;

  // Defensive line height / pressing line doctrine (v12.39: in possession a deep line no longer
  // shackles the block - only a high line still pushes it up; the team block envelope sets the lines)
  const lineOffset = isInPoss ? Math.max(0, doctrine.defensiveLineOffset) : doctrine.defensiveLineOffset;
  x += dir * lineOffset * (isCB || isFB || isCDM ? 1.1 : 0.75);
  const preRoleX = x;

  // ── Formation-Specific 3-Phase Structural Geometry (ALL 9 FORMATIONS) ──
  const form = doctrine.formation;
  if (isInPoss) {
    const isDeep = mode === 'buildup';
    const isTrans = mode === 'transition_attack';

    if (form === '4-3-3') {
      if (isCB) {
        y += (base.y < 0.5 ? -0.045 : 0.045); // CBs split wide in buildup
        x += dir * (isDeep ? -0.02 : 0.04);
      } else if (isCDM) {
        x += dir * (isDeep ? -0.045 : 0.015); // Single pivot drops between CBs
      } else if (isCM) {
        x += dir * (isDeep ? 0.01 : 0.07); // Dual 8s push into half-spaces
        y += sideSign * -0.03;
      } else if (isFB) {
        x += dir * (isDeep ? 0.025 : 0.085);
      } else if (isWinger) {
        x += dir * (isTrans ? 0.11 : 0.055);
      } else if (isST) {
        x += dir * (isTrans ? 0.10 : isDeep ? -0.015 : 0.06);
      }
    } else if (form === '4-4-2') {
      if (isCB) x += dir * (isDeep ? -0.02 : 0.025);
      else if (isFB) x += dir * (isDeep ? 0.02 : 0.075);
      else if (isWinger) {
        x += dir * (isDeep ? 0.03 : 0.085);
        y += sideSign * 0.035;
      } else if (isCM) {
        // Stagger the 2 CMs vertically to create passing angles (one holds, one steps)
        x += dir * (slotIndex === 6 ? -0.015 : 0.045);
      } else if (isST) {
        // Stagger twin strikers (one drops to link, one pins backline)
        x += dir * (slotIndex === 9 ? (isTrans ? 0.09 : -0.025) : 0.075);
      }
    } else if (form === '4-4-2-diamond') {
      if (isFB) {
        // Fullbacks supply sole touchline width
        x += dir * (isDeep ? 0.04 : 0.11);
        y += sideSign * 0.065;
      } else if (isCDM) {
        x += dir * -0.03;
      } else if (isCM) {
        x += dir * 0.035;
        y += (0.5 - y) * 0.16; // Narrow central diamond
      } else if (isCAM) {
        x += dir * 0.045; // Tip of diamond behind twin strikers
      } else if (isST) {
        x += dir * (isTrans ? 0.10 : 0.065);
        y += sideSign * 0.035; // Split channels for CAM through-balls
      }
    } else if (form === '4-2-3-1') {
      if (isCDM) {
        // Double pivot: ball-side steps slightly higher, far-side anchors rest defense
        const nearBall = Math.abs(base.y - ball.y) < 0.25;
        x += dir * (isDeep ? -0.03 : nearBall ? 0.025 : -0.01);
      } else if (isCAM) {
        x += dir * 0.04;
        y += (ball.y - y) * 0.18; // 10 drifts to ball-side half-space pocket
      } else if (isFB) {
        x += dir * (isDeep ? 0.02 : 0.08);
      } else if (isWinger) {
        x += dir * (isTrans ? 0.10 : 0.055);
      } else if (isST) {
        x += dir * (isTrans ? 0.10 : 0.06);
      }
    } else if (form === '3-5-2') {
      if (isCB) {
        x += dir * (slotIndex === 2 ? -0.025 : 0.015); // Wide CBs step into half-space
        y += sideSign * 0.035;
      } else if (isFB) {
        x += dir * (isDeep ? 0.04 : 0.12); // Wingbacks surge high
        y += sideSign * 0.045;
      } else if (isCDM || isCM) {
        x += dir * (isCDM ? -0.015 : 0.045);
      } else if (isCAM) {
        x += dir * 0.05;
      } else if (isST) {
        x += dir * (slotIndex === 9 ? 0.03 : 0.085);
      }
    } else if (form === '3-5-2-dm') {
      if (isCB) x += dir * -0.02;
      else if (isCDM) x += dir * (isDeep ? -0.03 : -0.005); // Rock-solid 3+2 rest defense
      else if (isFB) {
        x += dir * (isTrans ? 0.11 : isDeep ? 0.03 : 0.095);
        y += sideSign * 0.045;
      } else if (isCAM) x += dir * 0.055;
      else if (isST) x += dir * (isTrans ? 0.11 : 0.065);
    } else if (form === '3-4-3') {
      if (isCB) {
        x += dir * (slotIndex === 2 ? -0.015 : 0.03);
        y += sideSign * 0.03;
      } else if (isFB) {
        x += dir * (isDeep ? 0.04 : 0.105);
        y += sideSign * 0.05;
      } else if (isCM) {
        x += dir * (isDeep ? -0.02 : 0.03);
      } else if (isWinger) {
        x += dir * 0.06;
        y += -sideSign * 0.07; // Wingers tuck into half-space as wingbacks overlap!
      } else if (isST) {
        x += dir * 0.065;
      }
    } else if (form === '3-4-2-1') {
      if (isCB) x += dir * (slotIndex === 2 ? -0.015 : 0.025);
      else if (isFB) {
        x += dir * (isDeep ? 0.04 : 0.105);
        y += sideSign * 0.055;
      } else if (isCM) {
        x += dir * (isDeep ? -0.02 : 0.025);
      } else if (isCAM) {
        // Dual 10s form box midfield with the 2 CMs in half-spaces
        x += dir * (isDeep ? 0.015 : 0.06);
        y += -sideSign * 0.02;
      } else if (isST) {
        x += dir * 0.075;
      }
    } else if (form === '3-3-3-1') {
      if (isCB) x += dir * 0.045;
      else if (isCDM) x += dir * 0.01;
      else if (isFB) {
        x += dir * (isDeep ? 0.035 : 0.085);
        y += sideSign * 0.04;
      } else if (isCAM) {
        x += dir * (isDeep ? 0.025 : 0.075);
      } else if (isST) {
        x += dir * 0.085;
      }
    } else if (form === '3-2-4-1') {
      // Guardiola/W-M box midfield: 3 CB + 2 CDM rest-defense, 2 CAM half-spaces, pure touchline wingers
      if (isCB) x += dir * (slotIndex === 2 ? -0.01 : 0.025);
      else if (isCDM) x += dir * (isDeep ? -0.015 : 0.02);
      else if (isWinger) {
        x += dir * (isDeep ? 0.035 : 0.08);
        y += sideSign * 0.05;
      } else if (isCAM) {
        x += dir * (isDeep ? 0.02 : 0.065);
        y += -sideSign * 0.02;
      } else if (isST) {
        x += dir * 0.075;
      }
    }

    // Tactic-specific in-possession refinements
    if (doctrine.tactic === 'possession' && isFB && profile.overlapBias < 0.72) {
      // Inverted fullbacks tuck inside in possession unless they are specialist attacking wingbacks
      y += -sideSign * 0.095;
      x += dir * 0.025;
    } else if (doctrine.tactic === 'wingplay' && isFB) {
      x += dir * 0.05;
      y += sideSign * 0.04;
    } else if (mode === 'transition_attack' && (isST || isWinger || isCAM)) {
      x += dir * (0.065 + doctrine.counterSprintUrgency * 0.065);
    }

    // Layer 4: Individual Playstyle Off-Ball Modifiers (ALL 12 outfield playstyles!)
    if (profile.hugTouchlineBias > 0.65 && (isWinger || isFB)) {
      y += sideSign * 0.055;
    }
    if (profile.cutInsideBias > 0.60 && isWinger) {
      y += -sideSign * 0.085;
      x += dir * 0.025;
    }
    if (profile.overlapBias > 0.72 && isFB) {
      x += dir * (isDeep ? 0.02 : 0.075);
      y += sideSign * 0.04;
    }
    const hasDeepMidRole =
      profile.assignedRole === 'regista' ||
      profile.assignedRole === 'ball_winner_anchor';
    if (!hasDeepMidRole && profile.dropToLinkBias > 0.70 && (isST || isCAM || isCDM)) {
      x += -dir * (isDeep ? 0.05 : 0.025);
    }
    if (profile.runBehindBias > 0.72 && (isST || isWinger)) {
      x += dir * (isDeep ? 0.03 : 0.065);
    }
    if (profile.boxCrashBias > 0.68 && (isCM || isST || (isWinger && profile.cutInsideBias > 0.55)) && !isDeep) {
      x += dir * 0.055;
      y += (0.5 - y) * 0.22;
    }
    if (!hasDeepMidRole && profile.holdPositionBias > 0.78 && (isCB || isCDM)) {
      x += -dir * 0.03;
    }

    // Layer 6 (v12.13.0): Explicit 12-Role In-Possession Spatial Geometry
    if (profile.assignedRole) {
      switch (profile.assignedRole) {
        case 'regista':
          // Deep-lying playmaker anchors central pocket ahead of CBs without dropping into own box
          x += -dir * (isDeep ? 0.030 : 0.014);
          y += (0.5 - y) * 0.36 + (ball.y - 0.5) * 0.14;
          break;
        case 'ball_winner_anchor':
          // Rest-defense anchor holds central screening position behind ball
          x += -dir * (isDeep ? 0.028 : 0.026);
          y += (0.5 - y) * 0.38;
          break;
        case 'mezzala':
          // Half-space 8 attacks the wide channel between opp FB and CB
          x += dir * (isDeep ? 0.025 : 0.095);
          y += (sideSign !== 0 ? sideSign : y < 0.5 ? -1 : 1) * 0.045;
          break;
        case 'free_roam_10':
          // Free-roam 10 floats into ball-side half-space pocket between lines
          x += dir * (isDeep ? 0.015 : 0.042);
          y += (ball.y - y) * 0.30;
          break;
        case 'overlapping_wb':
          // Overlapping wingback surges past winger along outer touchline (x += dir * 0.145 in progression)
          x += dir * (isDeep ? 0.090 : 0.145);
          y += (sideSign !== 0 ? sideSign : base.y < 0.5 ? -1 : 1) * 0.068;
          break;
        case 'inverted_fb':
          // Inverted fullback steps inside into central pivot half-space during buildup/progression
          x += dir * (isDeep ? 0.015 : 0.035);
          y += -(sideSign !== 0 ? sideSign : base.y < 0.5 ? -1 : 1) * 0.135;
          break;
        case 'ball_playing_cb':
          // Ball-playing CB steps slightly higher into buildup line to open passing angles
          x += dir * (isDeep ? 0.032 : 0.046);
          break;
        case 'covering_stopper':
          // Covering stopper stays deeper as safety sweeper behind high line / overlapping WBs
          x += -dir * 0.048;
          y += (0.5 - y) * 0.22;
          break;
        case 'touchline_winger':
          // Pure touchline winger pins opposing FB wide to stretch pitch width
          x += dir * (isDeep ? 0.025 : 0.055);
          y += (sideSign !== 0 ? sideSign : base.y < 0.5 ? -1 : 1) * 0.082;
          break;
        case 'inside_forward':
          // Inside forward cuts sharply into central half-space / box channel, vacating outer lane
          x += dir * (isDeep ? 0.02 : 0.062);
          y += -(sideSign !== 0 ? sideSign : base.y < 0.5 ? -1 : 1) * 0.112;
          break;
        case 'target_man':
          // Target man pins central CBs on edge of box / penalty spot as aerial & wall anchor
          x += dir * (isDeep ? 0.015 : 0.072);
          y += (0.5 - y) * 0.45;
          break;
        case 'line_breaker_st':
          // Line-breaker pushes relentlessly onto shoulder of opponent backline
          x += dir * (isDeep ? 0.048 : 0.105);
          break;
        // v12.54.0
        case 'false_nine':
          // False nine drops off the centre-backs into the pocket in front of them
          x += -dir * (isDeep ? 0.06 : 0.085);
          y += (0.5 - y) * 0.4 + (ball.y - 0.5) * 0.12;
          break;
        case 'box_to_box':
          // Box-to-box gets up with the play and arrives at the edge of the box
          x += dir * (isDeep ? 0.02 : 0.07);
          y += (ball.y - y) * 0.12;
          break;
        case 'shadow_striker':
          // Shadow striker runs beyond the striker into the box channel
          x += dir * (isDeep ? 0.03 : 0.09);
          y += (0.5 - y) * 0.3;
          break;
        case 'tuck_in_fb':
          // Tuck-in full-back narrows next to the centre-backs to make a back three
          x += -dir * (isDeep ? 0.035 : 0.05);
          y += (0.5 - y) * 0.32;
          break;
      }
    }

    if (isCDM || hasDeepMidRole) {
      const backwardShift = (preRoleX - x) * dir;
      if (backwardShift > 0.075) {
        x = preRoleX - dir * 0.075;
      }
    }

    // Layer 6b (v12.28.0): Juego de Posición 5-Lane Spatial Partitioning
    if (isInPoss) {
      const laneSide = sideSign !== 0 ? sideSign : base.y < 0.48 ? -1 : base.y > 0.52 ? 1 : 0;
      const isInvertedWinger =
        profile.cutInsideBias > 0.62 || profile.assignedRole === 'inside_forward';
      const isInvertedFb =
        isFB &&
        profile.assignedRole !== 'tuck_in_fb' &&
        ((doctrine.tactic === 'possession' && profile.overlapBias < 0.72) ||
          profile.assignedRole === 'inverted_fb');

      if (isWinger && !isInvertedWinger && laneSide !== 0) {
        // v12.41.0: a touchline winger holds the outermost lane (y < 0.10 / y > 0.90)
        const hugLine = profile.assignedRole === 'touchline_winger';
        y =
          laneSide < 0
            ? hugLine
              ? clamp(Math.min(y, 0.095), 0.05, 0.095)
              : clamp(Math.min(y, 0.135), 0.06, 0.14)
            : hugLine
              ? clamp(Math.max(y, 0.905), 0.905, 0.95)
              : clamp(Math.max(y, 0.865), 0.86, 0.94);
      } else if (isCM || isCAM || (isWinger && isInvertedWinger) || isInvertedFb) {
        if (Math.abs(base.y - 0.5) >= 0.04) {
          const hsSign = laneSide !== 0 ? laneSide : base.y < 0.5 ? -1 : 1;
          y = hsSign < 0 ? clamp(y, 0.26, 0.35) : clamp(y, 0.65, 0.74);
        } else {
          // Central solo CAM (#10) or single central CM hovers in central pocket / slight ball-side half-space
          y = clamp(y, 0.36, 0.64);
        }
      } else if (isST || isCDM) {
        if (Math.abs(base.y - 0.5) <= 0.09) {
          y = clamp(y, 0.44, 0.56);
        } else if (base.y < 0.5) {
          y = clamp(y, 0.34, 0.46);
        } else {
          y = clamp(y, 0.54, 0.66);
        }
      } else if (isFB && laneSide !== 0) {
        // v12.54.0 a tuck-in full-back holds the lane beside the centre-backs (a back three)
        const fbMin = profile.assignedRole === 'overlapping_wb' ? 0.08 : profile.assignedRole === 'tuck_in_fb' ? 0.2 : 0.10;
        const fbMax = profile.assignedRole === 'overlapping_wb' ? 0.20 : profile.assignedRole === 'tuck_in_fb' ? 0.3 : 0.24;
        y = laneSide < 0 ? clamp(y, fbMin, fbMax) : clamp(y, 1 - fbMax, 1 - fbMin);
      }
    }

    // Total Football fluid positional interchange
    if (doctrine.positionSwitching > 0.45 && !isCB) {
      x += dir * Math.sin(simTime * 0.75 + slotIndex * 1.4) * 0.032 * doctrine.positionSwitching;
      y += Math.cos(simTime * 0.65 + slotIndex * 1.1) * 0.055 * doctrine.positionSwitching;
    }

    // Late-game trailing urgency: push team block forward & crash the box!
    if (doctrine.attackUrgency > 0.15) {
      const urg = doctrine.attackUrgency;
      if (isST || isWinger || isCAM) {
        x += dir * (0.04 + 0.06 * urg);
        if (!isDeep && (isWinger || isCAM)) {
          y += (0.5 - y) * 0.18 * urg;
        }
      } else if (isCM || isFB) {
        x += dir * (0.045 + 0.075 * urg);
        if (isCM && !isDeep && urg >= 0.6) {
          y += (0.5 - y) * 0.28 * urg;
        }
      } else if (isCDM) {
        x += dir * (0.035 + 0.055 * urg);
      } else if (isCB) {
        x += dir * (0.03 + 0.05 * urg);
      }
      // 85'+ 1-goal deficit power play: send 1 CB (slot 2) & CMs into opponent penalty box
      if (doctrine.cbBoxJoin && !isDeep) {
        if (isCB && slotIndex === 2) {
          x = isHome ? Math.max(x, 0.85) : Math.min(x, 0.15);
          y = 0.46;
        } else if (isCM) {
          x += dir * 0.06;
          y += (0.5 - y) * 0.25;
        }
      }
    }
  } else {
    // ── Out-of-Possession Defensive Block & Recovery Transition ──
    const isTransDef = mode === 'transition_defend';

    if (form === '3-5-2' || form === '3-5-2-dm' || form === '3-4-3' || form === '3-4-2-1') {
      // 3-back formations morph into compact 5-back defensive blocks
      if (isFB) {
        x += -dir * 0.085;
        y += sideSign * 0.015;
      } else if (isWinger || isCAM) {
        x += -dir * 0.065;
      }
    } else if (form === '3-2-4-1') {
      // Morphs into compact 3-2-4-1 / 5-4-1 mid-block as wingers track back & box shields center
      if (isWinger) {
        x += -dir * 0.095;
        y += sideSign * 0.02;
      } else if (isCDM) {
        x += -dir * 0.025;
        y += (0.5 - y) * 0.12;
      } else if (isCAM) {
        x += -dir * 0.05;
      }
    } else if (form === '4-3-3') {
      // Morphs into 4-5-1 / 4-1-4-1 defensive block
      if (isWinger) x += -dir * 0.095;
      else if (isCM) x += -dir * 0.04;
    } else if (form === '4-2-3-1') {
      // Morphs into compact 4-4-2 / 4-2-3-1 mid-block
      if (isWinger) x += -dir * 0.065;
      else if (isCAM) x += dir * 0.02;
    } else if (form === '4-4-2-diamond') {
      if (isCM || isCDM) y += (0.5 - y) * 0.18;
    } else if (form === '3-3-3-1') {
      // Ultra-high man-oriented press shape
      if (!isCB) x += dir * 0.04;
    }

    // Counter-attacking striker stays poised as outlet near halfway
    if (isST && doctrine.tactic === 'counter') {
      x += dir * 0.055;
    } else {
      x += -dir * (isTransDef ? 0.04 : 0.025);
    }

    // Layer 6 (v12.13.0): Out-of-Possession Role Tradeoffs & Rest Defense
    if (profile.assignedRole) {
      if (profile.assignedRole === 'overlapping_wb' && isTransDef) {
        // Caught high up the flank immediately after turnover -> authentic rear-space recovery lag
        x += dir * 0.075;
      } else if (
        (profile.assignedRole === 'free_roam_10' ||
          profile.assignedRole === 'inside_forward' ||
          profile.assignedRole === 'line_breaker_st' ||
          profile.assignedRole === 'shadow_striker') &&
        isTransDef
      ) {
        // Attack-oriented roles recover slower on defensive transition
        x += dir * 0.045;
      } else if (
        profile.assignedRole === 'ball_winner_anchor' ||
        profile.assignedRole === 'covering_stopper'
      ) {
        // Deep protective shield drops faster to plug central & rear-flank transitions
        x += -dir * 0.042;
        y += (0.5 - y) * 0.25;
      } else if (profile.assignedRole === 'inverted_fb' && isTransDef) {
        // Tucked inside: shields central transition lanes first
        y += (0.5 - y) * 0.20;
      }
    }

    // Late-game trailing: high urgent press block; Late-game leading: compact protective block
    if (doctrine.attackUrgency > 0.25) {
      x += dir * (0.045 + 0.065 * doctrine.attackUrgency);
    } else if (doctrine.protectUrgency > 0.25) {
      x -= dir * (0.03 + 0.05 * doctrine.protectUrgency);
    }

    // Defensive compactness pulls far-side players toward ball corridor
    y += (0.5 - y) * (1 - doctrine.defensiveCompactness) * 0.45;
  }

  // v12.60 live flank focus: in possession the midfield and front drift into the chosen flank
  // (overload) and its full-back / winger push on; the far winger keeps the width for the switch
  const sideBias = doctrine.attackSideBias ?? 0;
  if (isInPoss && sideBias !== 0) {
    const farSide = sideSign !== 0 && sideSign !== Math.sign(sideBias);
    const drift = isCB ? 0.012 : farSide ? 0.01 : isFB || isWinger ? 0.028 : 0.06;
    y += sideBias * drift;
    if (!farSide && (isFB || isWinger)) x += dir * 0.022;
  }

  return {
    x: clamp(x, 0.06, 0.94),
    y: clamp(y, 0.06, 0.94),
  };
}

// ============================================================================
// v12.39 Team block architecture: one envelope for the whole side, then line invariants
// ============================================================================

export type TeamBlockLine =
  | 'goalkeeper'
  | 'backline'
  | 'midfield_pivot'
  | 'midfield_attack'
  | 'frontline';

export interface TeamBlockEnvelope {
  /** Depth of the ball from this side's own goal line (0 = own goal, 1 = opponent goal). */
  ballOwnDepth: number;
  inPossession: boolean;
  backDepth: number;
  pivotDepth: number;
  attackMidDepth: number;
  frontDepth: number;
  /** Backline -> frontline depth, kept inside [spanMin, spanMax]. */
  blockSpan: number;
  spanMin: number;
  spanMax: number;
  /** Minimum pivot gap over the backline (0.10; 0.075 with the ball in the own box). */
  pivotGapMin: number;
  /** Out of possession the side engages (presses) once the ball is at or below this own depth. */
  engagementDepth: number;
}

/** Defending band: high (gegenpressing), mid (possession / balanced / wingplay), low (counter / catenaccio). */
export function resolveTeamBlockBand(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId'>,
): 'high' | 'mid' | 'low' {
  if (doctrine.tactic === 'gegenpressing') return 'high';
  if (doctrine.tactic === 'counter' || doctrine.managerTraitId === 'catenaccio') return 'low';
  return 'mid';
}

/** Engagement (press) line: gegen 0.78, possession / balanced / wingplay 0.56-0.64, counter 0.48. */
export function resolveEngagementDepth(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId' | 'attackUrgency' | 'protectUrgency'> &
    Partial<Pick<TeamTacticalDoctrine, 'styleShift' | 'liveFocus'>>,
): number {
  let e: number;
  switch (doctrine.tactic) {
    case 'gegenpressing':
      e = 0.78;
      break;
    case 'counter':
      e = 0.48;
      break;
    case 'possession':
      e = 0.64;
      break;
    case 'wingplay':
      e = 0.58;
      break;
    default:
      e = 0.6;
  }
  if (doctrine.managerTraitId === 'catenaccio') e = Math.min(e, 0.5);
  e += doctrine.attackUrgency * 0.12 - doctrine.protectUrgency * 0.06;
  // v12.60 line / press style and a live press focus move the engagement line (continuous)
  e += resolveStyleEngagementLift(doctrine.styleShift, doctrine.liveFocus);
  return clamp(e, 0.42, 0.86);
}

function smooth01(v: number, a: number, b: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpN(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * The side's block for the current ball depth, possession and tactic. Out of possession with the
 * ball at own depth >= 0.65 the backline holds high (gegen 0.40-0.46, mid 0.34-0.41, low 0.28-0.34) and
 * the midfield sits 0.13-0.18 above it; only with the ball at <= 0.24 does the backline drop to
 * 0.14-0.19, the midfield 0.10-0.14 ahead of it (Zone 14, 0.25-0.32). In possession the backline
 * climbs to 0.36-0.46 with the ball in the attacking half (no defensive-line shackle).
 */
/**
 * v12.51 how fast a receiver moves the ball on. `tempo` is the side's verticality (a counter side
 * plays forward fast); a possession side is patient going forward yet circulates the ball quickly,
 * one or two touches (v12.50 used tempo alone, so possession held it longest and passed least).
 */
export function resolveCirculationTempo(doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'tempo'>): number {
  return doctrine.tempo * (doctrine.tactic === 'possession' ? POSSESSION_CIRCULATION_MULT : 1);
}
export const POSSESSION_CIRCULATION_MULT = 1.3;

/** v12.51 a deep block's backline with the ball at its own byline (~9.5 m from goal). */
export const LOW_BLOCK_BYLINE_BACK = 0.09;
/** v12.51 in possession the backline is lifted onto the envelope from this ball depth (the own third's edge). */
export const IN_POSSESSION_LINE_LIFT_MIN_BALL_DEPTH = 0.3;
/** v12.51 ... and no back-four man stays more than this below the envelope's back depth. */
export const IN_POSSESSION_BACK_FLOOR_SLACK = 0.07;
/** v12.51 in possession the backline never trails its own ball by more than this (~40 m). */
export const IN_POSSESSION_MAX_LINE_TRAIL = 0.38;
/** v12.51 in possession the pivot stays at least this far ahead of the lifted backline (~10.5 m). */
export const IN_POSSESSION_MIN_PIVOT_GAP = 0.1;

export function resolveTeamBlockEnvelope(params: {
  ballOwnDepth: number;
  inPossession: boolean;
  doctrine: Pick<
    TeamTacticalDoctrine,
    'tactic' | 'managerTraitId' | 'attackUrgency' | 'protectUrgency'
  > &
    Partial<Pick<TeamTacticalDoctrine, 'styleShift' | 'liveFocus'>>;
  /** Opponent just played it backwards / sideways under pressure: the block steps up 3-6m. */
  stepUp?: boolean;
}): TeamBlockEnvelope {
  const { ballOwnDepth: b, inPossession, doctrine } = params;
  const band = resolveTeamBlockBand(doctrine);
  const urg = doctrine.attackUrgency;
  const prot = doctrine.protectUrgency;
  let back: number;
  let pivot: number;
  let attackMid: number;
  let front: number;
  let spanMin: number;
  let spanMax: number;
  if (!inPossession) {
    const s = clamp((b - 0.65) / 0.25, 0, 1);
    const hiBack = band === 'high' ? lerpN(0.4, 0.46, s) : band === 'mid' ? lerpN(0.34, 0.41, s) : lerpN(0.28, 0.34, s);
    const hiPivot = band === 'high' ? lerpN(0.55, 0.64, s) : band === 'mid' ? lerpN(0.48, 0.56, s) : lerpN(0.41, 0.48, s);
    const hiFront = band === 'low' ? lerpN(0.54, 0.62, s) : hiPivot + (band === 'high' ? 0.15 : 0.13);
    // v12.51 a deep block defends its box: ~16 m out with the ball wide at the edge of the final third,
    // ~10 m (inside the box) with it at the byline (v12.50 held 15-19 m, so nobody could attack a cross)
    const loBack = lerpN(LOW_BLOCK_BYLINE_BACK, 0.17, clamp((b - 0.06) / 0.18, 0, 1));
    const loPivot = clamp(loBack + 0.12, 0.25, 0.32);
    const loFront = loPivot + 0.16;
    const t = smooth01(b, 0.24, 0.65);
    back = lerpN(loBack, hiBack, t);
    pivot = lerpN(loPivot, hiPivot, t);
    front = lerpN(loFront, hiFront, t);
    attackMid = Math.min(front - 0.03, pivot + 0.09);
    spanMin = 0.26;
    spanMax = 0.38;
  } else {
    // v12.51 the line pushes up behind its own ball much sooner: with the ball on the halfway line a
    // mid block's backline is already ~40 m out (v12.50 sat ~30 m and was deeper on the ball than off
    // it), and it never trails the ball by more than ~40 m (no 50 m hole between the lines)
    const t = smooth01(b, 0.16, 0.52);
    const hiBack = band === 'high' ? 0.47 : band === 'mid' ? 0.44 : 0.38;
    const deep = clamp((b - 0.62) / 0.25, 0, 1) * 0.03;
    back = Math.max(lerpN(0.19, hiBack, t) + deep * t, Math.min(hiBack, b - IN_POSSESSION_MAX_LINE_TRAIL));
    // only the backline climbs sooner: midfield and front keep the v12.50 shape, so the side gets
    // shorter instead of carrying its forwards onto the opponents' last line, where nobody can run in
    // behind (lifting the whole block cut through balls from ~1.6 to ~0.4 a half; this keeps ~0.75)
    const ts = smooth01(b, 0.2, 0.62);
    const shapeBack = lerpN(0.18, band === 'high' ? 0.44 : band === 'mid' ? 0.41 : 0.37, ts) + deep * ts;
    pivot = Math.max(shapeBack + lerpN(0.13, 0.17, ts), back + IN_POSSESSION_MIN_PIVOT_GAP);
    attackMid = pivot + lerpN(0.1, 0.13, ts);
    front = attackMid + lerpN(0.1, 0.09, ts);
    spanMin = 0.32;
    spanMax = 0.44;
  }
  // Late chase pushes the whole block up, a late lead drops it a little
  const shift =
    urg * 0.05 -
    prot * 0.04 +
    (params.stepUp && !inPossession ? 0.04 : 0) +
    // v12.60 line / press style + live press / hold focus lift the whole block (continuous)
    resolveStyleLineLift(doctrine.styleShift, doctrine.liveFocus, inPossession);
  // a deep block may drop inside its box at the byline (v12.50 floored every line at 12.6 m)
  back = clamp(back + shift, inPossession ? 0.12 : LOW_BLOCK_BYLINE_BACK, 0.5);
  pivot += shift;
  attackMid += shift;
  front += shift;
  const span = clamp(front - back, spanMin, spanMax);
  front = back + span;
  return {
    ballOwnDepth: b,
    inPossession,
    backDepth: back,
    pivotDepth: pivot,
    attackMidDepth: Math.min(attackMid, front),
    frontDepth: front,
    blockSpan: span,
    spanMin,
    spanMax,
    pivotGapMin: b < 0.22 ? 0.075 : 0.1,
    engagementDepth: resolveEngagementDepth(doctrine),
  };
}

export function classifyTeamBlockLine(
  sub: SubPosition,
  inPossession: boolean,
  hasCdm: boolean,
): TeamBlockLine {
  switch (sub) {
    case 'GK':
      return 'goalkeeper';
    case 'CB':
    case 'LB':
    case 'RB':
      return 'backline';
    case 'LWB':
    case 'RWB':
      return inPossession ? 'midfield_attack' : 'backline';
    case 'CDM':
      return 'midfield_pivot';
    case 'CM':
      return hasCdm ? 'midfield_attack' : 'midfield_pivot';
    case 'LM':
    case 'RM':
      return hasCdm || inPossession ? 'midfield_attack' : 'midfield_pivot';
    case 'CAM':
      return 'midfield_attack';
    default:
      return 'frontline';
  }
}

/** Minimum lateral gap between two men of the same line (no stacking in one lane). */
export const TEAM_BLOCK_MIN_LATERAL_GAP = 0.08;
/** No midfielder inside the own box once the ball is beyond this own depth. */
export const TEAM_BLOCK_MID_OWN_BOX_DEPTH = 0.22;

/**
 * Applies the envelope to the 11 formation anchors (in place on a copy) and enforces the line
 * invariants: backline at the envelope depth, pivot >= back + gap, attacking midfield >= pivot + 0.07,
 * frontline inside the span, no midfielder in the own box while the ball is beyond own depth 0.34,
 * at least 0.08 between neighbours of one line.
 */
export function applyTeamBlockEnvelope(params: {
  anchors: SimVec2[];
  profiles: readonly Pick<PlayerAgentProfile, 'subPosition'>[];
  isHome: boolean;
  envelope: TeamBlockEnvelope;
  /** 0..1 how hard the group means are pulled onto the envelope (1 = exactly). */
  strength?: number;
}): { anchors: SimVec2[]; lines: TeamBlockLine[] } {
  const { profiles, isHome, envelope: env } = params;
  const k = clamp(params.strength ?? 1, 0, 1);
  const depth = (x: number) => (isHome ? x : 1 - x);
  const toX = (d: number) => (isHome ? d : 1 - d);
  const out = params.anchors.map((a) => ({ x: a.x, y: a.y }));
  const hasCdm = profiles.some((p) => p.subPosition === 'CDM');
  const lines = profiles.map((p) => classifyTeamBlockLine(p.subPosition, env.inPossession, hasCdm));
  const idxOf = (line: TeamBlockLine) => {
    const r: number[] = [];
    for (let i = 0; i < lines.length; i += 1) if (lines[i] === line) r.push(i);
    return r;
  };
  const meanDepth = (ids: number[]) =>
    ids.length === 0 ? 0 : ids.reduce((s, i) => s + depth(out[i].x), 0) / ids.length;
  const shiftGroup = (ids: number[], target: number, w: number) => {
    if (ids.length === 0) return;
    const delta = (target - meanDepth(ids)) * w;
    for (const i of ids) out[i].x = toX(depth(out[i].x) + delta);
  };
  const setMin = (i: number, d: number) => {
    if (depth(out[i].x) < d) out[i].x = toX(d);
  };
  const setMax = (i: number, d: number) => {
    if (depth(out[i].x) > d) out[i].x = toX(d);
  };

  const backIds = idxOf('backline');
  const cbIds = backIds.filter((i) => profiles[i].subPosition === 'CB');
  const pivotIds = idxOf('midfield_pivot');
  const atkIds = idxOf('midfield_attack');
  const frontIds = idxOf('frontline');

  // 1) Backline
  if (env.inPossession) {
    // In possession the backline climbs with the ball (no defensive-line shackle), never above it
    // v12.51 from the ball leaving the own third (was 0.45, and only 60% of the way), so the back four
    // stand ~40 m out with the ball on the halfway line instead of at the edge of their own box
    if (env.ballOwnDepth >= IN_POSSESSION_LINE_LIFT_MIN_BALL_DEPTH) {
      const cbs = cbIds.length > 0 ? cbIds : backIds;
      if (meanDepth(cbs) < env.backDepth) shiftGroup(cbs, env.backDepth, k * 0.85);
      for (const i of backIds) setMin(i, env.backDepth - IN_POSSESSION_BACK_FLOOR_SLACK);
    }
  } else {
    shiftGroup(backIds, env.backDepth, k * 0.75);
    // The centre-backs set the line height: a back three / five (wing-backs dropped in) never drags
    // them more than 0.02 under the envelope's back depth (a back four keeps its own line)
    if (cbIds.length >= 3 && meanDepth(cbIds) < env.backDepth - 0.02) {
      shiftGroup(cbIds, env.backDepth - 0.02, k);
    }
  }
  const backRef = cbIds.length > 0 ? meanDepth(cbIds) : backIds.length > 0 ? meanDepth(backIds) : env.backDepth;

  // 2) Pivot
  if (!env.inPossession) shiftGroup(pivotIds, env.pivotDepth, k * 0.3);
  for (const i of pivotIds) {
    setMin(i, backRef + env.pivotGapMin);
    if (env.inPossession && env.ballOwnDepth >= 0.62) setMin(i, env.pivotDepth - 0.1);
  }
  const pivotRef = pivotIds.length > 0 ? meanDepth(pivotIds) : backRef + env.pivotGapMin;

  // 3) Attacking midfield
  if (!env.inPossession) shiftGroup(atkIds, env.attackMidDepth, k * 0.25);
  for (const i of atkIds) {
    setMin(i, pivotRef + 0.07);
    if (env.inPossession && env.ballOwnDepth >= 0.62) setMin(i, env.attackMidDepth - 0.1);
  }

  // 4) Frontline inside the span
  if (!env.inPossession) shiftGroup(frontIds, env.frontDepth, k * 0.2);
  if (!env.inPossession) {
    for (const i of frontIds) {
      setMax(i, backRef + env.spanMax);
      setMin(i, backRef + env.spanMin * 0.85);
    }
  }

  // 5) No midfielder in the own box once the ball is away from it
  if (env.ballOwnDepth > 0.34) {
    for (const i of [...pivotIds, ...atkIds]) setMin(i, TEAM_BLOCK_MID_OWN_BOX_DEPTH);
  }
  // Pivot >= back + gap again after the clamps (a line never folds onto the one behind)
  for (const i of pivotIds) setMin(i, backRef + env.pivotGapMin);
  for (const i of atkIds) setMin(i, pivotRef + 0.07);

  // 6) Lateral spacing inside each line
  for (const ids of env.inPossession ? [] : [backIds, pivotIds, atkIds, frontIds]) {
    if (ids.length < 2) continue;
    for (let pass = 0; pass < 2; pass += 1) {
      const sorted = [...ids].sort((a, b) => out[a].y - out[b].y);
      for (let j = 1; j < sorted.length; j += 1) {
        const lo = out[sorted[j - 1]];
        const hi = out[sorted[j]];
        const gap = hi.y - lo.y;
        if (gap < TEAM_BLOCK_MIN_LATERAL_GAP) {
          const push = (TEAM_BLOCK_MIN_LATERAL_GAP - gap) * 0.5;
          lo.y = clamp(lo.y - push, 0.06, 0.94);
          hi.y = clamp(hi.y + push, 0.06, 0.94);
        }
      }
    }
  }
  for (let i = 0; i < out.length; i += 1) {
    if (lines[i] === 'goalkeeper') {
      out[i] = { x: params.anchors[i].x, y: params.anchors[i].y };
      continue;
    }
    out[i].x = clamp(out[i].x, 0.06, 0.94);
  }
  return { anchors: out, lines };
}

/**
 * v12.42 counter-press window of the side that just lost the ball: a gegenpressing side hunts it for
 * 3s, a possession side 2.2s, balanced / wing play 1.6s, a counter side 0.9s before dropping off.
 */
export const COUNTER_PRESS_WINDOW_SEC = {
  gegenpressing: 3.0,
  possession: 2.2,
  balanced: 1.6,
  wingplay: 1.6,
  counter: 0.9,
} as const;
/**
 * v12.79 a side that hunts the ball in its counter-press window (steal bonus, a step quicker to it):
 * gegenpressing (tactic or trait), or any tactic under the "win it straight back" order (transition +1).
 */
export function isCounterPressHunter(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId'> & Partial<Pick<TeamTacticalDoctrine, 'styleShift'>>,
): boolean {
  return (
    doctrine.tactic === 'gegenpressing' ||
    doctrine.managerTraitId === 'gegenpress_guru' ||
    (doctrine.styleShift?.transition ?? 0) > 0
  );
}

export function resolveCounterPressWindowSec(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId'> &
    Partial<Pick<TeamTacticalDoctrine, 'styleShift'>>,
): number {
  const base =
    doctrine.tactic === 'gegenpressing' || doctrine.managerTraitId === 'gegenpress_guru'
      ? COUNTER_PRESS_WINDOW_SEC.gegenpressing
      : COUNTER_PRESS_WINDOW_SEC[doctrine.tactic] ?? COUNTER_PRESS_WINDOW_SEC.balanced;
  // v12.78 the transition order moves the window (counter-press it back longer / regroup at once)
  return resolveStyleCounterPressWindowSec(base, doctrine.styleShift);
}

/** v12.39 a counter side (or very high counter-sprint urgency) keeps the 3-wave counter open 4.5s. */
export const COUNTER_TRANSITION_SEC = 4.5;
export const DEFAULT_TRANSITION_SEC = 3.2;
export function resolveTransitionWindowSec(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'counterSprintUrgency'>,
): number {
  return doctrine.tactic === 'counter' || doctrine.counterSprintUrgency >= 0.72
    ? COUNTER_TRANSITION_SEC
    : DEFAULT_TRANSITION_SEC;
}
