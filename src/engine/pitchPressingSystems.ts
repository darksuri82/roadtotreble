/**
 * v12.46.0 two pressing systems, read live off the pitch.
 *
 * System A, man-to-man (gegenpressing, a gegenpress-guru bench, an all-out chase): every outfielder
 * but one takes a man (min-cost matching on where they stand), the spare centre-back sweeps. A ball won
 * up there is a vertical counter at once. When their man on the ball gets past our front line the
 * press is broken: the forwards delay him from behind (no tackle, no sprint home), the second and third
 * lines sprint back into the mid-block. A marker whose legs have gone (stamina < 55%) loses his man.
 *
 * System B, zonal block (possession, balanced, counter, wing play, tiki-taka / catenaccio benches): the
 * centre-forward is the compass - he stands in the lane from their man on the ball to their pivot - and
 * the other nine slide with him. Once their man on the ball has at most one way out (and is on the
 * touchline or has dwelt on it), the nearest man bites; his neighbour covers the hole he left (chain
 * cover). A low-IQ / undisciplined player slides late and leaves a hole.
 *
 * Deterministic: no sim RNG is drawn; refreshes run on the tick counter.
 */
import type {
  PitchSimState,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { relationalLaneSafety, solveMinCostMatching } from './pitchRelationalSpatialAi';
import { atkX, clamp, getAttackDepth, lerp } from './pitchSkillBallPhysics';
import { resolveAgentFootballIq, resolveTeamBlockBand } from './pitchTacticalParams';

export const PRESSING_MODES = ['man_to_man', 'zonal_block'] as const;
export type PressingMode = (typeof PRESSING_MODES)[number];

export interface PressingSideState {
  mode: PressingMode;
  /** Our slot -> the opponent he marks (-1 none). */
  marks: number[];
  sweeperIdx: number;
  marksTick: number;
  /** A tired marker's picture of his man (he reads him late). */
  lagX: number[];
  lagY: number[];
  /** The man-to-man press was on (sim time it was last active). */
  manActiveAt: number;
  broken: { startTime: number; checked: boolean } | null;
  compassIdx: number;
  biteIdx: number;
  biteUntil: number;
  biteCooldownUntil: number;
  chainIdx: number;
  oppCarrierKey: string;
  oppCarrierSince: number;
  /** Ownership last step (regain detection). */
  lastOwnerIsHome: boolean | null;
  regain: { time: number; shots: number } | null;
}

export interface PressingSystemStats {
  ticksMan: number;
  ticksZonal: number;
  markTicks: number;
  markLossTicks: number;
  sweeperTicks: number;
  brokenPresses: number;
  delayPressTicks: number;
  blockRecoverTicks: number;
  recoveryChecks: number;
  recoveries: number;
  compassTicks: number;
  compassSyncTicks: number;
  blockSyncTicks: number;
  intactTicks: number;
  holeTicks: number;
  bites: number;
  chainCoverTicks: number;
  spanSum: number;
  spanN: number;
  bandTicks: { high: number; mid: number; low: number };
  regains: number;
  highRegains: number;
  regainToThreat: number;
}

export function createPressingSystemStats(): PressingSystemStats {
  return {
    ticksMan: 0,
    ticksZonal: 0,
    markTicks: 0,
    markLossTicks: 0,
    sweeperTicks: 0,
    brokenPresses: 0,
    delayPressTicks: 0,
    blockRecoverTicks: 0,
    recoveryChecks: 0,
    recoveries: 0,
    compassTicks: 0,
    compassSyncTicks: 0,
    blockSyncTicks: 0,
    intactTicks: 0,
    holeTicks: 0,
    bites: 0,
    chainCoverTicks: 0,
    spanSum: 0,
    spanN: 0,
    bandTicks: { high: 0, mid: 0, low: 0 },
    regains: 0,
    highRegains: 0,
    regainToThreat: 0,
  };
}

export function getPressingStats(state: PitchSimState, isHome: boolean): PressingSystemStats {
  if (isHome) {
    if (!state.stats.pressingHome) state.stats.pressingHome = createPressingSystemStats();
    return state.stats.pressingHome;
  }
  if (!state.stats.pressingAway) state.stats.pressingAway = createPressingSystemStats();
  return state.stats.pressingAway;
}

export function getPressingSide(state: PitchSimState, isHome: boolean): PressingSideState {
  const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  const make = (): PressingSideState => ({
    mode: resolvePressingMode(doctrine),
    marks: Array.from<number>({ length: 11 }).fill(-1),
    sweeperIdx: -1,
    marksTick: -999,
    lagX: Array.from<number>({ length: 11 }).fill(0.5),
    lagY: Array.from<number>({ length: 11 }).fill(0.5),
    manActiveAt: -99,
    broken: null,
    compassIdx: -1,
    biteIdx: -1,
    biteUntil: 0,
    biteCooldownUntil: 0,
    chainIdx: -1,
    oppCarrierKey: '',
    oppCarrierSince: 0,
    lastOwnerIsHome: null,
    regain: null,
  });
  if (isHome) {
    if (!state.pressingHome) state.pressingHome = make();
    return state.pressingHome;
  }
  if (!state.pressingAway) state.pressingAway = make();
  return state.pressingAway;
}

// ----------------------------------------------------------------------------
// Tuning
// ----------------------------------------------------------------------------

/** Man-to-man holds while the ball is this far from our goal (their half and the top of ours). */
export const MAN_PRESS_MIN_BALL_DEPTH = 0.4;
export const MAN_MARK_REFRESH_TICKS = 27;
/** A new pairing must save this much distance to replace the old one (no flicker). */
export const MAN_MARK_HYSTERESIS = 0.06;
export const MAN_MARK_GOAL_SIDE = 0.022;
export const MAN_MARK_LEAD_SEC = 0.12;
/** Below this stamina a marker reads his man late (tracks where he was). */
export const MARK_FATIGUE_STAMINA = 55;
export const MARK_FATIGUE_LAG_TAU = 0.55;
/** He has lost his man beyond this distance. */
export const MARK_LOST_DIST = 0.09;
/** Their man on the ball this far beyond our front line: the press is broken. */
export const PRESS_BROKEN_MARGIN = 0.03;
export const PRESS_BROKEN_SEC = 3.2;
export const PRESS_RECOVERY_CHECK_SEC = 2.5;
export const PRESS_RECOVERY_GOAL_SIDE = 6;
export const PRESS_RECOVERY_ANCHOR_DIST = 0.1;
export const BLOCK_RECOVER_SPRINT = 0.95;
export const DELAY_PRESS_BEHIND = 0.035;

/** The compass stands this far down the lane from their man on the ball to their pivot ... */
export const COMPASS_LANE_T = 0.38;
/** ... but off the ball's crowd: at least this far from their man (the presser is the one on him). */
export const COMPASS_MIN_BALL_DIST = 0.13;
export const COMPASS_SYNC_DIST = 0.035;
/** The block slides with the compass: this much of his offset from the middle, capped. */
export const BLOCK_SLIDE_GAIN = 0.35;
export const BLOCK_SLIDE_CAP = 0.12;
/** Only the men this far across from the ball slide (the far side tucks in; the ball side holds its zone). */
export const BLOCK_SLIDE_FAR_LATERAL = 0.18;
/** The chain cover takes the spot goal-side of the bite, this far from the ball. */
export const CHAIN_COVER_DIST = 0.14;
/** The bite: he has this few ways out ... */
export const BITE_MAX_OPEN_OPTIONS = 1;
export const BITE_OPTION_RADIUS = 0.36;
export const BITE_OPTION_LANE = 0.5;
/** ... on the touchline or after dwelling on it this long. */
export const BITE_TOUCHLINE_LATERAL = 0.33;
export const BITE_DWELL_SEC = 0.55;
export const BITE_MAX_DIST = 0.16;
export const BITE_DURATION_SEC = 1.0;
export const BITE_COOLDOWN_SEC = 3.0;
/** Two neighbours in a line this far apart laterally leave a hole (~24 m). */
export const BLOCK_HOLE_GAP = 0.23;
/** A regain this far from our goal is a high regain; a shot or this depth within 4 s is a threat. */
export const HIGH_REGAIN_DEPTH = 0.58;
export const REGAIN_THREAT_DEPTH = 0.8;
export const REGAIN_THREAT_SEC = 4;

export function resolvePressingMode(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId' | 'tempoMode'>,
): PressingMode {
  if (doctrine.tactic === 'gegenpressing') return 'man_to_man';
  if (doctrine.managerTraitId === 'gegenpress_guru') return 'man_to_man';
  if (doctrine.tempoMode === 'all_out') return 'man_to_man';
  return 'zonal_block';
}

function iqDiscipline(a: PlayerAgentState, doctrine: Pick<TeamTacticalDoctrine, 'lineDiscipline'>): number {
  const iq = clamp((resolveAgentFootballIq(a.profile) - 55) / 35, 0, 1);
  return clamp(iq * 0.6 + doctrine.lineDiscipline * 0.4, 0.15, 1);
}

// ----------------------------------------------------------------------------
// The plan for this tick
// ----------------------------------------------------------------------------

export interface PressingPlan {
  mode: PressingMode;
  /** Man-to-man live (marks hold). */
  manActive: boolean;
  /** The press was broken: delay / recover instead of marking. */
  broken: boolean;
  marks: number[];
  sweeperIdx: number;
  delayIdx: number;
  /** Zonal block live. */
  zonalActive: boolean;
  compassIdx: number;
  compassSpot: SimVec2 | null;
  /** Lateral slide of the block (pitch units, + toward y=1). */
  slide: number;
  biteIdx: number;
  chainIdx: number;
}

const EMPTY_MARKS: number[] = Array.from<number>({ length: 11 }).fill(-1);

function frontLineDepth(agents: readonly PlayerAgentState[], isHome: boolean): number {
  const d: number[] = [];
  for (let i = 1; i < agents.length; i += 1) d.push(getAttackDepth(isHome, agents[i].x));
  d.sort((a, b) => b - a);
  const n = Math.min(3, d.length);
  let s = 0;
  for (let k = 0; k < n; k += 1) s += d[k];
  return n > 0 ? s / n : 0.5;
}

function refreshMarks(
  side: PressingSideState,
  agents: readonly PlayerAgentState[],
  opps: readonly PlayerAgentState[],
  isHome: boolean,
): void {
  // the sweeper: the deepest centre-back with the best reading of it
  let sweeper = -1;
  let best = -1;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].profile.subPosition !== 'CB') continue;
    const q = agents[i].profile.attrs.def + resolveAgentFootballIq(agents[i].profile) * 0.5 - getAttackDepth(isHome, agents[i].x) * 40;
    if (q > best) {
      best = q;
      sweeper = i;
    }
  }
  if (sweeper < 0) {
    let deepest = 9;
    for (let i = 1; i < agents.length; i += 1) {
      const d = getAttackDepth(isHome, agents[i].x);
      if (d < deepest) {
        deepest = d;
        sweeper = i;
      }
    }
  }
  const markers: number[] = [];
  // v12.51 nobody marks, or is marked by, a man walking off after a red card
  for (let i = 1; i < agents.length; i += 1) if (i !== sweeper && !agents[i].sentOff) markers.push(i);
  const threats: number[] = [];
  for (let j = 1; j < opps.length; j += 1) if (!opps[j].sentOff) threats.push(j);
  const cost: number[][] = markers.map((m) =>
    threats.map((t) => {
      const a = agents[m];
      const o = opps[t];
      let c = Math.hypot(a.x - o.x, a.y - o.y);
      // he keeps the man he had unless another is clearly nearer
      if (side.marks[m] === t) c -= MAN_MARK_HYSTERESIS;
      // forwards take their back line / pivot, defenders their forwards: depth order
      c += Math.abs(getAttackDepth(isHome, a.x) - (1 - getAttackDepth(!isHome, o.x))) * 0.15;
      return c;
    }),
  );
  const pairs = solveMinCostMatching(cost, 0.6);
  const marks = Array.from<number>({ length: 11 }).fill(-1);
  for (const [mi, ti] of pairs) marks[markers[mi]] = threats[ti];
  side.marks = marks;
  side.sweeperIdx = sweeper;
}

