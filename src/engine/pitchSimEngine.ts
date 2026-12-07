import type {
  AttackRouteId,
  HighlightOutcomeType,
  HighlightPatternId,
  MatchEvent,
  ShotAngleType,
} from '../types/league';
import type {
  BallFlightType,
  DirectorCueState,
  DirectorScrambleMode,
  PitchSimInitConfig,
  PitchSimLiveMetrics,
  PitchSimState,
  PitchSimTeamInput,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import {
  applyGameStateUrgencyToDoctrine,
  buildBaseFormationCoords,
  buildTeamAgentProfiles,
  buildTeamTacticalDoctrine,
  computeAgentLiveStamina,
  computeGameStateUrgency,
} from './pitchTacticalParams';
import {
  applyAgentSteering,
  atkX,
  clamp,
  createEmptyOffBallIntentRecord,
  createEmptyPassPatternRecord,
  createEmptyShotStyleRecord,
  createEmptySkillRecord,
  getAttackDepth,
  hashSeedString,
  launchBallFlight,
  launchBallisticShot,
  lerp,
  nextSimRng,
  placeAgentForSetPiece,
  resetBallToSpot,
  selectShotStyle,
  setAgentPose,
  stepActiveSkillMove,
  stepBallPhysics,
  triggerPitchCallout,
} from './pitchSkillBallPhysics';
import {
  computeCarrierDecisionDelay,
  executeCarrierUtilityDecision,
  MIN_BOX_FINISH_SHOT_DEPTH,
  MIN_DIRECT_FK_SHOT_DEPTH,
  MIN_LONG_RANGE_SHOT_DEPTH,
  MIN_OPEN_PLAY_SHOT_DEPTH,
  triggerOpenPlayBoxAction,
  updateTeamAgentsTactical,
} from './pitchTacticalAiEngine';

export {
  getAttackDepth,
  hashSeedString,
  nextSimRng,
} from './pitchSkillBallPhysics';

export {
  BOX_ZONE_MIN_DEPTH,
  evaluatePassLaneSafety,
  FINAL_THIRD_MIN_DEPTH,
  MAX_BOX_BACKPASS_DIST,
  MAX_FINAL_THIRD_BACKPASS_DIST,
  MIN_BOX_FINISH_SHOT_DEPTH,
  MIN_DIRECT_FK_SHOT_DEPTH,
  MIN_LONG_RANGE_SHOT_DEPTH,
  MIN_OPEN_PLAY_SHOT_DEPTH,
} from './pitchTacticalAiEngine';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DELTA = 0.05;
/** A-Option: 1.20 sim seconds per match minute -> 1x ~2m05s (90m), 2x ~1m02s, 4x ~31s */
export const SIM_SECONDS_PER_MATCH_MINUTE = 1.2;

const ALL_PATTERNS: HighlightPatternId[] = [
  'wing_cross_header',
  'cutback_finish',
  'through_ball_1v1',
  'cut_inside_curler',
  'corner_kick',
  'direct_free_kick',
  'high_press_counter',
  'u_buildup_switch',
  'rebound_finish',
  'penalty_kick',
];

export function getMinShotDepthForCue(
  pattern: HighlightPatternId,
  route: AttackRouteId,
): number {
  if (pattern === 'penalty_kick') return 0.86;
  if (pattern === 'direct_free_kick') return MIN_DIRECT_FK_SHOT_DEPTH;
  if (route === 'long_range_cannon') return MIN_LONG_RANGE_SHOT_DEPTH;
  if (
    pattern === 'corner_kick' ||
    pattern === 'wing_cross_header' ||
    pattern === 'cutback_finish' ||
    pattern === 'rebound_finish'
  ) {
    return MIN_BOX_FINISH_SHOT_DEPTH;
  }
  return MIN_OPEN_PLAY_SHOT_DEPTH;
}

export function isWithinShootingZone(
  isHome: boolean,
  x: number,
  minDepth: number = MIN_OPEN_PLAY_SHOT_DEPTH,
): boolean {
  return getAttackDepth(isHome, x) >= minDepth;
}

/**
 * Finds the best matching slot index (1..10 outfield by default) on a team for a MatchEvent actor.
 * Excludes slot 0 (GK) by default so a defending GK ID on save events can NEVER match the attacking GK.
 */
function findAgentSlotByIdentity(
  agents: PlayerAgentState[],
  playerId?: string,
  playerName?: string,
  fallbackPool: number[] = [8, 9, 10],
  rngVal = 0.5,
  excludeGk = true,
): number {
  const candidates = excludeGk ? agents.filter((a) => a.slotIndex !== 0) : agents;
  if (playerId) {
    const exact = candidates.find((a) => a.profile.playerId === playerId);
    if (exact) return exact.slotIndex;
  }
  if (playerName) {
    const byName = candidates.find((a) => a.profile.name === playerName);
    if (byName) return byName.slotIndex;
  }
  return fallbackPool[Math.floor(rngVal * fallbackPool.length) % fallbackPool.length] ?? 9;
}

/**
 * Resolves AttackRouteId if an event only carried HighlightPatternId.
 */
function resolveRouteForEvent(ev: MatchEvent): AttackRouteId {
  if (ev.attackRoute) return ev.attackRoute;
  switch (ev.highlightPattern) {
    case 'wing_cross_header':
      return 'early_cross';
    case 'cutback_finish':
      return 'cutback';
    case 'through_ball_1v1':
      return 'through_ball';
    case 'cut_inside_curler':
      return 'cut_inside_curler';
    case 'corner_kick':
      return 'corner_header';
    case 'direct_free_kick':
      return 'direct_fk';
    case 'high_press_counter':
      return 'gegenpress_steal';
    case 'u_buildup_switch':
      return 'u_buildup_switch';
    case 'rebound_finish':
      return 'rebound_poach';
    case 'penalty_kick':
      return 'penalty_kick';
    default:
      return 'through_ball';
  }
}

/**
 * Re-applies real-time Game State Urgency (remaining time x effective aggregate score diff)
 * cleanly on top of unmodified base doctrines without cumulative drift.
 */
function refreshLiveUrgencyDoctrines(state: PitchSimState) {
  const curMin = state.matchMinuteFloat;
  const homeEffDiff =
    state.aggHomeBeforeMatch +
    state.homeGoalsLive -
    (state.aggAwayBeforeMatch + state.awayGoalsLive);
  const awayEffDiff = -homeEffDiff;

  const homeBallDepth = state.ball.x;
  const awayBallDepth = 1 - state.ball.x;

  state.homeDoctrine = applyGameStateUrgencyToDoctrine(
    state.baseHomeDoctrine,
    computeGameStateUrgency({
      minute: curMin,
      scoreDiff: homeEffDiff,
      isKnockoutDecider: state.isKnockoutDecider,
      ballDepth: homeBallDepth,
    }),
  );
  state.awayDoctrine = applyGameStateUrgencyToDoctrine(
    state.baseAwayDoctrine,
    computeGameStateUrgency({
      minute: curMin,
      scoreDiff: awayEffDiff,
      isKnockoutDecider: state.isKnockoutDecider,
      ballDepth: awayBallDepth,
    }),
  );
}

/**
 * Creates a fresh deterministic PitchSimState for a match half / ET half.
 */
function applyTacticalCounterToDoctrinePair(
  homeDoc: TeamTacticalDoctrine,
  awayDoc: TeamTacticalDoctrine,
  homeCounteredSeverity = 0,
  awayCounteredSeverity = 0,
): { home: TeamTacticalDoctrine; away: TeamTacticalDoctrine } {
  const hSev = clamp(homeCounteredSeverity, 0, 1);
  const aSev = clamp(awayCounteredSeverity, 0, 1);
  if (hSev <= 0.001 && aSev <= 0.001) {
    return { home: homeDoc, away: awayDoc };
  }

  const applyOne = (
    countered: TeamTacticalDoctrine,
    countering: TeamTacticalDoctrine,
    sev: number,
  ): { countered: TeamTacticalDoctrine; countering: TeamTacticalDoctrine } => {
    if (sev <= 0.001) return { countered, countering };
    const nextCountered: TeamTacticalDoctrine = {
      ...countered,
      tacticalFit: clamp(Math.round(countered.tacticalFit - sev * 16), 40, 99),
      composure: clamp(countered.composure - sev * 0.22, 0.12, 1),
      thirdManFreq: clamp(countered.thirdManFreq - sev * 0.16, 0.05, 1),
      lineDiscipline: clamp(countered.lineDiscipline - sev * 0.14, 0.15, 1),
      zoneMidEdge: clamp(countered.zoneMidEdge - sev * 0.35, -1, 1),
      zoneFlankEdge: clamp(countered.zoneFlankEdge - sev * 0.3, -1, 1),
      zoneTransitionEdge: clamp(countered.zoneTransitionEdge - sev * 0.32, -1, 1),
      zonePressEdge: clamp(countered.zonePressEdge - sev * 0.35, -1, 1),
    };
    const nextCountering: TeamTacticalDoctrine = {
      ...countering,
      pressTriggerRadius: clamp(countering.pressTriggerRadius + sev * 0.055, 0.14, 0.38),
      pressersCount:
        sev >= 0.6 ? Math.min(3, countering.pressersCount + 1) : countering.pressersCount,
      lineDiscipline: clamp(countering.lineDiscipline + sev * 0.2, 0.15, 1),
      counterSprintUrgency: clamp(countering.counterSprintUrgency + sev * 0.18, 0.1, 1),
      defensiveCompactness: clamp(countering.defensiveCompactness - sev * 0.07, 0.7, 1.12),
      zoneMidEdge: clamp(countering.zoneMidEdge + sev * 0.35, -1, 1),
      zoneFlankEdge: clamp(countering.zoneFlankEdge + sev * 0.3, -1, 1),
      zoneTransitionEdge: clamp(countering.zoneTransitionEdge + sev * 0.32, -1, 1),
      zonePressEdge: clamp(countering.zonePressEdge + sev * 0.35, -1, 1),
    };
    return { countered: nextCountered, countering: nextCountering };
  };

  let nextHome = homeDoc;
  let nextAway = awayDoc;
  if (hSev > 0.001) {
    const res = applyOne(nextHome, nextAway, hSev);
    nextHome = res.countered;
    nextAway = res.countering;
  }
  if (aSev > 0.001) {
    const res = applyOne(nextAway, nextHome, aSev);
    nextAway = res.countered;
    nextHome = res.countering;
  }
  return { home: nextHome, away: nextAway };
}

export function createPitchSimState(config: PitchSimInitConfig): PitchSimState {
  const rngState = hashSeedString(
    `${config.seed}|h${config.half}|s${config.startMinute}`,
  );
  const homeBase = buildBaseFormationCoords(config.home.formation, true);
  const awayBase = buildBaseFormationCoords(config.away.formation, false);

  const homeProfiles = buildTeamAgentProfiles(config.home, config.startMinute, config.away);
  const awayProfiles = buildTeamAgentProfiles(config.away, config.startMinute, config.home);

  const aggHomeBefore = config.aggHomeBeforeMatch ?? 0;
  const aggAwayBefore = config.aggAwayBeforeMatch ?? 0;
  const isKoDecider = Boolean(config.isKnockoutDecider);
  const homeEffDiff =
    aggHomeBefore + config.homeGoalsSoFar - (aggAwayBefore + config.awayGoalsSoFar);

  const rawHomeDoctrine = buildTeamTacticalDoctrine({
    my: config.home,
    opp: config.away,
    minute: config.startMinute,
    scoreDiff: homeEffDiff,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    applyUrgency: false,
  });
  const rawAwayDoctrine = buildTeamTacticalDoctrine({
    my: config.away,
    opp: config.home,
    minute: config.startMinute,
    scoreDiff: -homeEffDiff,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    applyUrgency: false,
  });
  const { home: baseHomeDoctrine, away: baseAwayDoctrine } =
    applyTacticalCounterToDoctrinePair(
      rawHomeDoctrine,
      rawAwayDoctrine,
      config.home.tacticalCounterSeverity ?? 0,
      config.away.tacticalCounterSeverity ?? 0,
    );

  const homeDoctrine = applyGameStateUrgencyToDoctrine(
    baseHomeDoctrine,
    computeGameStateUrgency({
      minute: config.startMinute,
      scoreDiff: homeEffDiff,
      isKnockoutDecider: isKoDecider,
    }),
  );
  const awayDoctrine = applyGameStateUrgencyToDoctrine(
    baseAwayDoctrine,
    computeGameStateUrgency({
      minute: config.startMinute,
      scoreDiff: -homeEffDiff,
      isKnockoutDecider: isKoDecider,
    }),
  );

  const makeAgent = (
    base: SimVec2,
    isHome: boolean,
    idx: number,
    profile: PlayerAgentState['profile'],
    doctrine: TeamTacticalDoctrine,
  ): PlayerAgentState => ({
    slotIndex: idx,
    isHome,
    x: base.x,
    y: base.y,
    prevX: base.x,
    prevY: base.y,
    vx: 0,
    vy: 0,
    heading: isHome ? 0 : Math.PI,
    facingAngle: isHome ? 0 : Math.PI,
    facingRight: isHome,
    targetX: base.x,
    targetY: base.y,
    staminaPct: computeAgentLiveStamina(profile, doctrine, config.startMinute),
    roleAction: idx === 0 ? 'keeper' : 'support',
    spriteAction: 'idle',
    spriteAnimTimer: 0,
    spriteActionLockTimer: 0,
    fxCue: 'none',
    offBallIntent: 'hold_shape',
    supportSpotX: base.x,
    supportSpotY: base.y,
    supportSpotScore: -999,
    lastActionId: '',
    skillCooldown: 0,
    sprintFactor: 0,
    touchCooldown: 0,
    profile,
  });

  const homeAgents = homeBase.map((b, i) =>
    makeAgent(b, true, i, homeProfiles[i], homeDoctrine),
  );
  const awayAgents = awayBase.map((b, i) =>
    makeAgent(b, false, i, awayProfiles[i], awayDoctrine),
  );

  // Kickoff ownership: home kicks off 1st half, away kicks off 2nd half
  const startHomePoss = config.half === 1;
  const startCarrier = 6;
  const startAgents = startHomePoss ? homeAgents : awayAgents;
  const startX = startAgents[startCarrier]?.x ?? 0.5;
  const startY = startAgents[startCarrier]?.y ?? 0.5;

  const homeSotTarget =
    config.homeShotsOnTargetTarget ??
    Math.max(
      config.homeGoalsSoFar,
      Math.round(config.homeShotsTarget * 0.42),
    );
  const awaySotTarget =
    config.awayShotsOnTargetTarget ??
    Math.max(
      config.awayGoalsSoFar,
      Math.round(config.awayShotsTarget * 0.42),
    );
  const initMetrics = config.initialLiveMetrics;
  const initialLiveMetrics: PitchSimLiveMetrics = {
    homePossession: Math.round(
      clamp(initMetrics?.homePossession ?? 50, 1, 99),
    ),
    homeShots: Math.max(
      config.homeGoalsSoFar,
      Math.round(initMetrics?.homeShots ?? config.homeGoalsSoFar),
    ),
    awayShots: Math.max(
      config.awayGoalsSoFar,
      Math.round(initMetrics?.awayShots ?? config.awayGoalsSoFar),
    ),
    homeShotsOnTarget: Math.max(
      config.homeGoalsSoFar,
      Math.round(initMetrics?.homeShotsOnTarget ?? config.homeGoalsSoFar),
    ),
    awayShotsOnTarget: Math.max(
      config.awayGoalsSoFar,
      Math.round(initMetrics?.awayShotsOnTarget ?? config.awayGoalsSoFar),
    ),
    homeSaves: Math.max(0, Math.round(initMetrics?.homeSaves ?? 0)),
    awaySaves: Math.max(0, Math.round(initMetrics?.awaySaves ?? 0)),
    homeXg: Math.max(0, Math.round((initMetrics?.homeXg ?? 0) * 100) / 100),
    awayXg: Math.max(0, Math.round((initMetrics?.awayXg ?? 0) * 100) / 100),
  };

  const state: PitchSimState = {
    rngState,
    simTime: 0,
    matchMinuteFloat: config.startMinute,
    startMinute: config.startMinute,
    endMinute: config.endMinute,
    half: config.half,
    completed: false,
    homeTeamId: config.homeTeamId,
    awayTeamId: config.awayTeamId,
    targetHomePossession: clamp(config.targetHomePossession, 1, 99),
    homeShotsTarget: config.homeShotsTarget,
    awayShotsTarget: config.awayShotsTarget,
    homeShotsOnTargetTarget: homeSotTarget,
    awayShotsOnTargetTarget: awaySotTarget,
    homeXgTarget: config.homeXgTarget,
    awayXgTarget: config.awayXgTarget,
    homeGoalsLive: config.homeGoalsSoFar,
    awayGoalsLive: config.awayGoalsSoFar,
    isBigMatch: Boolean(config.isBigMatch),
    isKnockoutDecider: isKoDecider,
    aggHomeBeforeMatch: aggHomeBefore,
    aggAwayBeforeMatch: aggAwayBefore,
    baseHomeDoctrine,
    baseAwayDoctrine,
    homeDoctrine,
    awayDoctrine,
    homeAgents,
    awayAgents,
    ball: {
      x: startX,
      y: startY,
      z: 0,
      prevX: startX,
      prevY: startY,
      prevZ: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinZ: 0,
      spinY: 0,
      wobbleAmp: 0,
      wobblePhase: 0,
      flightType: 'carry',
      shotStyle: null,
      passPattern: null,
      fxCue: 'none',
      ownerTeamIsHome: startHomePoss,
      ownerIdx: startCarrier,
      lastTouchTeamIsHome: startHomePoss,
      lastTouchIdx: startCarrier,
      passTargetTeamIsHome: null,
      passTargetIdx: null,
      originX: startX,
      originY: startY,
      destX: startX,
      destY: startY,
      ctrlX: startX,
      ctrlY: startY,
      flightProgress: 1,
      flightDuration: 0.4,
      maxArcZ: 0,
      trail: [],
    },
    possessionIsHome: startHomePoss,
    carrierHoldTimer: 0,
    carrierDecisionDelay: 0.52,
    recycleCount: 0,
    stallPassCount: 0,
    possessionStallTime: 0,
    pressTriggerTimer: 0,
    boxStallTimer: 0,
    looseBallStallTimer: 0,
    homePossTicks: 0,
    awayPossTicks: 0,
    liveMetrics: initialLiveMetrics,
    transitionTimer: 0,
    transitionTeamIsHome: null,
    tacticalLabel: '후방 빌드업',
    tacticalLabelTeamIsHome: startHomePoss,
    thirdMan: null,
    director: null,
    scheduledEvents: [...config.events],
    handledEventKeys: new Set(config.preHandledKeys ?? []),
    revealedEventKeys: new Set(config.preHandledKeys ?? []),
    passArc: null,
    runIndicators: [],
    goalRipple: null,
    impactRing: null,
    pitchFlashAlpha: 0,
    localPaceMult: 1.0,
    lastStaminaSyncMinute: Math.floor(config.startMinute),
    lastPasserIsHome: null,
    lastPasserIdx: null,
    homeFormationCache: {
      formationId: config.home.formation,
      coords: homeBase,
    },
    awayFormationCache: {
      formationId: config.away.formation,
      coords: awayBase,
    },
    activeSkillMove: null,
    oneTwoWall: {
      active: false,
      isHome: true,
      passerIdx: 0,
      wallIdx: 0,
      returnTargetX: 0.5,
      returnTargetY: 0.5,
      expiresAt: 0,
    },
    homeSkillTeamCooldown: 0,
    awaySkillTeamCooldown: 0,
    homeGegenpressTimer: 0,
    awayGegenpressTimer: 0,
    laPausaActive: false,
    activeCallout: null,
    lastTeamBacklineXHome: 0.25,
    lastTeamBacklineXAway: 0.75,
    stats: {
      passesAttempted: 0,
      passesCompleted: 0,
      recycles: 0,
      switches: 0,
      thirdManRuns: 0,
      interceptions: 0,
      dribbles: 0,
      longRangeBackpassesBlocked: 0,
      lateUrgentForwardPasses: 0,
      maxConsecutiveStallPasses: 0,
      pressingTriggersFired: 0,
      positiveXtPasses: 0,
      boxFreezeGuardsFired: 0,
      openPlayBoxShots: 0,
      secondChanceScrambles: 0,
      returnPasses: 0,
      returnPassesHome: 0,
      returnPassesAway: 0,
      crossesAttempted: 0,
      touchesBySlotHome: Array.from({ length: 11 }, () => 0),
      touchesBySlotAway: Array.from({ length: 11 }, () => 0),
      passesBySlotHome: Array.from({ length: 11 }, () => 0),
      passesBySlotAway: Array.from({ length: 11 }, () => 0),
      switchesBySlotHome: Array.from({ length: 11 }, () => 0),
      switchesBySlotAway: Array.from({ length: 11 }, () => 0),
      crossesBySlotHome: Array.from({ length: 11 }, () => 0),
      crossesBySlotAway: Array.from({ length: 11 }, () => 0),
      holdTimeSumBySlotHome: Array.from({ length: 11 }, () => 0),
      holdTimeCountBySlotHome: Array.from({ length: 11 }, () => 0),
      skillMoveAttemptsById: createEmptySkillRecord(),
      skillMoveSuccessById: createEmptySkillRecord(),
      shotStyleCountsById: createEmptyShotStyleRecord(),
      passPatternCountsById: createEmptyPassPatternRecord(),
      offBallIntentTicksById: createEmptyOffBallIntentRecord(),
      rondoPassIntervals: [],
      laPausaDurations: [],
      oneTwoWallCompleted: 0,
      offsideTrapSteps: 0,
      maxDirectorShotArrivalError: 0,
    },
  };

  return state;
}

/**
 * Lightweight target-only update (zero doctrine / agent profile rebuilds).
 */
export function syncPitchSimTargetsOnly(
  state: PitchSimState,
  params: {
    targetHomePossession: number;
    homeShotsTarget: number;
    awayShotsTarget: number;
    homeShotsOnTargetTarget?: number;
    awayShotsOnTargetTarget?: number;
    homeXgTarget: number;
    awayXgTarget: number;
  },
) {
  state.targetHomePossession = clamp(params.targetHomePossession, 1, 99);
  state.homeShotsTarget = params.homeShotsTarget;
  state.awayShotsTarget = params.awayShotsTarget;
  if (typeof params.homeShotsOnTargetTarget === 'number') {
    state.homeShotsOnTargetTarget = params.homeShotsOnTargetTarget;
  }
  if (typeof params.awayShotsOnTargetTarget === 'number') {
    state.awayShotsOnTargetTarget = params.awayShotsOnTargetTarget;
  }
  state.homeXgTarget = params.homeXgTarget;
  state.awayXgTarget = params.awayXgTarget;
}

/**
 * Builds stable, array-index-independent event keys so inserting a mid-match sub
 * or re-simulating remaining minutes NEVER shifts the key of already-played or active highlights.
 */
export function indexMatchEventsWithStableKeys(
  events: MatchEvent[],
): { ev: MatchEvent; key: string }[] {
  const seen = new Map<string, number>();
  return events.map((ev) => {
    const base = `${ev.half}-${ev.minute}-${ev.type}-${ev.teamId}-${ev.scorerId ?? ''}-${ev.assistId ?? ''}-${ev.highlightOutcome ?? ''}`;
    const occ = seen.get(base) ?? 0;
    seen.set(base, occ + 1);
    return { ev, key: `${base}#${occ}` };
  });
}

/**
 * Hot-syncs rosters, formations, tactics, stamina, and scheduled events mid-match
 * (e.g. after a live 2nd-half substitution or halftime tactical switch) with ZERO player teleporting.
 */
export function syncPitchSimConfig(
  state: PitchSimState,
  params: {
    home: PitchSimTeamInput;
    away: PitchSimTeamInput;
    targetHomePossession: number;
    homeShotsTarget: number;
    awayShotsTarget: number;
    homeShotsOnTargetTarget?: number;
    awayShotsOnTargetTarget?: number;
    homeXgTarget: number;
    awayXgTarget: number;
    events: { key: string; event: MatchEvent }[];
  },
) {
  const curMin = state.matchMinuteFloat;
  syncPitchSimTargetsOnly(state, params);
  state.scheduledEvents = [...params.events];

  // Reconcile active director cue & handledEventKeys against updated scheduledEvents:
  // guarantees a deleted/resimulated future event can NEVER display a phantom GOAL banner
  // that fails to increment the scoreboard.
  const validKeySet = new Set(params.events.map((e) => e.key));
  if (state.director && !validKeySet.has(state.director.key)) {
    const dEv = state.director.event;
    const rebound = params.events.find(
      ({ key, event }) =>
        !state.revealedEventKeys.has(key) &&
        event.half === dEv.half &&
        event.minute === dEv.minute &&
        event.type === dEv.type &&
        event.teamId === dEv.teamId &&
        (event.scorerId ?? '') === (dEv.scorerId ?? '') &&
        (event.assistId ?? '') === (dEv.assistId ?? ''),
    );
    if (rebound) {
      state.director.key = rebound.key;
      state.handledEventKeys.add(rebound.key);
      if (state.director.revealed) {
        state.revealedEventKeys.add(rebound.key);
      }
    } else if (!state.director.revealed) {
      // Event no longer exists in the resimulated timeline -> cleanly abort before reveal!
      state.director = null;
      state.goalRipple = null;
      state.localPaceMult = 1.0;
    }
  }
  for (const key of Array.from(state.handledEventKeys)) {
    if (
      !validKeySet.has(key) &&
      !state.revealedEventKeys.has(key) &&
      state.director?.key !== key
    ) {
      state.handledEventKeys.delete(key);
    }
  }

  const homeEffDiff =
    state.aggHomeBeforeMatch +
    state.homeGoalsLive -
    (state.aggAwayBeforeMatch + state.awayGoalsLive);

  const rawHomeDoctrine = buildTeamTacticalDoctrine({
    my: params.home,
    opp: params.away,
    minute: curMin,
    scoreDiff: homeEffDiff,
    isBigMatch: state.isBigMatch,
    isKnockoutDecider: state.isKnockoutDecider,
    applyUrgency: false,
  });
  const rawAwayDoctrine = buildTeamTacticalDoctrine({
    my: params.away,
    opp: params.home,
    minute: curMin,
    scoreDiff: -homeEffDiff,
    isBigMatch: state.isBigMatch,
    isKnockoutDecider: state.isKnockoutDecider,
    applyUrgency: false,
  });
  const adjustedDoctrines = applyTacticalCounterToDoctrinePair(
    rawHomeDoctrine,
    rawAwayDoctrine,
    params.home.tacticalCounterSeverity ?? 0,
    params.away.tacticalCounterSeverity ?? 0,
  );
  state.baseHomeDoctrine = adjustedDoctrines.home;
  state.baseAwayDoctrine = adjustedDoctrines.away;
  refreshLiveUrgencyDoctrines(state);

  if (state.homeFormationCache.formationId !== params.home.formation) {
    state.homeFormationCache = {
      formationId: params.home.formation,
      coords: buildBaseFormationCoords(params.home.formation, true),
    };
  }
  if (state.awayFormationCache.formationId !== params.away.formation) {
    state.awayFormationCache = {
      formationId: params.away.formation,
      coords: buildBaseFormationCoords(params.away.formation, false),
    };
  }

  const nextHomeProfiles = buildTeamAgentProfiles(params.home, curMin, params.away);
  const nextAwayProfiles = buildTeamAgentProfiles(params.away, curMin, params.home);
  for (let i = 0; i < 11; i += 1) {
    state.homeAgents[i].profile = nextHomeProfiles[i];
    state.homeAgents[i].staminaPct = computeAgentLiveStamina(
      nextHomeProfiles[i],
      state.homeDoctrine,
      curMin,
    );
    state.awayAgents[i].profile = nextAwayProfiles[i];
    state.awayAgents[i].staminaPct = computeAgentLiveStamina(
      nextAwayProfiles[i],
      state.awayDoctrine,
      curMin,
    );
  }
}

/**
 * Increments live 2D-synchronized match metrics the exact moment a shot/save/goal occurs on the pitch.
 */
function recordLiveShotEvent(
  state: PitchSimState,
  isHomeAttack: boolean,
  opts: {
    onTarget: boolean;
    isSave: boolean;
    isGoal: boolean;
    xgDelta: number;
  },
) {
  const m = state.liveMetrics;
  if (isHomeAttack) {
    const capShots = Math.max(state.homeShotsTarget, state.homeGoalsLive);
    const capSot = Math.max(state.homeShotsOnTargetTarget, state.homeGoalsLive);
    m.homeShots = Math.min(capShots, m.homeShots + 1);
    if (opts.onTarget) {
      m.homeShotsOnTarget = Math.min(
        m.homeShots,
        Math.min(capSot, m.homeShotsOnTarget + 1),
      );
    }
    if (opts.isSave) {
      m.awaySaves += 1;
    }
    m.homeXg = Math.min(
      Math.max(state.homeXgTarget, m.homeXg),
      Math.round((m.homeXg + opts.xgDelta) * 100) / 100,
    );
    if (opts.isGoal) {
      m.homeShots = Math.max(m.homeShots, state.homeGoalsLive);
      m.homeShotsOnTarget = Math.max(m.homeShotsOnTarget, state.homeGoalsLive);
    }
  } else {
    const capShots = Math.max(state.awayShotsTarget, state.awayGoalsLive);
    const capSot = Math.max(state.awayShotsOnTargetTarget, state.awayGoalsLive);
    m.awayShots = Math.min(capShots, m.awayShots + 1);
    if (opts.onTarget) {
      m.awayShotsOnTarget = Math.min(
        m.awayShots,
        Math.min(capSot, m.awayShotsOnTarget + 1),
      );
    }
    if (opts.isSave) {
      m.homeSaves += 1;
    }
    m.awayXg = Math.min(
      Math.max(state.awayXgTarget, m.awayXg),
      Math.round((m.awayXg + opts.xgDelta) * 100) / 100,
    );
    if (opts.isGoal) {
      m.awayShots = Math.max(m.awayShots, state.awayGoalsLive);
      m.awayShotsOnTarget = Math.max(m.awayShotsOnTarget, state.awayGoalsLive);
    }
  }
}

/**
 * Updates live 2D-aligned possession, shots, SOT, saves, and xG each simulation tick,
 * reflecting actual on-pitch ball control & shot events while smoothly converging to
 * official half/match targets with zero sudden jumps.
 */
function updateLiveMetrics(state: PitchSimState, dt: number, finalize = false) {
  if (state.possessionIsHome) state.homePossTicks += dt;
  else state.awayPossTicks += dt;

  const span = Math.max(1, state.endMinute - state.startMinute);
  const progress = finalize
    ? 1
    : clamp((state.matchMinuteFloat - state.startMinute) / span, 0, 1);

  const totalPossTicks = state.homePossTicks + state.awayPossTicks;
  const rawSimPoss =
    totalPossTicks > 0.2 ? (state.homePossTicks / totalPossTicks) * 100 : 50;
  // Blend real on-pitch possession with official target smoothly (zero sine wobble, exact convergence at HT/FT)
  const targetWeight = finalize ? 1 : clamp(0.28 + progress * 0.72, 0.28, 0.98);
  const blendedPoss = rawSimPoss * (1 - targetWeight) + state.targetHomePossession * targetWeight;

  const m = state.liveMetrics;
  m.homePossession = Math.round(clamp(blendedPoss, 1, 99));

  if (finalize) {
    m.homePossession = Math.round(clamp(state.targetHomePossession, 1, 99));
    m.homeShots = Math.max(state.homeGoalsLive, Math.round(state.homeShotsTarget));
    m.awayShots = Math.max(state.awayGoalsLive, Math.round(state.awayShotsTarget));
    m.homeShotsOnTarget = Math.min(
      m.homeShots,
      Math.max(state.homeGoalsLive, Math.round(state.homeShotsOnTargetTarget)),
    );
    m.awayShotsOnTarget = Math.min(
      m.awayShots,
      Math.max(state.awayGoalsLive, Math.round(state.awayShotsOnTargetTarget)),
    );
    m.homeXg = Math.round(state.homeXgTarget * 100) / 100;
    m.awayXg = Math.round(state.awayXgTarget * 100) / 100;
    m.homeSaves = Math.max(m.homeSaves, Math.max(0, m.awayShotsOnTarget - state.awayGoalsLive));
    m.awaySaves = Math.max(m.awaySaves, Math.max(0, m.homeShotsOnTarget - state.homeGoalsLive));
    return;
  }

  // Smoothly pace non-highlight background shots & xG so counters never lag far behind or jump at HT/FT
  const expectedHomeShots = Math.floor(state.homeShotsTarget * progress);
  const expectedAwayShots = Math.floor(state.awayShotsTarget * progress);
  const expectedHomeSot = Math.floor(state.homeShotsOnTargetTarget * progress);
  const expectedAwaySot = Math.floor(state.awayShotsOnTargetTarget * progress);

  if (m.homeShots < expectedHomeShots) {
    m.homeShots = Math.min(state.homeShotsTarget, expectedHomeShots);
  }
  if (m.awayShots < expectedAwayShots) {
    m.awayShots = Math.min(state.awayShotsTarget, expectedAwayShots);
  }
  if (m.homeShotsOnTarget < expectedHomeSot) {
    m.homeShotsOnTarget = Math.min(m.homeShots, expectedHomeSot);
  }
  if (m.awayShotsOnTarget < expectedAwaySot) {
    m.awayShotsOnTarget = Math.min(m.awayShots, expectedAwaySot);
  }
  m.homeShots = Math.max(m.homeShots, state.homeGoalsLive);
  m.awayShots = Math.max(m.awayShots, state.awayGoalsLive);
  m.homeShotsOnTarget = Math.min(
    m.homeShots,
    Math.max(m.homeShotsOnTarget, state.homeGoalsLive),
  );
  m.awayShotsOnTarget = Math.min(
    m.awayShots,
    Math.max(m.awayShotsOnTarget, state.awayGoalsLive),
  );

  const floorHomeXg = Math.round(state.homeXgTarget * progress * 0.92 * 100) / 100;
  const floorAwayXg = Math.round(state.awayXgTarget * progress * 0.92 * 100) / 100;
  if (m.homeXg < floorHomeXg) {
    m.homeXg = Math.min(state.homeXgTarget, floorHomeXg);
  }
  if (m.awayXg < floorAwayXg) {
    m.awayXg = Math.min(state.awayXgTarget, floorAwayXg);
  }
  m.homeSaves = Math.max(
    m.homeSaves,
    Math.max(0, m.awayShotsOnTarget - state.awayGoalsLive),
  );
  m.awaySaves = Math.max(
    m.awaySaves,
    Math.max(0, m.homeShotsOnTarget - state.homeGoalsLive),
  );
}

/**
 * Mandatory penalty-box / 6-yard-box anti-freeze guard (~0.42s threshold).
 * Eliminates any possibility of ball, attacker, defender, or GK freezing in front of goal.
 */
function enforcePenaltyBoxFreezeGuard(state: PitchSimState, dt: number) {
  const ball = state.ball;
  const dirCue = state.director;

  // Intentional dead-ball pauses (set-piece whistle spot or post-goal celebration) never trigger guard
  if (dirCue && (dirCue.stage === 'set_piece_setup' || dirCue.stage === 'reveal')) {
    state.boxStallTimer = 0;
    state.looseBallStallTimer = 0;
    return;
  }

  const inEitherPenaltyBox =
    (ball.x <= 0.175 || ball.x >= 0.825) && ball.y >= 0.16 && ball.y <= 0.84;
  const ballSpeed = Math.hypot(ball.x - ball.prevX, ball.y - ball.prevY) / Math.max(1e-4, dt);
  const isNearStationary = ballSpeed < 0.04;

  // 1) Orphaned loose ball anywhere on pitch (ownerIdx === null && flightProgress >= 1)
  if (ball.ownerIdx === null && ball.flightProgress >= 1) {
    state.looseBallStallTimer += dt;
    if (state.looseBallStallTimer >= 0.24) {
      state.looseBallStallTimer = 0;
      state.stats.boxFreezeGuardsFired += 1;

      if (dirCue && dirCue.stage === 'execute_route') {
        const atkAgents = dirCue.isHomeAttack ? state.homeAgents : state.awayAgents;
        const scorer = atkAgents[dirCue.scorerIdx];
        if (scorer) {
          triggerDirectorShot(state, dirCue, scorer);
          return;
        }
      }

      // Nearest player picks up and immediately clears/plays on
      let bestIsHome = ball.x < 0.5;
      let bestIdx = 0;
      let bestDist = 999;
      for (const sideHome of [true, false]) {
        const list = sideHome ? state.homeAgents : state.awayAgents;
        for (let i = 0; i < list.length; i += 1) {
          const d = Math.hypot(list[i].x - ball.x, list[i].y - ball.y);
          // Slight GK priority inside own 6-yard box
          const gkBonus =
            i === 0 && ((sideHome && ball.x < 0.10) || (!sideHome && ball.x > 0.90))
              ? -0.05
              : 0;
          if (d + gkBonus < bestDist) {
            bestDist = d + gkBonus;
            bestIsHome = sideHome;
            bestIdx = i;
          }
        }
      }
      ball.ownerTeamIsHome = bestIsHome;
      ball.ownerIdx = bestIdx;
      ball.lastTouchTeamIsHome = bestIsHome;
      ball.lastTouchIdx = bestIdx;
      ball.flightType = 'carry';
      ball.trail = [];
      state.possessionIsHome = bestIsHome;
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.18;
      const collector = (bestIsHome ? state.homeAgents : state.awayAgents)[bestIdx];
      if (collector && inEitherPenaltyBox) {
        triggerOpenPlayBoxAction(state, collector, bestIsHome, recordLiveShotEvent);
      }
      return;
    }
  } else {
    state.looseBallStallTimer = 0;
  }

  // 2) Penalty-box / 6-yard-box stationary carrier or deadlock guard (0.42s)
  if (inEitherPenaltyBox && isNearStationary) {
    state.boxStallTimer += dt;
  } else {
    state.boxStallTimer = Math.max(0, state.boxStallTimer - dt * 2.5);
  }

  if (state.boxStallTimer >= 0.42) {
    state.boxStallTimer = 0;
    state.stats.boxFreezeGuardsFired += 1;

    if (dirCue) {
      if (dirCue.stage === 'execute_route' || dirCue.stage === 'approach') {
        const atkAgents = dirCue.isHomeAttack ? state.homeAgents : state.awayAgents;
        const scorer = atkAgents[dirCue.scorerIdx];
        if (scorer) {
          triggerDirectorShot(state, dirCue, scorer);
          return;
        }
      }
      return;
    }

    if (ball.ownerTeamIsHome !== null && ball.ownerIdx !== null) {
      const carrier = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[
        ball.ownerIdx
      ];
      if (carrier) {
        triggerOpenPlayBoxAction(state, carrier, ball.ownerTeamIsHome, recordLiveShotEvent);
      }
    }
  }
}

/**
 * Set-piece staging & Director highlight state machine follow below.
 */

/**
 * Stages all 22 players cleanly into realistic formation for a set-piece whistle cut
 * (Penalty Kick, Corner Kick, or Direct Free Kick) and locks the single ball on the spot.
 */
function stageSetPieceFormation(
  state: PitchSimState,
  dirCue: DirectorCueState,
  spot: SimVec2,
) {
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const scorer = atkAgents[dirCue.scorerIdx];
  const assister = atkAgents[dirCue.assisterIdx];
  const atkHeading = isH ? 0 : Math.PI;
  const defHeading = isH ? Math.PI : 0;

  // Lock the single ball cleanly at the set-piece spot (wipes trail & interpolation buffer!)
  state.possessionIsHome = isH;
  resetBallToSpot(state, spot.x, spot.y, null, null);
  dirCue.staged = true;

  // Attacking GK stays back in own box
  placeAgentForSetPiece(atkAgents[0], atkX(isH, 0.08), 0.50, atkHeading);

  if (dirCue.pattern === 'penalty_kick') {
    // Kicker at run-up behind penalty spot, GK on goal line, all other 19 outfielders outside penalty box & arc
    placeAgentForSetPiece(scorer, atkX(isH, 0.838), 0.50, atkHeading);
    placeAgentForSetPiece(defAgents[0], atkX(isH, 0.962), 0.50, defHeading);

    const atkArcYs = [0.22, 0.28, 0.34, 0.40, 0.60, 0.66, 0.72, 0.78, 0.50];
    let atkSlot = 0;
    for (let k = 1; k < 11; k += 1) {
      if (k === scorer.slotIndex) continue;
      const ay = atkArcYs[atkSlot % atkArcYs.length];
      const ax = atkSlot === 8 ? atkX(isH, 0.72) : atkX(isH, 0.775 - (atkSlot % 2) * 0.018);
      placeAgentForSetPiece(atkAgents[k], ax, ay, atkHeading);
      atkSlot += 1;
    }

    const defArcYs = [0.20, 0.26, 0.32, 0.38, 0.44, 0.56, 0.62, 0.68, 0.74, 0.80];
    for (let k = 1; k < 11; k += 1) {
      const dy = defArcYs[(k - 1) % defArcYs.length];
      // Outside the penalty box (box starts at 0.845) and outside the D-arc (arc edge ~0.79)
      const dx = Math.abs(dy - 0.5) < 0.14 ? atkX(isH, 0.765) : atkX(isH, 0.805);
      placeAgentForSetPiece(defAgents[k], dx, dy, defHeading);
    }
    return;
  }

  if (dirCue.pattern === 'corner_kick') {
    // Corner taker right at the corner flag; attackers & defenders packed in penalty box!
    const takerY = fl < 0 ? 0.025 : 0.975;
    placeAgentForSetPiece(assister, atkX(isH, 0.985), takerY, Math.atan2(0.5 - takerY, atkX(isH, 0.88) - spot.x));
    placeAgentForSetPiece(defAgents[0], atkX(isH, 0.962), 0.50 + fl * 0.03, defHeading);
    // Scorer starts slightly off target spot to make an explosive attacking run onto the cross
    placeAgentForSetPiece(
      scorer,
      atkX(isH, 0.845),
      clamp(dirCue.targetY - fl * 0.07, 0.28, 0.72),
      atkHeading,
    );

    const boxAtkSpots: SimVec2[] = [
      { x: atkX(isH, 0.915), y: 0.42 },
      { x: atkX(isH, 0.915), y: 0.58 },
      { x: atkX(isH, 0.875), y: 0.36 },
      { x: atkX(isH, 0.875), y: 0.64 },
      { x: atkX(isH, 0.795), y: 0.44 },
      { x: atkX(isH, 0.795), y: 0.56 },
      { x: atkX(isH, 0.60), y: 0.40 },
      { x: atkX(isH, 0.58), y: 0.60 },
    ];
    let aPtr = 0;
    for (let k = 1; k < 11; k += 1) {
      if (k === assister.slotIndex || k === scorer.slotIndex) continue;
      const p = boxAtkSpots[aPtr % boxAtkSpots.length];
      placeAgentForSetPiece(atkAgents[k], p.x, p.y, atkHeading);
      aPtr += 1;
    }

    const boxDefSpots: SimVec2[] = [
      { x: atkX(isH, 0.945), y: 0.44 },
      { x: atkX(isH, 0.945), y: 0.56 },
      { x: atkX(isH, 0.905), y: 0.38 },
      { x: atkX(isH, 0.905), y: 0.50 },
      { x: atkX(isH, 0.905), y: 0.62 },
      { x: atkX(isH, 0.865), y: 0.34 },
      { x: atkX(isH, 0.865), y: 0.66 },
      { x: atkX(isH, 0.825), y: 0.48 },
      { x: atkX(isH, 0.72), y: 0.38 },
      { x: atkX(isH, 0.68), y: 0.62 },
    ];
    for (let k = 1; k < 11; k += 1) {
      const p = boxDefSpots[(k - 1) % boxDefSpots.length];
      placeAgentForSetPiece(defAgents[k], p.x, p.y, defHeading);
    }
    return;
  }

  // Direct Free Kick: foul spot in attacking third, 4-man wall, GK offset to far post, box runners ready
  placeAgentForSetPiece(scorer, atkX(isH, 0.708), spot.y, atkHeading);
  placeAgentForSetPiece(
    defAgents[0],
    atkX(isH, 0.960),
    fl < 0 ? 0.54 : 0.46,
    defHeading,
  );

  // 4-man defensive wall (slots 4..7)
  const wallX = atkX(isH, 0.835);
  const wallY = lerp(spot.y, 0.5, 0.36);
  const wallIds = new Set([4, 5, 6, 7]);
  [4, 5, 6, 7].forEach((wIdx, idx) => {
    placeAgentForSetPiece(defAgents[wIdx], wallX, wallY + (idx - 1.5) * 0.03, defHeading);
  });

  const defEdgeSpots: SimVec2[] = [
    { x: atkX(isH, 0.865), y: 0.32 },
    { x: atkX(isH, 0.865), y: 0.45 },
    { x: atkX(isH, 0.865), y: 0.58 },
    { x: atkX(isH, 0.865), y: 0.68 },
    { x: atkX(isH, 0.78), y: fl < 0 ? 0.68 : 0.32 },
    { x: atkX(isH, 0.72), y: 0.50 },
  ];
  let dPtr = 0;
  for (let k = 1; k < 11; k += 1) {
    if (wallIds.has(k)) continue;
    const p = defEdgeSpots[dPtr % defEdgeSpots.length];
    placeAgentForSetPiece(defAgents[k], p.x, p.y, defHeading);
    dPtr += 1;
  }

  const atkEdgeSpots: SimVec2[] = [
    { x: atkX(isH, 0.845), y: 0.34 },
    { x: atkX(isH, 0.845), y: 0.48 },
    { x: atkX(isH, 0.845), y: 0.62 },
    { x: atkX(isH, 0.81), y: 0.25 },
    { x: atkX(isH, 0.81), y: 0.75 },
    { x: atkX(isH, 0.72), y: fl < 0 ? 0.24 : 0.76 },
    { x: atkX(isH, 0.64), y: 0.42 },
    { x: atkX(isH, 0.58), y: 0.58 },
    { x: atkX(isH, 0.52), y: 0.48 },
  ];
  let aPtr = 0;
  for (let k = 1; k < 11; k += 1) {
    if (k === scorer.slotIndex) continue;
    const p = atkEdgeSpots[aPtr % atkEdgeSpots.length];
    placeAgentForSetPiece(atkAgents[k], p.x, p.y, atkHeading);
    aPtr += 1;
  }
}

/**
 * Initiates a DirectorCueState cleanly ahead of an upcoming matchEngine highlight event.
 * Set-pieces transition cleanly into whistle-staged formations; open play & counters
 * genuinely advance into realistic shooting range before any shot can fire!
 */
function activateDirectorCue(
  state: PitchSimState,
  entry: { key: string; event: MatchEvent },
) {
  const ev = entry.event;
  const isHomeAttack =
    ev.type === 'save'
      ? ev.teamId !== state.homeTeamId
      : ev.teamId === state.homeTeamId;
  const seedNum =
    ev.minute * 31 + (isHomeAttack ? 7 : 19) + ev.description.length;

  const pattern: HighlightPatternId =
    ev.highlightPattern ?? ALL_PATTERNS[seedNum % ALL_PATTERNS.length];
  const attackRoute = resolveRouteForEvent(ev);

  let outcome: HighlightOutcomeType;
  if (ev.highlightOutcome) outcome = ev.highlightOutcome;
  else if (ev.type === 'var_offside') outcome = 'var_offside';
  else if (ev.type === 'goal') outcome = 'goal';
  else if (ev.type === 'save') outcome = 'save';
  else {
    const r = seedNum % 3;
    outcome = r === 0 ? 'woodwork' : r === 1 ? 'blocked' : 'near_miss';
  }

  const atkAgents = isHomeAttack ? state.homeAgents : state.awayAgents;
  const defAgents = isHomeAttack ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isHomeAttack ? state.homeDoctrine : state.awayDoctrine;
  const takers = atkDoctrine.setPieceTakers;

  // On `save` events, matchEngine stores defending GK's id in `scorerId` and attacker's name in `scorerName`!
  const eventScorerId = ev.type === 'save' ? undefined : ev.scorerId;
  let preferredScorerId = eventScorerId;
  if (!preferredScorerId) {
    if (pattern === 'penalty_kick' && takers?.penaltyPlayerId) {
      preferredScorerId = takers.penaltyPlayerId;
    } else if (pattern === 'direct_free_kick' && takers?.directFkPlayerId) {
      preferredScorerId = takers.directFkPlayerId;
    }
  }
  const scorerIdx = findAgentSlotByIdentity(
    atkAgents,
    preferredScorerId,
    ev.scorerName,
    [8, 9, 10],
    nextSimRng(state),
    true,
  );

  let preferredAssistId = ev.assistId;
  if (pattern === 'corner_kick' && !preferredAssistId && takers?.cornerFkPlayerId) {
    preferredAssistId = takers.cornerFkPlayerId;
  }
  let assisterIdx = findAgentSlotByIdentity(
    atkAgents,
    preferredAssistId,
    ev.assistName,
    [5, 6, 7, 8],
    nextSimRng(state),
    true,
  );
  if (assisterIdx === scorerIdx) {
    assisterIdx = scorerIdx === 9 ? 7 : 6;
  }
  const defenderIdx = findAgentSlotByIdentity(
    defAgents,
    undefined,
    ev.contestDefenderName,
    [2, 3],
    nextSimRng(state),
    true,
  );

  // Choose flank side coherently with current ball Y so movement is natural
  const flankSide: 1 | -1 = state.ball.y < 0.5 ? -1 : 1;
  const shotAngle: ShotAngleType =
    ev.shotAngle ??
    (pattern === 'cut_inside_curler'
      ? 'far_post'
      : flankSide < 0
        ? 'acute_left'
        : 'acute_right');
  const pkDirection: 'left' | 'center' | 'right' =
    ev.pkDirection ??
    (seedNum % 3 === 0 ? 'left' : seedNum % 3 === 1 ? 'right' : 'center');
  const reboundOrigin: 'save' | 'woodwork' | 'blocked' =
    ev.reboundOrigin ??
    (seedNum % 3 === 0 ? 'save' : seedNum % 3 === 1 ? 'woodwork' : 'blocked');

  let targetY = 0.5;
  if (outcome === 'woodwork') {
    targetY = flankSide < 0 ? 0.405 : 0.595;
  } else if (pattern === 'penalty_kick') {
    targetY =
      pkDirection === 'left' ? 0.422 : pkDirection === 'right' ? 0.578 : 0.5;
  } else if (shotAngle === 'far_post') {
    targetY = flankSide < 0 ? 0.575 : 0.425;
  } else if (shotAngle === 'near_post') {
    targetY = flankSide < 0 ? 0.43 : 0.57;
  } else if (shotAngle === 'acute_left') {
    targetY = 0.44 + (seedNum % 3) * 0.014;
  } else if (shotAngle === 'acute_right') {
    targetY = 0.56 - (seedNum % 3) * 0.014;
  } else {
    targetY = 0.45 + ((seedNum % 5) / 4) * 0.1;
  }

  const isSetPiece =
    pattern === 'corner_kick' ||
    pattern === 'direct_free_kick' ||
    pattern === 'penalty_kick';

  let setPieceSpot: SimVec2 | null = null;
  if (pattern === 'penalty_kick') {
    setPieceSpot = { x: atkX(isHomeAttack, 0.885), y: 0.50 };
  } else if (pattern === 'corner_kick') {
    setPieceSpot = {
      x: atkX(isHomeAttack, 0.982),
      y: flankSide < 0 ? 0.036 : 0.964,
    };
  } else if (pattern === 'direct_free_kick') {
    setPieceSpot = {
      x: atkX(isHomeAttack, 0.745),
      y: flankSide < 0 ? 0.36 : 0.64,
    };
  }

  const minShotDepth = getMinShotDepthForCue(pattern, attackRoute);
  const scrambleRoll = nextSimRng(state);
  let scrambleMode: DirectorScrambleMode = 'none';
  if (pattern === 'rebound_finish') {
    scrambleMode =
      reboundOrigin === 'blocked' || scrambleRoll < 0.55
        ? 'goalmouth_scramble'
        : 'rebound';
  } else if (
    pattern === 'corner_kick' &&
    outcome !== 'var_offside' &&
    scrambleRoll < 0.36
  ) {
    scrambleMode = 'goalmouth_scramble';
  } else if (
    (pattern === 'cutback_finish' ||
      pattern === 'wing_cross_header' ||
      attackRoute === 'tiki_taka_triangle') &&
    outcome !== 'var_offside' &&
    scrambleRoll < 0.45
  ) {
    scrambleMode = 'tap_in';
  }
  const scrambleDuration =
    scrambleMode === 'goalmouth_scramble'
      ? 0.44 + nextSimRng(state) * 0.12
      : scrambleMode === 'rebound'
        ? 0.34 + nextSimRng(state) * 0.10
        : 0;

  state.thirdMan = null;
  state.handledEventKeys.add(entry.key);

  const cue: DirectorCueState = {
    key: entry.key,
    event: ev,
    isHomeAttack,
    pattern,
    attackRoute,
    outcome,
    scorerIdx,
    assisterIdx,
    defenderIdx,
    flankSide,
    shotAngle,
    pkDirection,
    reboundOrigin,
    targetY,
    stage: isSetPiece ? 'set_piece_setup' : 'approach',
    stageTimer: 0,
    stageDuration: isSetPiece ? 0.88 : 0.95,
    shotOrigin: setPieceSpot ?? { x: atkX(isHomeAttack, 0.84), y: targetY },
    shotControl: { x: atkX(isHomeAttack, 0.90), y: targetY },
    shotEnd: { x: atkX(isHomeAttack, 0.985), y: targetY },
    revealed: false,
    varOffsideLineX: atkX(isHomeAttack, 0.83),
    routeSubStep: 0,
    reboundTriggered: false,
    scrambleMode,
    scrambleTimer: 0,
    scrambleDuration,
    setPieceSpot,
    minShotDepth,
    staged: false,
    shotStyle: null,
  };

  state.director = cue;

  // Immediately stage whistle set-pieces so broadcast text & 2D pitch align 100%!
  if (isSetPiece && setPieceSpot) {
    stageSetPieceFormation(state, cue, setPieceSpot);
  }

  state.tacticalLabel = isSetPiece
    ? '세트피스'
    : scrambleMode === 'goalmouth_scramble'
      ? '문전 혼전'
      : scrambleMode === 'rebound'
        ? '세컨찬스'
        : attackRoute === 'low_block_counter' || attackRoute === 'gegenpress_steal'
          ? '역습 전환'
          : attackRoute === 'tiki_taka_triangle'
            ? '삼자 연계'
            : attackRoute === 'u_buildup_switch' || attackRoute === 'early_cross'
              ? '측면 전환'
              : '하프스페이스 침투';
  state.tacticalLabelTeamIsHome = isHomeAttack;
}

/**
 * Steps the Director state machine seamlessly alongside Steering physics & ball flight.
 * Enforces authentic set-piece staging, genuine counterattack runs, and strict shooting range!
 */
function stepDirectorCue(state: PitchSimState, dt: number) {
  const dirCue = state.director;
  if (!dirCue) return;

  dirCue.stageTimer += dt;
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const atkAgents = isH ? state.homeAgents : state.awayAgents;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const atkDoctrine = isH ? state.homeDoctrine : state.awayDoctrine;
  const defDoctrine = isH ? state.awayDoctrine : state.homeDoctrine;
  const scorer = atkAgents[dirCue.scorerIdx];
  const assister = atkAgents[dirCue.assisterIdx];
  const defender = defAgents[dirCue.defenderIdx];
  const defGk = defAgents[0];

  const flankY = fl < 0 ? 0.12 : 0.88;
  const halfSpaceY = fl < 0 ? 0.28 : 0.72;

  // Route-specific realistic launch & finishing targets (ALL finishing spots strictly inside minShotDepth!)
  let passerDest: SimVec2 = { x: atkX(isH, 0.66), y: halfSpaceY };
  let scorerDest: SimVec2 = { x: atkX(isH, 0.84), y: dirCue.targetY };
  let passFlightType: BallFlightType = 'through_ball';
  let passerMinLaunchDepth = 0.52;

  if (dirCue.pattern === 'corner_kick') {
    passerDest = dirCue.setPieceSpot ?? { x: atkX(isH, 0.982), y: fl < 0 ? 0.036 : 0.964 };
    scorerDest =
      dirCue.scrambleMode === 'goalmouth_scramble'
        ? { x: atkX(isH, 0.935), y: clamp(0.5 + fl * 0.04, 0.43, 0.57) }
        : { x: atkX(isH, 0.915), y: dirCue.targetY };
    passFlightType = 'cross';
    passerMinLaunchDepth = 0.95;
  } else if (dirCue.pattern === 'direct_free_kick') {
    passerDest = dirCue.setPieceSpot ?? { x: atkX(isH, 0.745), y: fl < 0 ? 0.36 : 0.64 };
    scorerDest = passerDest;
  } else if (dirCue.pattern === 'penalty_kick') {
    passerDest = dirCue.setPieceSpot ?? { x: atkX(isH, 0.885), y: 0.50 };
    scorerDest = passerDest;
  } else if (dirCue.pattern === 'rebound_finish') {
    passerDest = { x: atkX(isH, 0.79), y: halfSpaceY };
    // True 6-yard box poacher / scramble finish right in front of goal!
    scorerDest = {
      x: atkX(isH, dirCue.scrambleMode === 'goalmouth_scramble' ? 0.942 : 0.922),
      y: clamp(0.50 - fl * 0.045, 0.42, 0.58),
    };
    passFlightType = 'shot';
  } else if (dirCue.attackRoute === 'early_cross') {
    passerDest = { x: atkX(isH, 0.82), y: flankY };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.935), y: clamp(0.50 - fl * 0.04, 0.43, 0.57) }
        : { x: atkX(isH, 0.905), y: dirCue.targetY };
    passFlightType = 'cross';
    passerMinLaunchDepth = 0.68;
  } else if (dirCue.attackRoute === 'cutback') {
    passerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.955), y: fl < 0 ? 0.21 : 0.79 }
        : { x: atkX(isH, 0.938), y: fl < 0 ? 0.17 : 0.83 };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.932), y: 0.50 + fl * 0.03 }
        : { x: atkX(isH, 0.885), y: 0.50 + fl * 0.04 };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.82;
  } else if (dirCue.attackRoute === 'solo_dribble') {
    passerDest = { x: atkX(isH, 0.58), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.875), y: fl < 0 ? 0.43 : 0.57 };
    passFlightType = 'ground_pass';
  } else if (dirCue.attackRoute === 'cut_inside_curler') {
    passerDest = { x: atkX(isH, 0.66), y: flankY };
    scorerDest = { x: atkX(isH, 0.805), y: halfSpaceY };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.58;
  } else if (dirCue.attackRoute === 'long_range_cannon') {
    passerDest = { x: atkX(isH, 0.77), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.73), y: 0.50 + fl * 0.06 };
    passFlightType = 'ground_pass';
    passerMinLaunchDepth = 0.60;
  } else if (dirCue.attackRoute === 'u_buildup_switch') {
    passerDest = { x: atkX(isH, 0.56), y: fl < 0 ? 0.72 : 0.28 };
    scorerDest = { x: atkX(isH, 0.845), y: fl < 0 ? 0.26 : 0.74 };
    passFlightType = 'long_switch';
    passerMinLaunchDepth = 0.48;
  } else if (dirCue.attackRoute === 'low_block_counter') {
    // Authentic counter: win/launch from own half or halfway -> sprint into box before finishing!
    passerDest = { x: atkX(isH, 0.46), y: 0.50 };
    scorerDest = { x: atkX(isH, 0.865), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.34;
  } else if (dirCue.attackRoute === 'gegenpress_steal') {
    passerDest = { x: atkX(isH, 0.62), y: halfSpaceY };
    scorerDest = { x: atkX(isH, 0.87), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.52;
  } else if (dirCue.attackRoute === 'tiki_taka_triangle') {
    passerDest = { x: atkX(isH, 0.76), y: halfSpaceY };
    scorerDest =
      dirCue.scrambleMode === 'tap_in'
        ? { x: atkX(isH, 0.928), y: 0.50 + fl * 0.03 }
        : { x: atkX(isH, 0.875), y: 0.50 + fl * 0.03 };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.62;
  } else {
    passerDest = { x: atkX(isH, 0.65), y: 0.50 + fl * 0.08 };
    scorerDest = { x: atkX(isH, 0.875), y: dirCue.targetY };
    passFlightType = 'through_ball';
    passerMinLaunchDepth = 0.54;
  }

  // ── STAGE 1A: SET-PIECE SETUP (Ball locked cleanly on spot, zero tug-of-war!) ──
  if (dirCue.stage === 'set_piece_setup') {
    const spot = dirCue.setPieceSpot ?? passerDest;
    state.possessionIsHome = isH;
    // Keep ball strictly locked on the set-piece spot (ownerIdx = null prevents stepBallPhysics pulling it!)
    resetBallToSpot(state, spot.x, spot.y, null, null);

    if (dirCue.pattern === 'corner_kick') {
      // Subtle pre-kick jostling inside box while taker stands ready at corner flag
      applyAgentSteering({
        agent: scorer,
        targetX: atkX(isH, 0.855),
        targetY: clamp(dirCue.targetY - fl * 0.04, 0.28, 0.72),
        sprintDemand: 0.45,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
      });
    } else if (dirCue.pattern === 'penalty_kick') {
      // GK bounces subtly on goal line; kicker poised at run-up
      applyAgentSteering({
        agent: defGk,
        targetX: atkX(isH, 0.962),
        targetY: 0.5 + Math.sin(dirCue.stageTimer * 7) * 0.014,
        sprintDemand: 0.4,
        teammates: defAgents,
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
      });
    }

    if (dirCue.stageTimer >= dirCue.stageDuration) {
      dirCue.stage = 'execute_route';
      dirCue.stageTimer = 0;
      dirCue.stageDuration =
        dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick'
          ? 0.52
          : 1.05;
      dirCue.routeSubStep = 0;
    }
    return;
  }

  // ── STAGE 1B: OPEN-PLAY / COUNTER APPROACH ──
  if (dirCue.stage === 'approach') {
    const receiverIdx =
      dirCue.attackRoute === 'solo_dribble' ? dirCue.scorerIdx : dirCue.assisterIdx;
    const receiver = atkAgents[receiverIdx];
    const receiverTarget =
      dirCue.attackRoute === 'solo_dribble'
        ? { x: atkX(isH, 0.64), y: halfSpaceY }
        : passerDest;

    if (dirCue.routeSubStep === 0) {
      dirCue.routeSubStep = 1;
      state.possessionIsHome = isH;
      const fromX = state.ball.x;
      const fromY = state.ball.y;
      launchBallFlight({
        state,
        flightType: 'ground_pass',
        fromX,
        fromY,
        toX: lerp(receiver.x, receiverTarget.x, 0.42),
        toY: lerp(receiver.y, receiverTarget.y, 0.42),
        targetTeamIsHome: isH,
        targetIdx: receiverIdx,
        passerIsHome: isH,
        passerIdx: state.ball.ownerIdx ?? 5,
        speedOverride: 0.52,
      });
    }

    applyAgentSteering({
      agent: assister,
      targetX: passerDest.x,
      targetY: passerDest.y,
      sprintDemand: 1.0,
      teammates: atkAgents,
      doctrine: atkDoctrine,
      dt,
      speedBoost: 1.75,
    });
    applyAgentSteering({
      agent: scorer,
      targetX: lerp(scorer.x, scorerDest.x, 0.65),
      targetY: lerp(scorer.y, scorerDest.y, 0.65),
      sprintDemand: 1.0,
      teammates: atkAgents,
      doctrine: atkDoctrine,
      dt,
      speedBoost: 1.75,
    });

    const receivedByActor =
      state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === receiverIdx;
    if (receivedByActor || dirCue.stageTimer >= dirCue.stageDuration) {
      // Ensure the actor genuinely holds the ball when entering execute_route
      if (!receivedByActor && state.ball.flightProgress >= 0.95) {
        state.ball.ownerTeamIsHome = isH;
        state.ball.ownerIdx = receiverIdx;
        state.ball.flightType = 'carry';
      }
      dirCue.stage = 'execute_route';
      dirCue.stageTimer = 0;
      dirCue.stageDuration =
        dirCue.attackRoute === 'solo_dribble'
          ? 2.2
          : dirCue.pattern === 'rebound_finish'
            ? 2.4
            : dirCue.attackRoute === 'low_block_counter'
              ? 2.4
              : 2.0;
      dirCue.routeSubStep = 0;
    }
    return;
  }

  // ── STAGE 2: EXECUTE ROUTE (NEVER SHOOTS OUTSIDE REALISTIC SHOOTING RANGE!) ──
  if (dirCue.stage === 'execute_route') {
    // 1) Direct FK & PK: crisp run-up straight to exact setPieceSpot, then shoot from spot!
    if (dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick') {
      const spot = dirCue.setPieceSpot ?? scorerDest;
      // Keep ball locked on the spot until foot strikes it!
      resetBallToSpot(state, spot.x, spot.y, null, null);
      applyAgentSteering({
        agent: scorer,
        targetX: spot.x,
        targetY: spot.y,
        sprintDemand: 0.95,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.45,
      });
      const distToSpot = Math.hypot(scorer.x - spot.x, scorer.y - spot.y);
      if (distToSpot < 0.022 || dirCue.stageTimer >= dirCue.stageDuration) {
        triggerDirectorShot(state, dirCue, scorer);
      }
      return;
    }

    // 2) Corner Kick: cross from EXACT corner flag into penalty box -> header/volley OR 6-yard goalmouth scramble!
    if (dirCue.pattern === 'corner_kick') {
      const cornerSpot = dirCue.setPieceSpot ?? passerDest;
      if (dirCue.routeSubStep === 0) {
        dirCue.routeSubStep = 1;
        const firstDrop: SimVec2 =
          dirCue.scrambleMode === 'goalmouth_scramble'
            ? { x: atkX(isH, 0.918), y: clamp(0.5 + fl * 0.055, 0.40, 0.60) }
            : scorerDest;
        const ctrl: SimVec2 = {
          x: atkX(isH, 0.93),
          y: lerp(cornerSpot.y, firstDrop.y, 0.42),
        };
        launchBallFlight({
          state,
          flightType: 'cross',
          fromX: cornerSpot.x,
          fromY: cornerSpot.y,
          toX: firstDrop.x,
          toY: firstDrop.y,
          ctrlX: ctrl.x,
          ctrlY: ctrl.y,
          targetTeamIsHome: dirCue.scrambleMode === 'goalmouth_scramble' ? null : isH,
          targetIdx: dirCue.scrambleMode === 'goalmouth_scramble' ? null : scorer.slotIndex,
          passerIsHome: isH,
          passerIdx: assister.slotIndex,
          speedOverride: 0.44,
          maxArcZ: 0.85,
          arcColor: '#bae6fd',
        });
        state.runIndicators.push({
          from: { x: scorer.x, y: scorer.y },
          to: scorerDest,
          color: '#34d399',
          alpha: 0.72,
          isThirdMan: false,
        });
      }

      if (
        dirCue.scrambleMode === 'goalmouth_scramble' &&
        dirCue.routeSubStep === 1 &&
        state.ball.flightProgress >= 0.94
      ) {
        // First aerial duel knocks the ball loose inside the 6-yard box!
        dirCue.routeSubStep = 2;
        dirCue.scrambleTimer = 0;
        dirCue.reboundTriggered = true;
        state.stats.secondChanceScrambles += 1;
        state.tacticalLabel = '문전 혼전';
        state.tacticalLabelTeamIsHome = isH;
        state.impactRing = {
          x: state.ball.x,
          y: state.ball.y,
          alpha: 0.9,
          color: '#fbbf24',
        };
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: scorerDest.x,
          toY: scorerDest.y,
          targetTeamIsHome: isH,
          targetIdx: scorer.slotIndex,
          passerIsHome: !isH,
          passerIdx: defender?.slotIndex ?? 1,
          speedOverride: 0.34,
          maxArcZ: 0.28,
        });
      }

      if (dirCue.scrambleMode === 'goalmouth_scramble' && dirCue.routeSubStep === 2) {
        dirCue.scrambleTimer += dt;
        // 2 attackers + 2 defenders + GK crash the 6-yard loose ball
        const secondAtk = atkAgents.find(
          (a) => a.slotIndex !== 0 && a.slotIndex !== scorer.slotIndex && a.slotIndex !== assister.slotIndex,
        );
        const secondDef = defAgents.find(
          (d) => d.slotIndex !== 0 && d.slotIndex !== defender?.slotIndex,
        );
        if (secondAtk) {
          applyAgentSteering({
            agent: secondAtk,
            targetX: atkX(isH, 0.928),
            targetY: clamp(scorerDest.y + fl * 0.055, 0.38, 0.62),
            sprintDemand: 1.0,
            teammates: atkAgents,
            doctrine: atkDoctrine,
            dt,
            speedBoost: 1.55,
          });
        }
        if (secondDef) {
          applyAgentSteering({
            agent: secondDef,
            targetX: atkX(isH, 0.942),
            targetY: clamp(scorerDest.y - fl * 0.045, 0.38, 0.62),
            sprintDemand: 1.0,
            teammates: defAgents,
            doctrine: defDoctrine,
            dt,
            speedBoost: 1.55,
          });
        }
        applyAgentSteering({
          agent: defGk,
          targetX: atkX(isH, 0.962),
          targetY: clamp(state.ball.y, 0.42, 0.58),
          sprintDemand: 1.0,
          teammates: defAgents,
          doctrine: defDoctrine,
          dt,
          skipSeparation: true,
        });
      }

      applyAgentSteering({
        agent: scorer,
        targetX: scorerDest.x,
        targetY: scorerDest.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.75,
      });
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: lerp(defender.x, scorerDest.x + (isH ? 0.015 : -0.015), 0.72),
          targetY: lerp(defender.y, scorerDest.y + fl * 0.025, 0.72),
          sprintDemand: 0.95,
          teammates: defAgents,
          doctrine: defDoctrine,
          dt,
        });
      }

      const crossArrived =
        dirCue.scrambleMode === 'goalmouth_scramble'
          ? dirCue.routeSubStep === 2 &&
            (dirCue.scrambleTimer >= Math.min(0.45, dirCue.scrambleDuration) ||
              (state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex))
          : (state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex) ||
            state.ball.flightProgress >= 0.95;
      if (
        (crossArrived && isWithinShootingZone(isH, scorer.x, dirCue.minShotDepth)) ||
        dirCue.stageTimer >= dirCue.stageDuration
      ) {
        triggerDirectorShot(state, dirCue, scorer);
      }
      return;
    }

    // 3) Solo dribble: scorer carries & weaves past defender UNTIL inside shooting range!
    if (dirCue.attackRoute === 'solo_dribble') {
      state.ball.ownerTeamIsHome = isH;
      state.ball.ownerIdx = scorer.slotIndex;
      state.ball.flightType = 'carry';
      const prog = clamp(dirCue.stageTimer / 1.15, 0, 1);
      const zig = Math.sin(prog * Math.PI * 2.5) * 0.05 * fl;
      applyAgentSteering({
        agent: scorer,
        targetX: scorerDest.x,
        targetY: clamp(scorerDest.y + zig, 0.14, 0.86),
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.85,
      });
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: scorer.x + (isH ? -0.025 : 0.025),
          targetY: scorer.y + fl * 0.05,
          sprintDemand: 0.82,
          teammates: defAgents,
          doctrine: defDoctrine,
          dt,
        });
      }
      const inRange = isWithinShootingZone(isH, scorer.x, dirCue.minShotDepth);
      const nearDest = Math.hypot(scorer.x - scorerDest.x, scorer.y - scorerDest.y) < 0.055;
      if ((inRange && (nearDest || dirCue.stageTimer >= 0.95)) || dirCue.stageTimer >= dirCue.stageDuration) {
        triggerDirectorShot(state, dirCue, scorer);
      }
      return;
    }

    // 4) Rebound second-chance & Goalmouth Scramble:
    //    Sub-step 0: 1st shooter fires toward goal.
    //    Sub-step 1: 1st shot hits GK parry / post / defender block.
    //    Sub-step 2: Live 6-yard box loose-ball scramble (2 attackers + 2 defenders + GK crash box + optional ricochet).
    //    Sub-step 3: Scorer pounces on 2nd ball -> immediate decisive finish (zero stalling!).
    if (dirCue.pattern === 'rebound_finish') {
      const firstShooterTarget: SimVec2 = { x: atkX(isH, 0.79), y: halfSpaceY };
      const secondAtk = atkAgents.find(
        (a) => a.slotIndex !== 0 && a.slotIndex !== scorer.slotIndex && a.slotIndex !== assister.slotIndex,
      );
      const secondDef = defAgents.find(
        (d) => d.slotIndex !== 0 && d.slotIndex !== defender?.slotIndex,
      );

      if (dirCue.routeSubStep === 0) {
        state.ball.ownerTeamIsHome = isH;
        state.ball.ownerIdx = assister.slotIndex;
        state.ball.flightType = 'carry';
        applyAgentSteering({
          agent: assister,
          targetX: firstShooterTarget.x,
          targetY: firstShooterTarget.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.9,
        });
        applyAgentSteering({
          agent: scorer,
          targetX: scorerDest.x,
          targetY: scorerDest.y,
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          skipSeparation: true,
          speedBoost: 1.85,
        });
        if (
          isWithinShootingZone(isH, assister.x, 0.70) ||
          dirCue.stageTimer >= 0.85
        ) {
          dirCue.routeSubStep = 1;
          const deflectSpot: SimVec2 =
            dirCue.reboundOrigin === 'woodwork'
              ? { x: atkX(isH, 0.978), y: fl < 0 ? 0.42 : 0.58 }
              : dirCue.reboundOrigin === 'blocked'
                ? { x: atkX(isH, 0.895), y: 0.50 + fl * 0.04 }
                : { x: atkX(isH, 0.952), y: 0.50 + fl * 0.035 };
          const launchX = isWithinShootingZone(isH, assister.x, 0.70)
            ? assister.x
            : atkX(isH, 0.76);
          launchBallFlight({
            state,
            flightType: 'shot',
            fromX: launchX,
            fromY: assister.y,
            toX: deflectSpot.x,
            toY: deflectSpot.y,
            targetTeamIsHome: null,
            targetIdx: null,
            passerIsHome: isH,
            passerIdx: assister.slotIndex,
            speedOverride: 0.62,
          });
        }
        return;
      }

      if (dirCue.routeSubStep === 1 && state.ball.flightProgress >= 0.94) {
        dirCue.routeSubStep = 2;
        dirCue.scrambleTimer = 0;
        dirCue.reboundTriggered = true;
        state.stats.secondChanceScrambles += 1;
        state.tacticalLabel =
          dirCue.scrambleMode === 'goalmouth_scramble' ? '문전 혼전' : '세컨찬스';
        state.tacticalLabelTeamIsHome = isH;
        // Count the initial parried/blocked shot on live metrics so 2D matches scoreboard!
        recordLiveShotEvent(state, isH, {
          onTarget: dirCue.reboundOrigin === 'save',
          isSave: dirCue.reboundOrigin === 'save',
          isGoal: false,
          xgDelta: 0.08,
        });
        state.impactRing = {
          x: state.ball.x,
          y: state.ball.y,
          alpha: 0.95,
          color:
            dirCue.reboundOrigin === 'woodwork'
              ? '#fb923c'
              : dirCue.reboundOrigin === 'blocked'
                ? '#fbbf24'
                : '#38bdf8',
        };
        const bounceTarget: SimVec2 =
          dirCue.scrambleMode === 'goalmouth_scramble'
            ? {
                x: atkX(isH, 0.922),
                y: clamp(0.50 + fl * 0.035, 0.42, 0.58),
              }
            : scorerDest;
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: state.ball.x,
          fromY: state.ball.y,
          toX: bounceTarget.x,
          toY: bounceTarget.y,
          targetTeamIsHome:
            dirCue.scrambleMode === 'goalmouth_scramble' ? null : isH,
          targetIdx:
            dirCue.scrambleMode === 'goalmouth_scramble'
              ? null
              : scorer.slotIndex,
          passerIsHome: !isH,
          passerIdx: 0,
          speedOverride: 0.40,
          maxArcZ: 0.34,
        });
      }

      // Goalmouth scramble secondary ricochet inside 6-yard box before scorer pounces!
      if (
        dirCue.routeSubStep === 2 &&
        dirCue.scrambleMode === 'goalmouth_scramble'
      ) {
        dirCue.scrambleTimer += dt;
        if (state.ball.flightProgress >= 0.92 || dirCue.scrambleTimer >= 0.22) {
          dirCue.routeSubStep = 3;
          state.impactRing = {
            x: state.ball.x,
            y: state.ball.y,
            alpha: 0.82,
            color: '#fbbf24',
          };
          launchBallFlight({
            state,
            flightType: 'loose',
            fromX: state.ball.x,
            fromY: state.ball.y,
            toX: scorerDest.x,
            toY: scorerDest.y,
            targetTeamIsHome: isH,
            targetIdx: scorer.slotIndex,
            passerIsHome: !isH,
            passerIdx: defender?.slotIndex ?? 1,
            speedOverride: 0.44,
            maxArcZ: 0.16,
          });
        }
      }

      // All nearby box actors crash the 6-yard box aggressively!
      applyAgentSteering({
        agent: scorer,
        targetX: scorerDest.x,
        targetY: scorerDest.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 2.0,
      });
      if (secondAtk) {
        applyAgentSteering({
          agent: secondAtk,
          targetX: atkX(isH, 0.915),
          targetY: clamp(0.50 + fl * 0.07, 0.36, 0.64),
          sprintDemand: 1.0,
          teammates: atkAgents,
          doctrine: atkDoctrine,
          dt,
          speedBoost: 1.65,
        });
      }
      if (defender) {
        applyAgentSteering({
          agent: defender,
          targetX: atkX(isH, 0.935),
          targetY: clamp(scorerDest.y + fl * 0.03, 0.38, 0.62),
          sprintDemand: 1.0,
          teammates: defAgents,
          doctrine: defDoctrine,
          dt,
          speedBoost: 1.65,
        });
      }
      if (secondDef) {
        applyAgentSteering({
          agent: secondDef,
          targetX: atkX(isH, 0.948),
          targetY: clamp(scorerDest.y - fl * 0.04, 0.38, 0.62),
          sprintDemand: 1.0,
          teammates: defAgents,
          doctrine: defDoctrine,
          dt,
          speedBoost: 1.65,
        });
      }
      applyAgentSteering({
        agent: defGk,
        targetX: atkX(isH, 0.964),
        targetY: clamp(state.ball.y, 0.42, 0.58),
        sprintDemand: 1.0,
        teammates: defAgents,
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
      });

      const finalReadyStep =
        dirCue.scrambleMode === 'goalmouth_scramble' ? 3 : 2;
      const reboundReady =
        dirCue.routeSubStep >= finalReadyStep &&
        ((state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex) ||
          state.ball.flightProgress >= 0.92);
      if (
        (reboundReady && isWithinShootingZone(isH, scorer.x, dirCue.minShotDepth)) ||
        dirCue.stageTimer >= dirCue.stageDuration
      ) {
        triggerDirectorShot(state, dirCue, scorer);
      }
      return;
    }

    // 5) Standard open-play & counterattack assisted routes:
    //    Sub-step 0: Assister carries/reaches route launch depth, then delivers pass/cross/through-ball.
    //    Sub-step 1: Pass flies ahead while scorer sprints to scorerDest.
    //    Sub-step 2: If scorer collected pass before minShotDepth (e.g. counterattack!), scorer drives into shooting zone first!
    if (dirCue.routeSubStep === 0) {
      state.ball.ownerTeamIsHome = isH;
      state.ball.ownerIdx = assister.slotIndex;
      state.ball.flightType = 'carry';
      applyAgentSteering({
        agent: assister,
        targetX: passerDest.x,
        targetY: passerDest.y,
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        speedBoost: 1.85,
      });
      applyAgentSteering({
        agent: scorer,
        targetX: lerp(scorer.x, scorerDest.x, 0.72),
        targetY: lerp(scorer.y, scorerDest.y, 0.72),
        sprintDemand: 1.0,
        teammates: atkAgents,
        doctrine: atkDoctrine,
        dt,
        skipSeparation: true,
        speedBoost: 1.85,
      });

      const assisterInLaunchZone =
        getAttackDepth(isH, assister.x) >= passerMinLaunchDepth;
      if (assisterInLaunchZone || dirCue.stageTimer >= 0.78) {
        dirCue.routeSubStep = 1;
        // For fast counters, lead the pass into space ahead of scorer so scorer drives cleanly into box!
        const passTarget: SimVec2 =
          dirCue.attackRoute === 'low_block_counter' &&
          getAttackDepth(isH, scorer.x) < 0.62
            ? {
                x: atkX(isH, Math.min(0.84, getAttackDepth(isH, scorer.x) + 0.22)),
                y: lerp(scorer.y, scorerDest.y, 0.65),
              }
            : scorerDest;
        const ctrl: SimVec2 =
          passFlightType === 'cross'
            ? { x: atkX(isH, 0.87), y: lerp(assister.y, passTarget.y, 0.45) }
            : passFlightType === 'long_switch'
              ? { x: (assister.x + passTarget.x) * 0.5, y: 0.5 }
              : { x: (assister.x + passTarget.x) * 0.5, y: (assister.y + passTarget.y) * 0.5 };
        launchBallFlight({
          state,
          flightType: passFlightType,
          fromX: assister.x,
          fromY: assister.y,
          toX: passTarget.x,
          toY: passTarget.y,
          ctrlX: ctrl.x,
          ctrlY: ctrl.y,
          targetTeamIsHome: isH,
          targetIdx: scorer.slotIndex,
          passerIsHome: isH,
          passerIdx: assister.slotIndex,
          speedOverride: passFlightType === 'cross' ? 0.44 : 0.50,
          arcColor:
            passFlightType === 'cross'
              ? '#bae6fd'
              : passFlightType === 'long_switch'
                ? '#38bdf8'
                : '#34d399',
        });
        state.runIndicators.push({
          from: { x: scorer.x, y: scorer.y },
          to: scorerDest,
          color: '#34d399',
          alpha: 0.72,
          isThirdMan: dirCue.attackRoute === 'tiki_taka_triangle',
        });
      }
      return;
    }

    // Sub-step 1 (pass in flight) & Sub-step 2 (scorer carrying into shooting zone)
    applyAgentSteering({
      agent: scorer,
      targetX: scorerDest.x,
      targetY: scorerDest.y,
      sprintDemand: 1.0,
      teammates: atkAgents,
      doctrine: atkDoctrine,
      dt,
      skipSeparation: true,
      speedBoost: 1.9,
    });
    if (defender) {
      applyAgentSteering({
        agent: defender,
        targetX: lerp(defender.x, scorerDest.x + (isH ? 0.025 : -0.025), 0.7),
        targetY: lerp(defender.y, scorerDest.y + fl * 0.03, 0.7),
        sprintDemand: 0.92,
        teammates: defAgents,
        doctrine: defDoctrine,
        dt,
      });
    }

    const ballWithScorer =
      state.ball.ownerTeamIsHome === isH && state.ball.ownerIdx === scorer.slotIndex;
    const passDone = ballWithScorer || state.ball.flightProgress >= 0.96;

    if (passDone && dirCue.routeSubStep === 1) {
      // Transition cleanly to sub-step 2: scorer carries ball into shooting range if not there yet!
      dirCue.routeSubStep = 2;
      state.ball.ownerTeamIsHome = isH;
      state.ball.ownerIdx = scorer.slotIndex;
      state.ball.flightType = 'carry';
    }

    const inShootingZone = isWithinShootingZone(isH, scorer.x, dirCue.minShotDepth);
    if (
      (dirCue.routeSubStep === 2 && inShootingZone) ||
      dirCue.stageTimer >= dirCue.stageDuration
    ) {
      triggerDirectorShot(state, dirCue, scorer);
    }
    return;
  }

  if (dirCue.stage === 'shot_flight') {
    // GK dives toward shot (or wrong corner on scored PK)
    const gkDiveY =
      dirCue.pattern === 'penalty_kick' && dirCue.outcome === 'goal'
        ? dirCue.pkDirection === 'center'
          ? 0.435
          : dirCue.targetY < 0.5
            ? 0.565
            : 0.435
        : dirCue.targetY;
    if (defGk) {
      setAgentPose(defGk, 'gk_dive', 0.42, 'none');
      applyAgentSteering({
        agent: defGk,
        targetX: atkX(isH, 0.955),
        targetY: gkDiveY,
        sprintDemand: 1.0,
        teammates: defAgents,
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
      });
    }

    if (dirCue.outcome === 'blocked' && defender) {
      applyAgentSteering({
        agent: defender,
        targetX: dirCue.shotEnd.x,
        targetY: dirCue.shotEnd.y,
        sprintDemand: 1.0,
        teammates: defAgents,
        doctrine: defDoctrine,
        dt,
        skipSeparation: true,
      });
    }

    if (
      state.ball.flightProgress >= 1 - 1e-6 ||
      dirCue.stageTimer >= dirCue.stageDuration + 0.08
    ) {
      if (state.ball.flightType === 'shot') {
        const arrivalErr = Math.hypot(
          state.ball.x - dirCue.shotEnd.x,
          state.ball.y - dirCue.shotEnd.y,
        );
        if (arrivalErr > state.stats.maxDirectorShotArrivalError) {
          state.stats.maxDirectorShotArrivalError = arrivalErr;
        }
      }
      // Exact impact frame -> REVEAL outcome (zero premature spoilers!)
      dirCue.stage = 'reveal';
      dirCue.stageTimer = 0;
      dirCue.stageDuration = dirCue.outcome === 'var_offside' ? 1.85 : 1.55;
      dirCue.revealed = true;
      state.revealedEventKeys.add(dirCue.key);
      state.localPaceMult = 1.0;

      if (dirCue.outcome === 'goal') {
        if (scorer) {
          setAgentPose(scorer, 'celebrate', 1.5, 'none');
        }
        if (isH) state.homeGoalsLive += 1;
        else state.awayGoalsLive += 1;
        recordLiveShotEvent(state, isH, {
          onTarget: true,
          isSave: false,
          isGoal: true,
          xgDelta:
            dirCue.pattern === 'penalty_kick'
              ? 0.78
              : dirCue.scrambleMode === 'tap_in' || dirCue.pattern === 'rebound_finish'
                ? 0.42
                : 0.28,
        });
        // Immediately update late-game Game State Urgency when score changes!
        refreshLiveUrgencyDoctrines(state);
        state.goalRipple = { side: isH ? 'right' : 'left', intensity: 1.0 };
        state.pitchFlashAlpha = 0.22;
        resetBallToSpot(state, atkX(isH, 0.996), dirCue.targetY, null, null);
      } else if (dirCue.outcome === 'var_offside') {
        state.goalRipple = { side: isH ? 'right' : 'left', intensity: 0.75 };
        resetBallToSpot(state, atkX(isH, 0.994), dirCue.targetY, null, null);
      } else if (dirCue.outcome === 'save') {
        recordLiveShotEvent(state, isH, {
          onTarget: true,
          isSave: true,
          isGoal: false,
          xgDelta: dirCue.pattern === 'penalty_kick' ? 0.78 : 0.22,
        });
        state.impactRing = {
          x: dirCue.shotEnd.x,
          y: dirCue.shotEnd.y,
          alpha: 1.0,
          color: '#38bdf8',
        };
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: dirCue.shotEnd.x,
          fromY: dirCue.shotEnd.y,
          toX: atkX(isH, 0.80),
          toY: dirCue.targetY < 0.5 ? 0.22 : 0.78,
          targetTeamIsHome: !isH,
          targetIdx: 1,
          passerIsHome: !isH,
          passerIdx: 0,
          speedOverride: 0.30,
          maxArcZ: 0.35,
        });
      } else if (dirCue.outcome === 'woodwork') {
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.16,
        });
        state.impactRing = {
          x: atkX(isH, 0.985),
          y: dirCue.targetY,
          alpha: 1.0,
          color: '#fb923c',
        };
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: atkX(isH, 0.985),
          fromY: dirCue.targetY,
          toX: atkX(isH, 0.82),
          toY: dirCue.targetY < 0.5 ? 0.28 : 0.72,
          targetTeamIsHome: !isH,
          targetIdx: 2,
          passerIsHome: !isH,
          passerIdx: 2,
          speedOverride: 0.32,
          maxArcZ: 0.62,
        });
      } else if (dirCue.outcome === 'blocked') {
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.11,
        });
        state.impactRing = {
          x: dirCue.shotEnd.x,
          y: dirCue.shotEnd.y,
          alpha: 1.0,
          color: '#fbbf24',
        };
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: dirCue.shotEnd.x,
          fromY: dirCue.shotEnd.y,
          toX: atkX(isH, 0.76),
          toY: dirCue.targetY < 0.5 ? 0.25 : 0.75,
          targetTeamIsHome: !isH,
          targetIdx: 4,
          passerIsHome: !isH,
          passerIdx: dirCue.defenderIdx,
          speedOverride: 0.30,
          maxArcZ: 0.30,
        });
      } else {
        // near_miss
        recordLiveShotEvent(state, isH, {
          onTarget: false,
          isSave: false,
          isGoal: false,
          xgDelta: 0.12,
        });
        launchBallFlight({
          state,
          flightType: 'loose',
          fromX: dirCue.shotEnd.x,
          fromY: dirCue.shotEnd.y,
          toX: atkX(isH, 0.995),
          toY: dirCue.targetY < 0.5 ? 0.31 : 0.69,
          targetTeamIsHome: !isH,
          targetIdx: 0,
          passerIsHome: isH,
          passerIdx: dirCue.scorerIdx,
          speedOverride: 0.32,
        });
      }
    }
    return;
  }

  if (dirCue.stage === 'reveal') {
    if (dirCue.stageTimer >= dirCue.stageDuration) {
      // Hand cleanly back to autonomous play (conceding team restarts from center on goal!)
      const wasGoal = dirCue.outcome === 'goal';
      state.director = null;
      state.goalRipple = null;
      state.localPaceMult = 1.0;

      if (wasGoal) {
        const restartHome = !isH;
        const restartAgents = restartHome ? state.homeAgents : state.awayAgents;
        const mid = restartAgents[6] ?? restartAgents[5];
        state.possessionIsHome = restartHome;
        placeAgentForSetPiece(mid, 0.5, 0.5, restartHome ? 0 : Math.PI);
        resetBallToSpot(state, 0.5, 0.5, restartHome, mid.slotIndex);
        state.tacticalLabel = '후방 빌드업';
        state.tacticalLabelTeamIsHome = restartHome;
      } else {
        // Defending team collects & builds up
        state.possessionIsHome = !isH;
        state.tacticalLabel = '후방 빌드업';
        state.tacticalLabelTeamIsHome = !isH;
      }
      state.carrierHoldTimer = 0;
      state.recycleCount = 0;
      state.stallPassCount = 0;
      state.possessionStallTime = 0;
      state.pressTriggerTimer = 0;
    }
  }
}