/**
 * This tick's pressing plan for the side without the ball (null in possession / dead ball / Director).
 */
export function buildPressingPlan(params: {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  tickIdx: number;
  dt: number;
}): PressingPlan | null {
  const { state, isHome, agents, oppAgents, doctrine, tickIdx, dt } = params;
  const side = getPressingSide(state, isHome);
  side.mode = resolvePressingMode(doctrine);
  const hasBall = state.possessionIsHome === isHome;
  if (hasBall || state.director || state.restart || state.kickoffPending || state.varReview) {
    side.broken = null;
    side.biteIdx = -1;
    side.chainIdx = -1;
    return null;
  }
  const stats = getPressingStats(state, isHome);
  const ballDepth = getAttackDepth(isHome, state.ball.x);
  const oppCarrier =
    state.ball.ownerTeamIsHome === !isHome && state.ball.ownerIdx !== null ? oppAgents[state.ball.ownerIdx] : null;
  const plan: PressingPlan = {
    mode: side.mode,
    manActive: false,
    broken: false,
    marks: EMPTY_MARKS,
    sweeperIdx: -1,
    delayIdx: -1,
    zonalActive: false,
    compassIdx: -1,
    compassSpot: null,
    slide: 0,
    biteIdx: -1,
    chainIdx: -1,
  };
  const band = resolveTeamBlockBand(doctrine);
  stats.bandTicks[band] += 1;

  if (side.mode === 'man_to_man') {
    stats.ticksMan += 1;
    // the press is broken: their man on the ball got past our front line
    if (oppCarrier && !side.broken && state.simTime - side.manActiveAt < 1) {
      const front = frontLineDepth(agents, isHome);
      if (getAttackDepth(isHome, oppCarrier.x) < front - PRESS_BROKEN_MARGIN) {
        side.broken = { startTime: state.simTime, checked: false };
        stats.brokenPresses += 1;
      }
    }
    if (side.broken && state.simTime - side.broken.startTime > PRESS_BROKEN_SEC) side.broken = null;
    if (side.broken) {
      plan.broken = true;
      // the forward nearest their man on the ball delays him from behind
      if (oppCarrier) {
        let bestD = 9;
        for (let i = 1; i < agents.length; i += 1) {
          const sp = agents[i].profile.subPosition;
          if (sp !== 'ST' && sp !== 'LW' && sp !== 'RW' && sp !== 'CAM') continue;
          const d = Math.hypot(agents[i].x - oppCarrier.x, agents[i].y - oppCarrier.y);
          if (d < bestD) {
            bestD = d;
            plan.delayIdx = i;
          }
        }
      }
      return plan;
    }
    if (ballDepth >= MAN_PRESS_MIN_BALL_DEPTH) {
      if (tickIdx - side.marksTick >= MAN_MARK_REFRESH_TICKS) {
        refreshMarks(side, agents, oppAgents, isHome);
        side.marksTick = tickIdx;
      }
      side.manActiveAt = state.simTime;
      plan.manActive = true;
      plan.marks = side.marks;
      plan.sweeperIdx = side.sweeperIdx;
      // a tired marker's picture of his man lags behind him
      const alpha = 1 - Math.exp(-dt / MARK_FATIGUE_LAG_TAU);
      for (let i = 1; i < agents.length; i += 1) {
        const t = side.marks[i];
        if (t < 0) continue;
        const o = oppAgents[t];
        if (agents[i].staminaPct < MARK_FATIGUE_STAMINA) {
          side.lagX[i] += (o.x - side.lagX[i]) * alpha;
          side.lagY[i] += (o.y - side.lagY[i]) * alpha;
        } else {
          side.lagX[i] = o.x;
          side.lagY[i] = o.y;
        }
      }
    }
    return plan;
  }

  // ── zonal block ──
  stats.ticksZonal += 1;
  plan.zonalActive = true;
  // the compass: our most advanced forward
  let compass = -1;
  let compassDepth = -1;
  for (let i = 1; i < agents.length; i += 1) {
    const sp = agents[i].profile.subPosition;
    if (sp !== 'ST' && sp !== 'CAM' && sp !== 'LW' && sp !== 'RW') continue;
    const d = getAttackDepth(isHome, agents[i].x) + (sp === 'ST' ? 0.04 : 0);
    if (d > compassDepth) {
      compassDepth = d;
      compass = i;
    }
  }
  plan.compassIdx = compass;
  side.compassIdx = compass;
  if (compass > 0 && oppCarrier) {
    // the lane he shuts: to their pivot (else to their other centre-back)
    const oppDir = isHome ? -1 : 1;
    let pivot: PlayerAgentState | null = null;
    let pivotD = 9;
    for (let j = 1; j < oppAgents.length; j += 1) {
      const o = oppAgents[j];
      if (o === oppCarrier) continue;
      const sp = o.profile.subPosition;
      if (sp !== 'CDM' && sp !== 'CM') continue;
      if ((o.x - oppCarrier.x) * oppDir < -0.02) continue;
      const d = Math.hypot(o.x - oppCarrier.x, o.y - oppCarrier.y);
      if (d < pivotD && d < 0.4) {
        pivotD = d;
        pivot = o;
      }
    }
    if (!pivot) {
      let farD = -1;
      for (let j = 1; j < oppAgents.length; j += 1) {
        const o = oppAgents[j];
        if (o === oppCarrier || o.profile.subPosition !== 'CB') continue;
        const d = Math.abs(o.y - oppCarrier.y);
        if (d > farD) {
          farD = d;
          pivot = o;
        }
      }
    }
    if (pivot) {
      const laneLen = Math.hypot(pivot.x - oppCarrier.x, pivot.y - oppCarrier.y);
      const t = laneLen > 1e-4 ? clamp(Math.max(COMPASS_LANE_T, COMPASS_MIN_BALL_DIST / laneLen), 0, 0.8) : COMPASS_LANE_T;
      plan.compassSpot = {
        x: clamp(lerp(oppCarrier.x, pivot.x, t), 0.05, 0.95),
        y: clamp(lerp(oppCarrier.y, pivot.y, t), 0.08, 0.92),
      };
    }
  }
  const compassY = compass > 0 ? agents[compass].y : state.ball.y;
  plan.slide = clamp((compassY - 0.5) * BLOCK_SLIDE_GAIN, -BLOCK_SLIDE_CAP, BLOCK_SLIDE_CAP);

  // the bite: their man on the ball has one way out at most, on the touchline or dwelling
  if (oppCarrier) {
    const key = `${oppCarrier.isHome ? 'h' : 'a'}${oppCarrier.slotIndex}`;
    if (side.oppCarrierKey !== key) {
      side.oppCarrierKey = key;
      side.oppCarrierSince = state.simTime;
    }
    if (side.biteIdx > 0 && state.simTime < side.biteUntil) {
      plan.biteIdx = side.biteIdx;
      plan.chainIdx = side.chainIdx;
    } else {
      side.biteIdx = -1;
      side.chainIdx = -1;
      if (state.simTime >= side.biteCooldownUntil) {
        let open = 0;
        for (let j = 1; j < oppAgents.length; j += 1) {
          const m = oppAgents[j];
          if (m === oppCarrier) continue;
          const d = Math.hypot(m.x - oppCarrier.x, m.y - oppCarrier.y);
          if (d > BITE_OPTION_RADIUS || d < 0.05) continue;
          if (relationalLaneSafety(oppCarrier, m, agents, doctrine.lineDiscipline) >= BITE_OPTION_LANE) open += 1;
        }
        // on the touchline one way out is still a trap; dwelling in the middle it takes none
        const onLine = Math.abs(oppCarrier.y - 0.5) >= BITE_TOUCHLINE_LATERAL;
        const dwelling = state.simTime - side.oppCarrierSince >= BITE_DWELL_SEC;
        if ((onLine && open <= BITE_MAX_OPEN_OPTIONS) || (dwelling && open === 0)) {
          let biter = -1;
          let bestD = BITE_MAX_DIST;
          for (let i = 1; i < agents.length; i += 1) {
            const d = Math.hypot(agents[i].x - oppCarrier.x, agents[i].y - oppCarrier.y);
            if (d < bestD) {
              bestD = d;
              biter = i;
            }
          }
          if (biter > 0) {
            // chain cover: his nearest neighbour fills the spot he leaves
            let chain = -1;
            let chainD = 0.3;
            for (let i = 1; i < agents.length; i += 1) {
              if (i === biter) continue;
              const d = Math.hypot(agents[i].x - agents[biter].x, agents[i].y - agents[biter].y);
              if (d < chainD) {
                chainD = d;
                chain = i;
              }
            }
            side.biteIdx = biter;
            side.chainIdx = chain;
            side.biteUntil = state.simTime + BITE_DURATION_SEC;
            side.biteCooldownUntil = state.simTime + BITE_COOLDOWN_SEC;
            plan.biteIdx = biter;
            plan.chainIdx = chain;
            stats.bites += 1;
          }
        }
      }
    }
  }
  return plan;
}