function triggerDirectorShot(
  state: PitchSimState,
  dirCue: DirectorCueState,
  scorer: PlayerAgentState,
) {
  const isH = dirCue.isHomeAttack;
  const fl = dirCue.flankSide;
  const defAgents = isH ? state.awayAgents : state.homeAgents;
  const defGk = defAgents[0];

  // Enforce hard physical shooting-zone invariant:
  // 1) PK & Direct FK ALWAYS strike from exact setPieceSpot.
  // 2) Open play & Corner ALWAYS strike from within realistic shooting range (>= minShotDepth, never behind halfway!).
  let origin: SimVec2;
  if (
    (dirCue.pattern === 'penalty_kick' || dirCue.pattern === 'direct_free_kick') &&
    dirCue.setPieceSpot
  ) {
    origin = { x: dirCue.setPieceSpot.x, y: dirCue.setPieceSpot.y };
  } else {
    const rawDepth = getAttackDepth(isH, scorer.x);
    if (rawDepth < dirCue.minShotDepth) {
      const safeX = atkX(isH, dirCue.minShotDepth);
      scorer.x = safeX;
      scorer.prevX = safeX;
    }
    origin = { x: scorer.x, y: scorer.y };
  }

  const endX =
    dirCue.outcome === 'blocked'
      ? atkX(isH, Math.max(0.885, Math.min(0.955, getAttackDepth(isH, origin.x) + 0.03)))
      : dirCue.outcome === 'save'
        ? atkX(isH, 0.96)
        : dirCue.outcome === 'woodwork'
          ? atkX(isH, 0.985)
          : atkX(isH, 0.99);
  const endY =
    dirCue.outcome === 'near_miss'
      ? dirCue.targetY < 0.5
        ? 0.34
        : 0.66
      : dirCue.targetY;
  const end: SimVec2 = { x: endX, y: endY };

  const isPointBlank =
    getAttackDepth(isH, origin.x) >= 0.91 ||
    dirCue.scrambleMode === 'tap_in' ||
    dirCue.scrambleMode === 'goalmouth_scramble';

  const shotStyle =
    dirCue.shotStyle ??
    selectShotStyle({
      state,
      shooter: scorer,
      origin,
      defGk,
      isAerialCross:
        dirCue.pattern === 'wing_cross_header' || dirCue.pattern === 'corner_kick',
      isCutback: dirCue.pattern === 'cutback_finish',
      isDirectFk: dirCue.pattern === 'direct_free_kick',
      isBreakaway1v1:
        dirCue.pattern === 'through_ball_1v1' || dirCue.attackRoute === 'solo_dribble',
      allowGkRound:
        dirCue.outcome === 'goal' &&
        (dirCue.pattern === 'through_ball_1v1' || dirCue.attackRoute === 'solo_dribble'),
    });

  if (shotStyle === 'gk_round_dribble') {
    scorer.y = clamp(scorer.y + fl * 0.032, 0.36, 0.64);
    scorer.prevY = scorer.y;
    origin = {
      x: clamp(scorer.x + (isH ? 0.015 : -0.015), 0.04, 0.96),
      y: scorer.y,
    };
    triggerPitchCallout(state, 'GK 제치기', scorer.x, scorer.y, isH, 'feint_ghost', 1.1);
  }

  const shotDur = isPointBlank ? 0.54 : 0.86;
  const solved = launchBallisticShot({
    state,
    shotStyle,
    shooter: scorer,
    fromX: origin.x,
    fromY: origin.y,
    toX: end.x,
    toY: end.y,
    targetTeamIsHome: null,
    targetIdx: null,
    duration: shotDur,
    flankSide: fl,
    arcColor: '#fef08a',
  });

  dirCue.shotStyle = shotStyle;
  dirCue.shotOrigin = origin;
  dirCue.shotControl = { x: solved.ctrlX, y: solved.ctrlY };
  dirCue.shotEnd = end;
  dirCue.stage = 'shot_flight';
  dirCue.stageTimer = 0;
  dirCue.stageDuration = solved.duration;
  state.localPaceMult = isPointBlank ? 0.86 : 0.78;
}

/**
 * Steps the entire 22-player + ball simulation forward by one step.
 * Ball physics & skills delegate to pitchSkillBallPhysics.ts; tactical AI & steering delegate to pitchTacticalAiEngine.ts.
 */
export function stepPitchSim(state: PitchSimState, dt: number = FIXED_DT) {
  if (state.completed) return;

  const effDt = dt * state.localPaceMult;
  state.simTime += effDt;

  // Decay visual overlays, cooldowns, callouts, and gegenpress timers
  if (state.passArc) {
    state.passArc.ttl -= dt;
    if (state.passArc.ttl <= 0) state.passArc = null;
    else state.passArc.alpha = clamp((state.passArc.ttl / state.passArc.maxTtl) * 0.55, 0, 0.65);
  }
  if (state.impactRing) {
    state.impactRing.alpha = Math.max(0, state.impactRing.alpha - dt * 1.4);
    if (state.impactRing.alpha <= 0.01) state.impactRing = null;
  }
  if (state.goalRipple) {
    state.goalRipple.intensity = Math.max(0, state.goalRipple.intensity - dt * 0.85);
    if (state.goalRipple.intensity <= 0.01) state.goalRipple = null;
  }
  if (state.pitchFlashAlpha > 0) {
    state.pitchFlashAlpha = Math.max(0, state.pitchFlashAlpha - dt * 0.45);
  }
  if (state.activeCallout) {
    state.activeCallout.ttl -= dt;
    if (state.activeCallout.ttl <= 0) state.activeCallout = null;
  }
  if (state.homeSkillTeamCooldown > 0) {
    state.homeSkillTeamCooldown = Math.max(0, state.homeSkillTeamCooldown - effDt);
  }
  if (state.awaySkillTeamCooldown > 0) {
    state.awaySkillTeamCooldown = Math.max(0, state.awaySkillTeamCooldown - effDt);
  }
  if (state.homeGegenpressTimer > 0) {
    state.homeGegenpressTimer = Math.max(0, state.homeGegenpressTimer - effDt);
  }
  if (state.awayGegenpressTimer > 0) {
    state.awayGegenpressTimer = Math.max(0, state.awayGegenpressTimer - effDt);
  }
  if (
    state.oneTwoWall.active &&
    (state.simTime > state.oneTwoWall.expiresAt ||
      state.oneTwoWall.isHome !== state.possessionIsHome)
  ) {
    state.oneTwoWall.active = false;
  }
  state.runIndicators = [];

  // Advance match minute clock (gently paused while a Director highlight finishes right on its minute)
  const clockRate = state.director
    ? 0.08 / SIM_SECONDS_PER_MATCH_MINUTE
    : 1 / SIM_SECONDS_PER_MATCH_MINUTE;
  state.matchMinuteFloat = Math.min(
    state.endMinute,
    state.matchMinuteFloat + dt * clockRate,
  );

  // Periodically refresh live stamina AND late-game urgency doctrines every integer match minute
  const intMin = Math.floor(state.matchMinuteFloat);
  if (intMin > state.lastStaminaSyncMinute) {
    state.lastStaminaSyncMinute = intMin;
    refreshLiveUrgencyDoctrines(state);
    for (let i = 0; i < 11; i += 1) {
      state.homeAgents[i].staminaPct = computeAgentLiveStamina(
        state.homeAgents[i].profile,
        state.homeDoctrine,
        intMin,
      );
      state.awayAgents[i].staminaPct = computeAgentLiveStamina(
        state.awayAgents[i].profile,
        state.awayDoctrine,
        intMin,
      );
    }
  }

  // Trigger upcoming matchEngine highlight smoothly ~1.25 minutes ahead
  if (!state.director) {
    const upcoming = state.scheduledEvents.find(
      ({ key, event }) =>
        !state.handledEventKeys.has(key) &&
        (event.type === 'goal' ||
          event.type === 'save' ||
          event.type === 'chance' ||
          event.type === 'var_offside') &&
        event.minute >= state.startMinute &&
        event.minute <= state.endMinute &&
        state.matchMinuteFloat >= Math.max(state.startMinute + 0.35, event.minute - 1.15),
    );
    if (upcoming) {
      activateDirectorCue(state, upcoming);
    }
  }

  // Update transition window & active pressing trigger timer
  if (state.transitionTimer > 0) {
    state.transitionTimer = Math.max(0, state.transitionTimer - effDt);
    if (state.transitionTimer === 0) state.transitionTeamIsHome = null;
  }
  if (state.pressTriggerTimer > 0) {
    state.pressTriggerTimer = Math.max(0, state.pressTriggerTimer - effDt);
  }

  // Track open-play possession stall duration (only when stalling without progression or dwelling on the ball)
  if (!state.director && state.ball.ownerTeamIsHome !== null && state.ball.ownerIdx !== null) {
    if (state.stallPassCount >= 1 || state.carrierHoldTimer > 0.65) {
      state.possessionStallTime += effDt;
    }
    if (state.possessionStallTime >= 3.0 && state.pressTriggerTimer <= 0.1) {
      state.pressTriggerTimer = 2.0;
      state.stats.pressingTriggersFired += 1;
    }
  }

  // Update Third-Man Run timeout safety
  if (state.thirdMan) {
    state.thirdMan.timer += effDt;
    if (state.thirdMan.timer > 3.2 || state.thirdMan.teamIsHome !== state.possessionIsHome) {
      state.thirdMan = null;
    }
  }

  // Step Director if active
  if (state.director) {
    stepDirectorCue(state, effDt);
  }

  // Step active 1v1 skill move kinematics before ball physics
  if (state.activeSkillMove) {
    stepActiveSkillMove(state, effDt);
  }

  // Step Ball Physics (micro-substepped 2.5D Magnus + gravity + bounce + rondo cadence)
  stepBallPhysics(state, effDt, computeCarrierDecisionDelay);

  // Enforce penalty/6-yard box freeze guard & orphaned loose-ball resolver
  enforcePenaltyBoxFreezeGuard(state, effDt);

  // Carrier decision timer, reactive press release & pressing turnover in open play
  if (!state.director && state.ball.ownerTeamIsHome !== null && state.ball.ownerIdx !== null) {
    state.carrierHoldTimer += effDt;

    const carrierIsHome = state.ball.ownerTeamIsHome;
    const carrier = (carrierIsHome ? state.homeAgents : state.awayAgents)[state.ball.ownerIdx];
    const defenders = carrierIsHome ? state.awayAgents : state.homeAgents;
    const atkDoc = carrierIsHome ? state.homeDoctrine : state.awayDoctrine;
    const defDoc = carrierIsHome ? state.awayDoctrine : state.homeDoctrine;

    let closestDef: PlayerAgentState | null = null;
    let closestDefDist = 999;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y);
      if (d < closestDefDist) {
        closestDefDist = d;
        closestDef = defenders[i];
      }
    }

    const activePressBoost =
      (state.pressTriggerTimer > 0 ? 0.28 : 0) +
      Math.max(0, state.stallPassCount - 1) * 0.14;
    const tackleReach = state.pressTriggerTimer > 0 ? 0.042 : 0.036;

    if (
      !state.activeSkillMove &&
      closestDef &&
      closestDefDist < tackleReach &&
      carrier.slotIndex !== 0 &&
      state.carrierHoldTimer > 0.24
    ) {
      const targetPoss = carrierIsHome
        ? state.targetHomePossession / 100
        : 1 - state.targetHomePossession / 100;
      const defSkill = (closestDef.profile.attrs.def + closestDef.profile.attrs.phy) * 0.5;
      const atkSkill = (carrier.profile.attrs.dri + carrier.profile.attrs.phy) * 0.5;
      let rolePressDelta = 0;
      if (carrier.profile.assignedRole || carrier.profile.isFocalPoint) {
        if (carrier.profile.roleMatchupEdge < 0) {
          rolePressDelta += Math.abs(carrier.profile.roleMatchupEdge) * 0.36;
        } else if (carrier.profile.roleMatchupEdge > 0) {
          rolePressDelta -= carrier.profile.roleMatchupEdge * 0.16;
        }
        if (carrier.profile.roleSuitability < 0.68) {
          rolePressDelta += (0.68 - carrier.profile.roleSuitability) * 0.65;
        }
      }
      const stealProbPerSec = clamp(
        0.55 +
          (defSkill - atkSkill) * 0.015 +
          defDoc.zonePressEdge * 0.25 +
          defDoc.attackUrgency * 0.25 +
          activePressBoost +
          rolePressDelta -
          atkDoc.composure * 0.22 +
          (0.55 - targetPoss) * 0.45,
        0.15,
        2.15,
      );
      if (nextSimRng(state) < stealProbPerSec * effDt) {
        setAgentPose(closestDef, 'slide_tackle', 0.32, 'none');
        state.ball.ownerTeamIsHome = !carrierIsHome;
        state.ball.ownerIdx = closestDef.slotIndex;
        state.ball.lastTouchTeamIsHome = !carrierIsHome;
        state.ball.lastTouchIdx = closestDef.slotIndex;
        state.ball.trail = [];
        state.possessionIsHome = !carrierIsHome;
        state.lastPasserIsHome = null;
        state.lastPasserIdx = null;
        state.oneTwoWall.active = false;
        state.laPausaActive = false;
        state.carrierHoldTimer = 0;
        state.carrierDecisionDelay = Math.max(
          0.24,
          (0.48 - defDoc.attackUrgency * 0.14) / defDoc.tempo,
        );
        state.recycleCount = 0;
        state.stallPassCount = 0;
        state.possessionStallTime = 0;
        state.pressTriggerTimer = 0;
        state.thirdMan = null;
        state.transitionTimer = 3.2;
        state.transitionTeamIsHome = !carrierIsHome;
        if (carrierIsHome) state.homeGegenpressTimer = 3.0;
        else state.awayGegenpressTimer = 3.0;
        state.tacticalLabel =
          defDoc.tactic === 'gegenpressing' ||
          defDoc.managerTraitId === 'gegenpress_guru' ||
          defDoc.attackUrgency >= 0.55
            ? '전방 압박'
            : '역습 전환';
        state.tacticalLabelTeamIsHome = !carrierIsHome;
        state.stats.interceptions += 1;
      }
    }

    // Reactive early press-release ONLY when not forced-frozen (carrierDecisionDelay < 2.5) and not Regista hold
    const reactivePressRelease =
      !state.activeSkillMove &&
      !state.laPausaActive &&
      state.carrierDecisionDelay < 2.5 &&
      closestDefDist < 0.062 &&
      state.carrierHoldTimer >= 0.24 &&
      carrier.profile.carrierHoldMult <= 1.05 &&
      carrier.slotIndex !== 0;

    if (
      !state.activeSkillMove &&
      (state.carrierHoldTimer >= state.carrierDecisionDelay || reactivePressRelease)
    ) {
      executeCarrierUtilityDecision(state, recordLiveShotEvent);
    }
  }

  // ── Update all 22 Player Agents via 5-Layer Tactical Steering + Cached Formations ──
  const shotShare =
    (state.homeShotsTarget + 1.5) /
    Math.max(3, state.homeShotsTarget + state.awayShotsTarget + 3);
  const xgShare =
    (state.homeXgTarget + 0.3) /
    Math.max(0.6, state.homeXgTarget + state.awayXgTarget + 0.6);
  const territorialHome =
    (state.targetHomePossession / 100) * 0.52 + shotShare * 0.24 + xgShare * 0.24;
  const territorialShiftX = (territorialHome - 0.5) * 0.24;

  updateTeamAgentsTactical({
    state,
    isHome: true,
    effDt,
    territorialShiftX,
  });
  updateTeamAgentsTactical({
    state,
    isHome: false,
    effDt,
    territorialShiftX,
  });

  // Sync live 2D possession / shots / SOT / saves / xG with pitch state
  updateLiveMetrics(state, effDt, false);

  // Check half completion (only when no active Director highlight is still playing)
  if (state.matchMinuteFloat >= state.endMinute && !state.director) {
    // Make sure any remaining event right at endMinute was handled
    const remainingHighlight = state.scheduledEvents.find(
      ({ key, event }) =>
        !state.handledEventKeys.has(key) &&
        (event.type === 'goal' ||
          event.type === 'save' ||
          event.type === 'chance' ||
          event.type === 'var_offside') &&
        event.minute >= state.startMinute &&
        event.minute <= state.endMinute,
    );
    if (remainingHighlight) {
      activateDirectorCue(state, remainingHighlight);
    } else {
      updateLiveMetrics(state, 0, true);
      state.completed = true;
    }
  }
}

/**
 * Helper to detect championship final match theme from competition metadata.
 */
export function resolvePitchFinalTheme(params: {
  competition?: 'league' | 'cup' | 'ucl';
  competitionLabel?: string;
  explicitFinal?: boolean;
}): 'none' | 'cup_final' | 'ucl_final' {
  const { competition, competitionLabel = '', explicitFinal = false } = params;
  const labelIsFinal =
    competitionLabel.includes('결승') && !competitionLabel.includes('준결승');
  const isFinal = explicitFinal || labelIsFinal;
  if (!isFinal) return 'none';
  if (competition === 'ucl' || competitionLabel.toUpperCase().includes('UCL') || competitionLabel.includes('챔피언스')) {
    return 'ucl_final';
  }
  return 'cup_final';
}