/**
 * Zonal block: the nine slide laterally with the compass, each as sharply as he reads it (a low-IQ,
 * undisciplined player lags and leaves a hole). Applied to the anchors.
 */
export function applyZonalBlockSlide(params: {
  plan: PressingPlan | null;
  anchors: SimVec2[];
  agents: readonly PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  state: PitchSimState;
  isHome: boolean;
}): void {
  const { plan, anchors, agents, doctrine, state, isHome } = params;
  if (!plan || !plan.zonalActive || Math.abs(plan.slide) < 1e-4) return;
  const stats = getPressingStats(state, isHome);
  for (let i = 1; i < 11 && i < anchors.length; i += 1) {
    if (i === plan.compassIdx || i === plan.biteIdx) continue;
    if (Math.abs(anchors[i].y - state.ball.y) < BLOCK_SLIDE_FAR_LATERAL) continue;
    const w = iqDiscipline(agents[i], doctrine);
    anchors[i] = { x: anchors[i].x, y: clamp(anchors[i].y + plan.slide * w, 0.06, 0.94) };
  }
  stats.blockSyncTicks += 1;
}

/**
 * Out-of-possession target from the pressing system (the man, the sweeper spot, the delay, the run
 * back, the compass lane, the chain cover). `active` false leaves the player to the ordinary block.
 */
export function applyPressingToDefendTarget(params: {
  state: PitchSimState;
  isHome: boolean;
  plan: PressingPlan | null;
  agent: PlayerAgentState;
  idx: number;
  oppAgents: readonly PlayerAgentState[];
  anchor: SimVec2;
  targetX: number;
  targetY: number;
  sprintDemand: number;
}): {
  x: number;
  y: number;
  sprintDemand: number;
  active: boolean;
  jockey: boolean;
  /** v12.54 the man this role runs with (velocity matched in the steering). */
  followVel?: SimVec2;
} {
  const { state, isHome, plan, agent, idx, oppAgents, anchor } = params;
  const none = { x: params.targetX, y: params.targetY, sprintDemand: params.sprintDemand, active: false, jockey: false };
  if (!plan || idx === 0) return none;
  const stats = getPressingStats(state, isHome);
  const side = getPressingSide(state, isHome);
  const dir = isHome ? 1 : -1;
  if (plan.mode === 'man_to_man') {
    if (plan.broken) {
      const oppCarrier =
        state.ball.ownerTeamIsHome === !isHome && state.ball.ownerIdx !== null ? oppAgents[state.ball.ownerIdx] : null;
      if (idx === plan.delayIdx && oppCarrier) {
        agent.masteryRole = 'delay_press';
        stats.delayPressTicks += 1;
        // from behind him (his side of the ball), no lunge
        return {
          x: clamp(oppCarrier.x + dir * DELAY_PRESS_BEHIND, 0.04, 0.96),
          y: clamp(oppCarrier.y, 0.06, 0.94),
          sprintDemand: 0.82,
          active: true,
          followVel: { x: oppCarrier.vx, y: oppCarrier.vy },
          jockey: true,
        };
      }
      const sp = agent.profile.subPosition;
      const forward = sp === 'ST' || sp === 'LW' || sp === 'RW' || sp === 'CAM';
      if (forward) {
        // the other forwards screen from where they are (no sprint home)
        return { x: params.targetX, y: params.targetY, sprintDemand: Math.min(params.sprintDemand, 0.6), active: true, jockey: false };
      }
      agent.masteryRole = 'block_recover';
      stats.blockRecoverTicks += 1;
      return { x: anchor.x, y: anchor.y, sprintDemand: BLOCK_RECOVER_SPRINT, active: true, jockey: false };
    }
    if (!plan.manActive) return none;
    if (idx === plan.sweeperIdx) {
      agent.masteryRole = 'sweeper';
      stats.sweeperTicks += 1;
      // behind the deepest of their forwards, toward the ball side
      let deepest = 9;
      for (let j = 1; j < oppAgents.length; j += 1) {
        const d = getAttackDepth(isHome, oppAgents[j].x);
        if (d < deepest) deepest = d;
      }
      return {
        x: atkX(isHome, clamp(deepest - 0.045, 0.08, 0.5)),
        y: clamp(lerp(0.5, state.ball.y, 0.3), 0.2, 0.8),
        sprintDemand: Math.max(params.sprintDemand, 0.78),
        active: true,
        jockey: false,
      };
    }
    const t = plan.marks[idx];
    if (t === undefined || t < 0) return none;
    const o = oppAgents[t];
    if (!o) return none;
    agent.masteryRole = 'man_mark';
    stats.markTicks += 1;
    const tired = agent.staminaPct < MARK_FATIGUE_STAMINA;
    const ox = tired ? side.lagX[idx] : o.x + o.vx * MAN_MARK_LEAD_SEC;
    const oy = tired ? side.lagY[idx] : o.y + o.vy * MAN_MARK_LEAD_SEC;
    if (Math.hypot(agent.x - o.x, agent.y - o.y) > MARK_LOST_DIST) stats.markLossTicks += 1;
    return {
      x: clamp(ox - dir * MAN_MARK_GOAL_SIDE, 0.04, 0.96),
      y: clamp(lerp(oy, 0.5, 0.05), 0.05, 0.95),
      sprintDemand: Math.max(params.sprintDemand, 0.9),
      active: true,
      jockey: true,
      // v12.54 a fresh marker runs with his man; a tired one trails on his lagged spot
      followVel: tired ? undefined : { x: o.vx, y: o.vy },
    };
  }
  // zonal
  if (!plan.zonalActive) return none;
  if (idx === plan.compassIdx && plan.compassSpot) {
    agent.masteryRole = 'cf_compass';
    stats.compassTicks += 1;
    if (Math.hypot(agent.x - plan.compassSpot.x, agent.y - plan.compassSpot.y) <= COMPASS_SYNC_DIST) stats.compassSyncTicks += 1;
    return { x: plan.compassSpot.x, y: plan.compassSpot.y, sprintDemand: Math.max(params.sprintDemand, 0.8), active: true, jockey: true };
  }
  if (idx === plan.chainIdx && plan.biteIdx > 0) {
    agent.masteryRole = 'chain_cover';
    stats.chainCoverTicks += 1;
    // the spot goal-side of the bite (the one he left), off the ball's crowd
    const gx = atkX(isHome, 0);
    const gl = Math.hypot(gx - state.ball.x, 0.5 - state.ball.y);
    const ux = gl > 1e-4 ? (gx - state.ball.x) / gl : -dir;
    const uy = gl > 1e-4 ? (0.5 - state.ball.y) / gl : 0;
    return {
      x: clamp(state.ball.x + ux * CHAIN_COVER_DIST, 0.04, 0.96),
      y: clamp(state.ball.y + uy * CHAIN_COVER_DIST, 0.08, 0.92),
      sprintDemand: Math.max(params.sprintDemand, 0.86),
      active: true,
      jockey: true,
    };
  }
  agent.masteryRole = 'block_sync';
  return none;
}

/** The biter of this tick (he presses with a tackle), or -1. */
export function readPressingBiteIdx(plan: PressingPlan | null): number {
  return plan && plan.zonalActive ? plan.biteIdx : -1;
}

/** The man marking their man on the ball under man-to-man (he is the presser), or -1. */
export function readCarrierMarkerIdx(plan: PressingPlan | null, oppCarrierIdx: number | null): number {
  if (!plan || !plan.manActive || oppCarrierIdx === null) return -1;
  for (let i = 1; i < plan.marks.length; i += 1) if (plan.marks[i] === oppCarrierIdx) return i;
  return -1;
}

// ----------------------------------------------------------------------------
// Observer
// ----------------------------------------------------------------------------

function blockHasHole(agents: readonly PlayerAgentState[], isHome: boolean): boolean {
  const outs: { d: number; y: number }[] = [];
  for (let i = 1; i < agents.length; i += 1) outs.push({ d: getAttackDepth(isHome, agents[i].x), y: agents[i].y });
  outs.sort((a, b) => a.d - b.d);
  // back line (4 deepest) and midfield line (next 4)
  for (const line of [outs.slice(0, 4), outs.slice(4, 8)]) {
    const ys = line.map((p) => p.y).sort((a, b) => a - b);
    for (let k = 1; k < ys.length; k += 1) if (ys[k] - ys[k - 1] > BLOCK_HOLE_GAP) return true;
  }
  return false;
}

/** Once per step after the team updates: regains, threat after a regain, recovery, holes, span. */
export function observePressingSystems(state: PitchSimState): void {
  const owner = state.ball.ownerTeamIsHome;
  for (const isHome of [true, false]) {
    const side = getPressingSide(state, isHome);
    const stats = getPressingStats(state, isHome);
    const agents = isHome ? state.homeAgents : state.awayAgents;
    const shots = isHome ? state.liveMetrics.homeShots : state.liveMetrics.awayShots;
    const live = !state.director && !state.restart && !state.kickoffPending;
    if (owner !== null && live) {
      if (owner === isHome && side.lastOwnerIsHome === !isHome) {
        stats.regains += 1;
        const d = getAttackDepth(isHome, state.ball.x);
        if (d >= HIGH_REGAIN_DEPTH) stats.highRegains += 1;
        side.regain = { time: state.simTime, shots };
      }
      side.lastOwnerIsHome = owner;
    } else if (!live) {
      side.lastOwnerIsHome = null;
    }
    const rg = side.regain;
    if (rg) {
      const age = state.simTime - rg.time;
      if (age > REGAIN_THREAT_SEC || owner === !isHome) {
        side.regain = null;
      } else if (shots > rg.shots || (owner === isHome && getAttackDepth(isHome, state.ball.x) >= REGAIN_THREAT_DEPTH)) {
        stats.regainToThreat += 1;
        side.regain = null;
      }
    }
    // without the ball: recovery after a broken press, the block's shape
    if (state.possessionIsHome !== isHome && live) {
      const br = side.broken;
      if (br && !br.checked && state.simTime - br.startTime >= PRESS_RECOVERY_CHECK_SEC) {
        br.checked = true;
        stats.recoveryChecks += 1;
        let goalSide = 0;
        const ballD = getAttackDepth(isHome, state.ball.x);
        for (let i = 1; i < agents.length; i += 1) if (getAttackDepth(isHome, agents[i].x) < ballD) goalSide += 1;
        if (goalSide >= PRESS_RECOVERY_GOAL_SIDE) stats.recoveries += 1;
      }
      if (side.mode === 'zonal_block') {
        if (blockHasHole(agents, isHome)) stats.holeTicks += 1;
        else stats.intactTicks += 1;
      }
      let lo = 9;
      let hi = -9;
      for (let i = 1; i < agents.length; i += 1) {
        const d = getAttackDepth(isHome, agents[i].x);
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      stats.spanSum += hi - lo;
      stats.spanN += 1;
    }
  }
}
