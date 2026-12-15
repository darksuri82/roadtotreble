/**
 * v12.44.0 shared modern-football grammar for all 22 players.
 *
 * Not one tactic forced on everybody: a common spatial language every side reads (24 zones on
 * 5 vertical channels x depth layers, staggered diagonal angles, vacant-space filling, the three
 * superiorities - numerical, qualitative, positional - and transition reactions), then five tactic
 * identities (`resolveTacticIdentityProfile`) that speak it with their own accent. Manager traits and
 * individual roles layer on top.
 *
 * Everything here is deterministic geometry over the live state (no RNG draw), so 1x / 2x / 4x runs
 * stay identical and the Director's fixed scores are never touched.
 */
import { resolveAttrPac } from './attributeEngine';
import type {
  FormationPhaseMode,
  OffBallIntentId,
  PitchSimState,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import type { TacticId } from '../types/league';
import { atkX, clamp, getAttackDepth, lerp } from './pitchSkillBallPhysics';
import { resolveAgentFootballIq } from './pitchTacticalParams';

// ----------------------------------------------------------------------------
// 1. Spatial awareness: 5 vertical channels x depth layers = 24 outfield zones
// ----------------------------------------------------------------------------

/** Vertical channels, left to right as the attacking side sees the pitch. */
export const GRAMMAR_CHANNELS = ['L_EXTREMO', 'L_INTERIOR', 'CENTER', 'R_INTERIOR', 'R_EXTREMO'] as const;
export type GrammarChannel = (typeof GRAMMAR_CHANNELS)[number];
/** Channel edges on the attacker's left-to-right axis (0 = left touchline). */
export const GRAMMAR_CHANNEL_EDGES = [0.19, 0.37, 0.63, 0.81] as const;
/** Channel centre lines (where a player occupying the lane stands). */
export const GRAMMAR_CHANNEL_CENTERS = [0.085, 0.28, 0.5, 0.72, 0.915] as const;

/** Depth layers from the side's own goal (0) to the opposition goal (1). */
export const GRAMMAR_DEPTH_LAYERS = ['OWN_BOX', 'BUILD_UP', 'MIDDLE', 'FINAL_THIRD', 'BOX'] as const;
export type GrammarDepthLayer = (typeof GRAMMAR_DEPTH_LAYERS)[number];
export const GRAMMAR_DEPTH_EDGES = [0.18, 0.4, 0.6, 0.82] as const;

/** 5 channels x 5 layers minus the keeper's own central cell = 24 outfield zones. */
export const GRAMMAR_ZONE_COUNT = 24;

/** Attacker's-view lateral coordinate (0 = his left touchline). */
export function toAttackerLateral(y: number, isHome: boolean): number {
  return isHome ? y : 1 - y;
}

/** Pitch y of a lateral coordinate read from the attacker's view. */
export function fromAttackerLateral(ly: number, isHome: boolean): number {
  return isHome ? ly : 1 - ly;
}

export function resolveGrammarChannelIndex(y: number, isHome: boolean): number {
  const ly = toAttackerLateral(y, isHome);
  let k = 0;
  while (k < GRAMMAR_CHANNEL_EDGES.length && ly >= GRAMMAR_CHANNEL_EDGES[k]) k += 1;
  return k;
}

export function resolveGrammarChannel(y: number, isHome: boolean): GrammarChannel {
  return GRAMMAR_CHANNELS[resolveGrammarChannelIndex(y, isHome)];
}

export function resolveGrammarDepthIndex(x: number, isHome: boolean): number {
  const d = getAttackDepth(isHome, x);
  let k = 0;
  while (k < GRAMMAR_DEPTH_EDGES.length && d >= GRAMMAR_DEPTH_EDGES[k]) k += 1;
  return k;
}

export function resolveGrammarDepthLayer(x: number, isHome: boolean): GrammarDepthLayer {
  return GRAMMAR_DEPTH_LAYERS[resolveGrammarDepthIndex(x, isHome)];
}

/** Zone id 0..23 for an outfield spot, -1 for the keeper's own central cell. */
export function resolveGrammarZone(x: number, y: number, isHome: boolean): number {
  const layer = resolveGrammarDepthIndex(x, isHome);
  const lane = resolveGrammarChannelIndex(y, isHome);
  if (layer === 0) {
    if (lane === 2) return -1;
    return lane < 2 ? lane : lane - 1;
  }
  return 4 + (layer - 1) * 5 + lane;
}

/** Pitch y of a channel centre for a side. */
export function grammarChannelY(lane: number, isHome: boolean): number {
  return fromAttackerLateral(GRAMMAR_CHANNEL_CENTERS[clamp(Math.round(lane), 0, 4)], isHome);
}

// ----------------------------------------------------------------------------
// 2. Tactic identities (5) with manager-trait accents
// ----------------------------------------------------------------------------

/** v12.44 balanced side's live gear against the opponent's defensive height. */
export type BalancedGear = 'neutral' | 'escape_press' | 'unlock_low_block';
export const BALANCED_GEARS: readonly BalancedGear[] = ['neutral', 'escape_press', 'unlock_low_block'];

export interface FirstTimeAccent {
  /** 0..1 appetite for one-touch passes (wall / triangle / third man) */
  oneTouch: number;
  backheel: number;
  flick: number;
  dummy: number;
  knockdown: number;
  chip: number;
  divingTapIn: number;
  volley: number;
  /** Longest one-touch chain this side tries to string together (2..4) */
  chainMax: number;
  /** EPV margin a first-time option must beat holding by (lower = braver) */
  epvMargin: number;
  /** Where the first-time football lives: 0 = anywhere, 1 = only near the box */
  nearBoxFocus: number;
  /** 0..1 how hard the first ball after a regain goes forward first time (vertical tempo) */
  transitionVertical: number;
  /** v12.54 0..1 appetite for a dropping ball chested down to a team-mate arriving */
  chestLayoff: number;
  /** v12.54 0..1 a first-time scoop over the man standing in the lane to a runner */
  scoopChip: number;
  /** v12.54 0..1 a first-time through ball across the body with the outside of the boot */
  outsideBoot: number;
  /** v12.54 0..1 a one-touch ball played away from where he is looking (disguise) */
  noLook: number;
  /** v12.54 0..1 the shot given up for a team-mate in a better spot (extra pass / faked-shot cut-back) */
  extraPass: number;
  /** v12.54 0..1 the passer spins off his marker into the space behind for the return (give-and-go) */
  giveAndGo: number;
}

export interface TacticIdentityProfile {
  tactic: TacticId;
  gear: BalancedGear;
  /** 0..1 pull of the front five onto the five lanes (both EXTREMOS, both INTERIORS, CENTER) */
  fiveLaneWeight: number;
  /** Lateral target of the wide men from the touchline (smaller = wider) */
  extremoInset: number;
  /** 0..1 how hard the wide men hold the touchline in possession */
  wideHoldWeight: number;
  /** 0..1 a full-back tucks into midfield (3-2-4-1 / 3-3-3-1) */
  invertedFbWeight: number;
  /** La Volpiana drop: 'always' (any pivot), 'pivot' (CDM / regista / anchor), 'role' (regista / anchor only) */
  lavolpianaMode: 'always' | 'pivot' | 'role';
  /** Deepest ball depth the La Volpiana drop still runs at */
  lavolpianaMaxDepth: number;
  /** Players left behind the ball in possession (positional superiority / rest defence) */
  restDefence: number;
  staggerWeight: number;
  vacancyFillWeight: number;
  /** 0..1 a third man comes to make the 3v2 around a pressed carrier */
  overloadWeight: number;
  /** 0..1 the weak-side ace is isolated 1v1 on the far touchline */
  isolationWeight: number;
  /** 3-man flank rotation (winger narrows, full-back overlaps, winger runs on, full-back underlaps) */
  flankRotation: boolean;
  /** 0..1 compact out-of-possession block (narrow, Zone 14 closed) */
  compactBlockWeight: number;
  /** 0..1 out-of-possession block nudged up the pitch */
  highBlockWeight: number;
  /** Forwards left waiting high when the side defends deep (counter) */
  frontWaiters: number;
  /** 0..1 narrow counter-press shape right after losing it */
  narrowCounterPress: number;
  firstTime: FirstTimeAccent;
}

const BASE_FIRST_TIME: Record<TacticId, FirstTimeAccent> = {
  possession: {
    oneTouch: 1, backheel: 0.55, flick: 0.35, dummy: 0.8, knockdown: 0.3, chip: 0.45, divingTapIn: 0.45, volley: 0.35,
    chainMax: 4, epvMargin: 0.003, nearBoxFocus: 0.45, transitionVertical: 0.15,
    chestLayoff: 0.7, scoopChip: 0.55, outsideBoot: 0.55, noLook: 0.85, extraPass: 0.92, giveAndGo: 0.95,
  },
  gegenpressing: {
    oneTouch: 0.6, backheel: 0.3, flick: 0.8, dummy: 0.35, knockdown: 0.45, chip: 0.75, divingTapIn: 0.65, volley: 0.55,
    chainMax: 3, epvMargin: 0.006, nearBoxFocus: 0.35, transitionVertical: 1,
    chestLayoff: 0.6, scoopChip: 0.7, outsideBoot: 0.8, noLook: 0.4, extraPass: 0.6, giveAndGo: 0.72,
  },
  counter: {
    oneTouch: 0.45, backheel: 0.6, flick: 0.75, dummy: 0.3, knockdown: 0.85, chip: 0.7, divingTapIn: 0.6, volley: 0.45,
    chainMax: 2, epvMargin: 0.008, nearBoxFocus: 0.2, transitionVertical: 0.85,
    chestLayoff: 0.85, scoopChip: 0.75, outsideBoot: 0.9, noLook: 0.35, extraPass: 0.55, giveAndGo: 0.45,
  },
  wingplay: {
    oneTouch: 0.5, backheel: 0.3, flick: 0.4, dummy: 0.45, knockdown: 0.85, chip: 0.4, divingTapIn: 0.9, volley: 0.8,
    chainMax: 3, epvMargin: 0.007, nearBoxFocus: 0.5, transitionVertical: 0.35,
    chestLayoff: 0.65, scoopChip: 0.45, outsideBoot: 0.65, noLook: 0.4, extraPass: 0.85, giveAndGo: 0.8,
  },
  balanced: {
    oneTouch: 0.62, backheel: 0.42, flick: 0.5, dummy: 0.5, knockdown: 0.55, chip: 0.5, divingTapIn: 0.6, volley: 0.5,
    chainMax: 3, epvMargin: 0.007, nearBoxFocus: 0.5, transitionVertical: 0.45,
    chestLayoff: 0.62, scoopChip: 0.55, outsideBoot: 0.6, noLook: 0.55, extraPass: 0.72, giveAndGo: 0.7,
  },
};

function baseIdentity(tactic: TacticId): Omit<TacticIdentityProfile, 'firstTime' | 'gear'> {
  switch (tactic) {
    case 'possession':
      return {
        tactic, fiveLaneWeight: 0.62, extremoInset: 0.075, wideHoldWeight: 0.5, invertedFbWeight: 0.78,
        lavolpianaMode: 'always', lavolpianaMaxDepth: 0.36, restDefence: 3, staggerWeight: 0.9,
        vacancyFillWeight: 0.85, overloadWeight: 0.9, isolationWeight: 0.45, flankRotation: false,
        compactBlockWeight: 0.3, highBlockWeight: 0.35, frontWaiters: 0, narrowCounterPress: 0.6,
      };
    case 'gegenpressing':
      return {
        tactic, fiveLaneWeight: 0.3, extremoInset: 0.1, wideHoldWeight: 0.35, invertedFbWeight: 0.15,
        lavolpianaMode: 'role', lavolpianaMaxDepth: 0.3, restDefence: 3, staggerWeight: 0.75,
        vacancyFillWeight: 0.7, overloadWeight: 0.65, isolationWeight: 0.35, flankRotation: false,
        compactBlockWeight: 0.35, highBlockWeight: 0.85, frontWaiters: 0, narrowCounterPress: 0.85,
      };
    case 'counter':
      return {
        tactic, fiveLaneWeight: 0.15, extremoInset: 0.1, wideHoldWeight: 0.3, invertedFbWeight: 0,
        lavolpianaMode: 'role', lavolpianaMaxDepth: 0.28, restDefence: 4, staggerWeight: 0.6,
        vacancyFillWeight: 0.5, overloadWeight: 0.45, isolationWeight: 0.4, flankRotation: false,
        compactBlockWeight: 0.9, highBlockWeight: 0, frontWaiters: 2, narrowCounterPress: 0.2,
      };
    case 'wingplay':
      return {
        tactic, fiveLaneWeight: 0.35, extremoInset: 0.055, wideHoldWeight: 0.9, invertedFbWeight: 0,
        lavolpianaMode: 'pivot', lavolpianaMaxDepth: 0.3, restDefence: 3, staggerWeight: 0.7,
        vacancyFillWeight: 0.65, overloadWeight: 0.55, isolationWeight: 0.9, flankRotation: true,
        compactBlockWeight: 0.45, highBlockWeight: 0.25, frontWaiters: 0, narrowCounterPress: 0.35,
      };
    case 'balanced':
    default:
      return {
        tactic: 'balanced', fiveLaneWeight: 0.3, extremoInset: 0.085, wideHoldWeight: 0.55, invertedFbWeight: 0.25,
        lavolpianaMode: 'pivot', lavolpianaMaxDepth: 0.3, restDefence: 3, staggerWeight: 0.75,
        vacancyFillWeight: 0.7, overloadWeight: 0.65, isolationWeight: 0.55, flankRotation: false,
        compactBlockWeight: 0.55, highBlockWeight: 0.35, frontWaiters: 1, narrowCounterPress: 0.45,
      };
  }
}

/**
 * The tactic identity a side plays with: the five base identities, the balanced side's live gear, then
 * the manager's trait accent on top (a tiki-taka coach strings more one-touch passes, a wing bomber
 * holds the touchline harder, a catenaccio coach shuts Zone 14 ...).
 */
const identityProfileCache = new Map<string, TacticIdentityProfile>();

/** Read-only identity for a tactic x manager trait x gear (pure, so it is built once and shared). */
export function resolveTacticIdentityProfile(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId'> & Pick<Partial<TeamTacticalDoctrine>, 'styleShift'>,
  gear: BalancedGear = 'neutral',
): TacticIdentityProfile {
  const sh = doctrine.styleShift;
  const shiftKey = sh ? `${sh.passing},${sh.width},${sh.tempo},${sh.block},${sh.freedom}` : '0,0,0,0,0';
  const key = `${doctrine.tactic}|${doctrine.managerTraitId ?? ''}|${doctrine.tactic === 'balanced' ? gear : 'neutral'}|${shiftKey}`;
  const cached = identityProfileCache.get(key);
  if (cached) return cached;
  const built = applyStyleShiftToIdentity(buildTacticIdentityProfile(doctrine, gear), sh);
  identityProfileCache.set(key, built);
  return built;
}

/**
 * v12.60.0 the team style speaks through the same identity: width moves the wide men and how hard they
 * hold the line, the block height moves the out-of-possession block and the counter-press, passing and
 * tempo change how often it goes first time and vertical, freedom licenses the flair (backheels,
 * flicks, no-look, scoops) and the vacancy filling. Zero shift = the profile as it was.
 */
function applyStyleShiftToIdentity(
  base: TacticIdentityProfile,
  sh: TeamTacticalDoctrine['styleShift'] | undefined,
): TacticIdentityProfile {
  if (!sh || (sh.passing === 0 && sh.width === 0 && sh.tempo === 0 && sh.block === 0 && sh.freedom === 0)) {
    return base;
  }
  const p: TacticIdentityProfile = { ...base, firstTime: { ...base.firstTime } };
  const ft = p.firstTime;
  const u = (v: number) => clamp(v, 0, 1);
  // width
  p.extremoInset = clamp(p.extremoInset - 0.01 * sh.width, 0.04, 0.14);
  p.wideHoldWeight = u(p.wideHoldWeight + 0.1 * sh.width);
  p.isolationWeight = u(p.isolationWeight + 0.05 * sh.width);
  p.fiveLaneWeight = u(p.fiveLaneWeight - 0.04 * sh.width);
  // block
  p.highBlockWeight = u(p.highBlockWeight + 0.12 * sh.block);
  p.compactBlockWeight = u(p.compactBlockWeight - 0.1 * sh.block);
  p.narrowCounterPress = u(p.narrowCounterPress + 0.07 * sh.block);
  // passing & tempo
  ft.transitionVertical = u(ft.transitionVertical + 0.08 * sh.passing + 0.04 * sh.tempo);
  ft.oneTouch = u(ft.oneTouch - 0.05 * sh.passing + 0.05 * sh.tempo);
  ft.giveAndGo = u(ft.giveAndGo - 0.04 * sh.passing);
  ft.extraPass = u(ft.extraPass - 0.04 * sh.passing - 0.02 * sh.tempo);
  p.overloadWeight = u(p.overloadWeight - 0.04 * sh.passing);
  // freedom
  ft.backheel = u(ft.backheel + 0.07 * sh.freedom);
  ft.flick = u(ft.flick + 0.06 * sh.freedom);
  ft.noLook = u(ft.noLook + 0.07 * sh.freedom);
  ft.scoopChip = u(ft.scoopChip + 0.06 * sh.freedom);
  ft.outsideBoot = u(ft.outsideBoot + 0.06 * sh.freedom);
  ft.dummy = u(ft.dummy + 0.05 * sh.freedom);
  p.vacancyFillWeight = u(p.vacancyFillWeight + 0.04 * sh.freedom);
  p.staggerWeight = u(p.staggerWeight - 0.03 * sh.freedom);
  return p;
}

function buildTacticIdentityProfile(
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId'>,
  gear: BalancedGear,
): TacticIdentityProfile {
  const tactic = doctrine.tactic;
  const p: TacticIdentityProfile = {
    ...baseIdentity(tactic),
    gear: tactic === 'balanced' ? gear : 'neutral',
    firstTime: { ...BASE_FIRST_TIME[tactic] },
  };
  if (p.tactic === 'balanced') {
    if (p.gear === 'unlock_low_block') {
      // vs a low block: five-lane possession, half-space triangles, flank rotation
      p.fiveLaneWeight = 0.66;
      p.invertedFbWeight = 0.5;
      p.flankRotation = true;
      p.wideHoldWeight = 0.75;
      p.lavolpianaMode = 'always';
      p.firstTime.oneTouch = 0.82;
      p.firstTime.dummy = 0.62;
      p.firstTime.chainMax = 4;
      p.firstTime.nearBoxFocus = 0.65;
      // v12.54 vs a low block: disguise, the scoop over the deep line and the extra pass in the box
      p.firstTime.noLook = 0.75;
      p.firstTime.scoopChip = 0.72;
      p.firstTime.extraPass = 0.86;
    } else if (p.gear === 'escape_press') {
      // vs a high press: 3v2 out of the first line, then go direct
      p.overloadWeight = 1;
      p.fiveLaneWeight = 0.18;
      p.lavolpianaMode = 'always';
      p.lavolpianaMaxDepth = 0.34;
      p.firstTime.flick = 0.72;
      p.firstTime.knockdown = 0.7;
      p.firstTime.nearBoxFocus = 0.3;
      // v12.54 vs a high press: the chest lay-off and the outside-boot ball in behind
      p.firstTime.chestLayoff = 0.78;
      p.firstTime.outsideBoot = 0.82;
    }
  }
  const ft = p.firstTime;
  switch (doctrine.managerTraitId) {
    case 'tiki_taka':
      ft.oneTouch = Math.min(1, ft.oneTouch + 0.12);
      ft.dummy = Math.min(1, ft.dummy + 0.1);
      ft.chainMax = Math.min(4, ft.chainMax + 1);
      p.staggerWeight = Math.min(1, p.staggerWeight + 0.1);
      ft.noLook = Math.min(1, ft.noLook + 0.1);
      ft.giveAndGo = Math.min(1, ft.giveAndGo + 0.05);
      break;
    case 'midfield_maestro':
      ft.oneTouch = Math.min(1, ft.oneTouch + 0.08);
      ft.backheel = Math.min(1, ft.backheel + 0.1);
      p.overloadWeight = Math.min(1, p.overloadWeight + 0.1);
      ft.noLook = Math.min(1, ft.noLook + 0.1);
      ft.outsideBoot = Math.min(1, ft.outsideBoot + 0.08);
      break;
    case 'total_football':
      p.vacancyFillWeight = Math.min(1, p.vacancyFillWeight + 0.15);
      p.staggerWeight = Math.min(1, p.staggerWeight + 0.1);
      p.fiveLaneWeight = Math.min(1, p.fiveLaneWeight + 0.1);
      break;
    case 'gegenpress_guru':
      p.highBlockWeight = Math.min(1, p.highBlockWeight + 0.15);
      p.narrowCounterPress = Math.min(1, p.narrowCounterPress + 0.1);
      ft.flick = Math.min(1, ft.flick + 0.08);
      break;
    case 'catenaccio':
    case 'defensive_architect':
      p.compactBlockWeight = Math.min(1, p.compactBlockWeight + 0.2);
      p.restDefence = Math.min(5, p.restDefence + 1);
      break;
    case 'wing_bomber':
      p.wideHoldWeight = Math.min(1, p.wideHoldWeight + 0.15);
      p.isolationWeight = Math.min(1, p.isolationWeight + 0.1);
      ft.divingTapIn = Math.min(1, ft.divingTapIn + 0.1);
      ft.knockdown = Math.min(1, ft.knockdown + 0.1);
      ft.extraPass = Math.min(1, ft.extraPass + 0.08);
      break;
    case 'direct_football':
      ft.flick = Math.min(1, ft.flick + 0.12);
      ft.knockdown = Math.min(1, ft.knockdown + 0.12);
      ft.chip = Math.min(1, ft.chip + 0.08);
      ft.scoopChip = Math.min(1, ft.scoopChip + 0.1);
      ft.outsideBoot = Math.min(1, ft.outsideBoot + 0.1);
      ft.chestLayoff = Math.min(1, ft.chestLayoff + 0.08);
      break;
    case 'galactico_manager':
      p.isolationWeight = Math.min(1, p.isolationWeight + 0.15);
      ft.backheel = Math.min(1, ft.backheel + 0.08);
      ft.chip = Math.min(1, ft.chip + 0.08);
      break;
    case 'big_game_hunter':
    case 'underdog_killer':
      ft.volley = Math.min(1, ft.volley + 0.08);
      break;
    default:
      break;
  }
  return p;
}

// ----------------------------------------------------------------------------
// 3. Balanced gear: read the opponent's defensive height in real time
// ----------------------------------------------------------------------------

/** Opponent back line depth from their own goal at/above which they press high. */
export const GEAR_HIGH_PRESS_LINE = 0.36;
/** Opponent back line depth from their own goal at/below which they sit in a low block. */
export const GEAR_LOW_BLOCK_LINE = 0.235;
/** Hysteresis on the gear thresholds (no flicker around the line). */
export const GEAR_HYSTERESIS = 0.03;
/** Seconds a gear is held at least. */
export const GEAR_MIN_HOLD_SEC = 4;

/** How high the side out of possession defends: mean depth of its back four from its own goal. */
export function readDefensiveHeight(agents: readonly PlayerAgentState[], isHome: boolean): number {
  const depths: number[] = [];
  for (let i = 1; i < agents.length; i += 1) depths.push(getAttackDepth(isHome, agents[i].x));
  depths.sort((a, b) => a - b);
  const n = Math.min(4, depths.length);
  let s = 0;
  for (let k = 0; k < n; k += 1) s += depths[k];
  return n > 0 ? s / n : 0.3;
}

export function resolveBalancedGear(prev: BalancedGear, oppDefensiveHeight: number): BalancedGear {
  const h = GEAR_HYSTERESIS;
  if (prev === 'escape_press') {
    if (oppDefensiveHeight >= GEAR_HIGH_PRESS_LINE - h) return 'escape_press';
  } else if (prev === 'unlock_low_block') {
    if (oppDefensiveHeight <= GEAR_LOW_BLOCK_LINE + h) return 'unlock_low_block';
  }
  if (oppDefensiveHeight >= GEAR_HIGH_PRESS_LINE) return 'escape_press';
  if (oppDefensiveHeight <= GEAR_LOW_BLOCK_LINE) return 'unlock_low_block';
  return 'neutral';
}

/** A balanced side's doctrine in its live gear (applied on top of the urgency-adjusted doctrine). */
export function applyGrammarGearToDoctrine(
  doctrine: TeamTacticalDoctrine,
  gear: BalancedGear,
): TeamTacticalDoctrine {
  if (doctrine.tactic !== 'balanced' || gear === 'neutral') return doctrine;
  if (gear === 'escape_press') {
    return {
      ...doctrine,
      passLengthBias: clamp(doctrine.passLengthBias + 0.32, -1, 1),
      tempo: clamp(doctrine.tempo + 0.1, 0.7, 1.4),
      buildUpPatience: clamp(doctrine.buildUpPatience - 0.12, 0, 1),
      counterSprintUrgency: clamp(doctrine.counterSprintUrgency + 0.12, 0, 1),
    };
  }
  return {
    ...doctrine,
    passLengthBias: clamp(doctrine.passLengthBias - 0.3, -1, 1),
    buildUpPatience: clamp(doctrine.buildUpPatience + 0.16, 0, 1),
    attackWidthScale: clamp(doctrine.attackWidthScale + 0.08, 0.78, 1.18),
    thirdManFreq: clamp(doctrine.thirdManFreq + 0.12, 0, 1),
    flankBias: clamp(doctrine.flankBias + 0.08, 0, 1),
  };
}

export interface TeamGrammarFlankSlot {
  phase: 'idle' | 'narrow' | 'release';
  timer: number;
  wIdx: number;
  fIdx: number;
  iIdx: number;
  cooldown: number;
}

export interface TeamGrammarState {
  gear: BalancedGear;
  gearHold: number;
  /** Flank rotation per flank (0 = attacker's left, 1 = right) */
  flank: [TeamGrammarFlankSlot, TeamGrammarFlankSlot];
  /** Cached vacancy pick (refreshed every few ticks) */
  vacancyIdx: number;
  vacancyX: number;
  vacancyY: number;
  vacancyTick: number;
}

function emptyFlankSlot(): TeamGrammarFlankSlot {
  return { phase: 'idle', timer: 0, wIdx: -1, fIdx: -1, iIdx: -1, cooldown: 0 };
}

export function createTeamGrammarState(): TeamGrammarState {
  return {
    gear: 'neutral',
    gearHold: 0,
    flank: [emptyFlankSlot(), emptyFlankSlot()],
    vacancyIdx: -1,
    vacancyX: 0.5,
    vacancyY: 0.5,
    vacancyTick: -999,
  };
}

export function getTeamGrammarState(state: PitchSimState, isHome: boolean): TeamGrammarState {
  if (isHome) {
    if (!state.grammarHome) state.grammarHome = createTeamGrammarState();
    return state.grammarHome;
  }
  if (!state.grammarAway) state.grammarAway = createTeamGrammarState();
  return state.grammarAway;
}

/**
 * Once per step: each balanced side reads the other side's defensive height and shifts gear.
 * Returns true when a gear changed (the caller re-applies the doctrines).
 */
export function updateTacticalGrammarGears(state: PitchSimState, dt: number): boolean {
  let changed = false;
  for (const isHome of [true, false]) {
    const doctrine = isHome ? state.baseHomeDoctrine : state.baseAwayDoctrine;
    const g = getTeamGrammarState(state, isHome);
    if (!doctrine || doctrine.tactic !== 'balanced') continue;
    g.gearHold = Math.max(0, g.gearHold - dt);
    // only read the opponent's height while we have the ball (that is the block we play against)
    if (state.possessionIsHome !== isHome || state.restart || state.director) continue;
    const opp = isHome ? state.awayAgents : state.homeAgents;
    const height = readDefensiveHeight(opp, !isHome);
    const next = resolveBalancedGear(g.gear, height);
    state.stats.balancedGearTicks = state.stats.balancedGearTicks ?? { neutral: 0, escape_press: 0, unlock_low_block: 0 };
    state.stats.balancedGearTicks[g.gear] += 1;
    if (next !== g.gear && g.gearHold <= 0) {
      g.gear = next;
      g.gearHold = GEAR_MIN_HOLD_SEC;
      state.stats.balancedGearShifts = (state.stats.balancedGearShifts ?? 0) + 1;
      changed = true;
    }
  }
  return changed;
}

export function readTeamGear(state: PitchSimState, isHome: boolean): BalancedGear {
  const g = isHome ? state.grammarHome : state.grammarAway;
  return g ? g.gear : 'neutral';
}

// ----------------------------------------------------------------------------
// 4. Team frame: the shape a side wants this tick
// ----------------------------------------------------------------------------

export interface GrammarTargetOverride {
  x: number;
  y: number;
  intent: OffBallIntentId;
  sprint: number;
}

export interface TeamGrammarFrame {
  profile: TacticIdentityProfile;
  isHome: boolean;
  hasBall: boolean;
  live: boolean;
  mode: FormationPhaseMode;
  ballDepth: number;
  carrierIdx: number;
  restDefenders: Set<number>;
  overloadIdx: number;
  overloadPoint: SimVec2 | null;
  isolationIdx: number;
  isolationLane: number;
  vacancyIdx: number;
  vacancyPoint: SimVec2 | null;
  flankOverrides: Map<number, GrammarTargetOverride>;
  /** Out of possession: the forwards this side leaves up on the halfway line (counter identity). */
  frontWaiterIdxs: number[];
}

function isWideSub(sp: string): boolean {
  return sp === 'LW' || sp === 'RW' || sp === 'LM' || sp === 'RM' || sp === 'LWB' || sp === 'RWB';
}

function isFullBackSub(sp: string): boolean {
  return sp === 'LB' || sp === 'RB' || sp === 'LWB' || sp === 'RWB';
}

function isWingerSub(sp: string): boolean {
  return sp === 'LW' || sp === 'RW' || sp === 'LM' || sp === 'RM';
}

function isInteriorMidSub(sp: string): boolean {
  return sp === 'CM' || sp === 'CAM' || sp === 'CDM';
}

/** Attacker's-left (0) or right (1) flank of a spot. */
function flankOf(y: number, isHome: boolean): 0 | 1 {
  return toAttackerLateral(y, isHome) < 0.5 ? 0 : 1;
}

export const OVERLOAD_PRESSURE_RADIUS = 0.15;
export const OVERLOAD_SUPPORT_RADIUS = 0.22;
/** The third man arrives at this distance off the carrier (outside the ball zone). */
export const OVERLOAD_OFFSET = 0.2;
export const VACANCY_REFRESH_TICKS = 12;

/**
 * Build the side's grammar frame once per tick: rest defence, the 3v2 third man, the weak-side ace,
 * the vacant pocket and the flank rotation.
 */
export function buildTeamGrammarFrame(params: {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  hasBall: boolean;
  carrier: PlayerAgentState | null;
  mode: FormationPhaseMode;
  ballDepth: number;
  tickIdx: number;
  anchors: SimVec2[];
  shortOptionIdx: number;
  dt: number;
}): TeamGrammarFrame {
  const { state, isHome, agents, oppAgents, doctrine, hasBall, carrier, mode, ballDepth, tickIdx, anchors } = params;
  const g = getTeamGrammarState(state, isHome);
  const profile = resolveTacticIdentityProfile(doctrine, g.gear);
  const live = !state.director && !state.restart;
  const frame: TeamGrammarFrame = {
    profile,
    isHome,
    hasBall,
    live,
    mode,
    ballDepth,
    carrierIdx: carrier ? carrier.slotIndex : -1,
    restDefenders: new Set<number>(),
    overloadIdx: -1,
    overloadPoint: null,
    isolationIdx: -1,
    isolationLane: -1,
    vacancyIdx: -1,
    vacancyPoint: null,
    flankOverrides: new Map(),
    frontWaiterIdxs: [],
  };
  for (const slot of g.flank) slot.cooldown = Math.max(0, slot.cooldown - params.dt);
  if (!live || !hasBall) {
    for (const slot of g.flank) {
      slot.phase = 'idle';
      slot.timer = 0;
    }
    return frame;
  }

  // Positional superiority: the deepest N outfielders stay behind the ball (rest defence)
  const byDepth: { idx: number; d: number }[] = [];
  for (let i = 1; i < 11; i += 1) {
    if (carrier && i === carrier.slotIndex) continue;
    byDepth.push({ idx: i, d: getAttackDepth(isHome, anchors[i].x) });
  }
  byDepth.sort((a, b) => a.d - b.d || a.idx - b.idx);
  for (let k = 0; k < Math.min(profile.restDefence, byDepth.length); k += 1) frame.restDefenders.add(byDepth[k].idx);

  if (carrier) {
    // Numerical superiority: a pressed carrier with no near support gets the third man (3v2)
    let pressure = 0;
    for (let o = 1; o < oppAgents.length; o += 1) {
      if (Math.hypot(oppAgents[o].x - carrier.x, oppAgents[o].y - carrier.y) < OVERLOAD_PRESSURE_RADIUS) pressure += 1;
    }
    let support = 0;
    for (let j = 1; j < 11; j += 1) {
      if (j === carrier.slotIndex) continue;
      if (Math.hypot(agents[j].x - carrier.x, agents[j].y - carrier.y) < OVERLOAD_SUPPORT_RADIUS) support += 1;
    }
    if (pressure >= 2 && support <= pressure - 1 && profile.overloadWeight > 0.3) {
      let best = -1;
      let bestD = 999;
      for (let j = 1; j < 11; j += 1) {
        if (j === carrier.slotIndex || j === params.shortOptionIdx || frame.restDefenders.has(j)) continue;
        const d = Math.hypot(agents[j].x - carrier.x, agents[j].y - carrier.y);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      if (best >= 0 && bestD < 0.42) {
        // backward diagonal toward the open side (away from the nearest presser)
        let nx = 0;
        let ny = 0;
        for (let o = 1; o < oppAgents.length; o += 1) {
          const dx = oppAgents[o].x - carrier.x;
          const dy = oppAgents[o].y - carrier.y;
          const d = Math.hypot(dx, dy);
          if (d < OVERLOAD_PRESSURE_RADIUS && d > 1e-4) {
            nx += dx / d;
            ny += dy / d;
          }
        }
        const dir = isHome ? 1 : -1;
        const side = ny > 0 ? -1 : 1;
        const lateral = Math.abs(carrier.y - 0.5) > 0.3 ? (carrier.y < 0.5 ? 1 : -1) : side;
        const ax = -dir * 0.55 - nx * 0.25;
        const ay = lateral * 0.8;
        const an = Math.hypot(ax, ay) || 1;
        frame.overloadIdx = best;
        frame.overloadPoint = {
          x: clamp(carrier.x + (ax / an) * OVERLOAD_OFFSET, 0.06, 0.94),
          y: clamp(carrier.y + (ay / an) * OVERLOAD_OFFSET, 0.07, 0.93),
        };
      }
    }

    // Qualitative superiority: the weak-side ace held 1v1 on the far touchline
    if (profile.isolationWeight > 0.3 && Math.abs(state.ball.y - 0.5) > 0.14 && ballDepth >= 0.38) {
      const ballFlank = flankOf(state.ball.y, isHome);
      let ace = -1;
      let aceScore = -1;
      for (let j = 1; j < 11; j += 1) {
        if (j === carrier.slotIndex) continue;
        const p = agents[j].profile;
        if (!isWingerSub(p.subPosition) && p.assignedRole !== 'touchline_winger' && p.assignedRole !== 'inside_forward') continue;
        if (flankOf(anchors[j].y, isHome) === ballFlank) continue;
        const sc = p.attrs.dri + resolveAttrPac(p.attrs) + (p.isStar ? 6 : 0);
        if (sc > aceScore) {
          aceScore = sc;
          ace = j;
        }
      }
      if (ace >= 0) {
        frame.isolationIdx = ace;
        frame.isolationLane = ballFlank === 0 ? 4 : 0;
      }
    }

    // Vacant space: the empty final-third lane gets filled by the nearest free mind (IQ-scaled)
    if (tickIdx - g.vacancyTick >= VACANCY_REFRESH_TICKS || g.vacancyTick > tickIdx) {
      g.vacancyTick = tickIdx;
      g.vacancyIdx = -1;
      if (ballDepth >= 0.4 && profile.vacancyFillWeight > 0.2) {
        const occupied = [0, 0, 0, 0, 0];
        for (let j = 1; j < 11; j += 1) {
          const d = getAttackDepth(isHome, agents[j].targetX);
          if (d < GRAMMAR_DEPTH_EDGES[2] - 0.02) continue;
          occupied[resolveGrammarChannelIndex(agents[j].targetY, isHome)] += 1;
        }
        // the inside lanes matter most (Zone 14 / half-spaces), then the wings
        const order = [2, 1, 3, 0, 4];
        for (const lane of order) {
          if (occupied[lane] > 0) continue;
          const vx = atkX(isHome, clamp(Math.max(ballDepth + 0.08, 0.64), 0.6, 0.78));
          const vy = grammarChannelY(lane, isHome);
          let best = -1;
          let bestD = 999;
          for (let j = 1; j < 11; j += 1) {
            if (j === carrier.slotIndex || frame.restDefenders.has(j)) continue;
            const dLane = resolveGrammarChannelIndex(agents[j].targetY, isHome);
            if (occupied[dLane] <= 1 && Math.abs(dLane - lane) > 1) continue;
            const dd = Math.hypot(agents[j].x - vx, agents[j].y - vy);
            if (dd < bestD) {
              bestD = dd;
              best = j;
            }
          }
          if (best >= 0 && bestD < 0.34) {
            g.vacancyIdx = best;
            g.vacancyX = vx;
            g.vacancyY = vy;
          }
          break;
        }
      }
    }
    if (g.vacancyIdx >= 0 && g.vacancyIdx !== carrier.slotIndex) {
      frame.vacancyIdx = g.vacancyIdx;
      frame.vacancyPoint = { x: g.vacancyX, y: g.vacancyY };
    }

    // 3-man flank rotation
    if (profile.flankRotation) {
      stepFlankSpaceRotation({ state, isHome, agents, carrier, frame, g, dt: params.dt });
      if (frame.flankOverrides.size > 0) {
        // the rotating full-back is the overlapper, not rest defence: the next deepest man stays instead
        frame.restDefenders.clear();
        for (const e of byDepth) {
          if (frame.restDefenders.size >= profile.restDefence) break;
          if (frame.flankOverrides.has(e.idx) || e.idx === frame.overloadIdx) continue;
          frame.restDefenders.add(e.idx);
        }
      }
    }
  }
  return frame;
}

/** Rotation beats (s). */
export const FLANK_ROTATION_NARROW_SEC = 2.6;
export const FLANK_ROTATION_RELEASE_SEC = 2.2;
export const FLANK_ROTATION_COOLDOWN_SEC = 3.5;

/**
 * v12.44 wing play 3-man flank rotation on the ball side:
 *   narrow  - the winger comes inside to the INTERIOR, the full-back overlaps into the EXTREMO
 *   release - once the winger has played it he runs on in behind; the full-back / mezzala
 *             underlaps into the interior he vacated
 */
export function stepFlankSpaceRotation(params: {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  carrier: PlayerAgentState;
  frame: TeamGrammarFrame;
  g: TeamGrammarState;
  dt: number;
}) {
  const { state, isHome, agents, carrier, frame, g, dt } = params;
  const carrierDepth = getAttackDepth(isHome, carrier.x);
  const flankActive = Math.abs(carrier.y - 0.5) > 0.14 && carrierDepth >= 0.38 && carrierDepth <= 0.86;
  const side = flankOf(carrier.y, isHome);
  for (const s of [0, 1] as const) {
    const slot = g.flank[s];
    if (s !== side || !flankActive) {
      if (slot.phase !== 'idle') {
        slot.phase = 'idle';
        slot.cooldown = FLANK_ROTATION_COOLDOWN_SEC * 0.5;
      }
      continue;
    }
    if (slot.phase === 'idle') {
      if (slot.cooldown > 0) continue;
      // cast the three: the side's winger, full-back and interior midfielder
      let w = -1;
      let f = -1;
      let m = -1;
      let wDepth = -1;
      let mBest = 999;
      for (let j = 1; j < 11; j += 1) {
        const a = agents[j];
        if (flankOf(a.y, isHome) !== s && flankOf(a.targetY, isHome) !== s) continue;
        const sp = a.profile.subPosition;
        const d = getAttackDepth(isHome, a.x);
        if ((isWingerSub(sp) || a.profile.assignedRole === 'touchline_winger') && d > wDepth) {
          wDepth = d;
          w = j;
        } else if (isFullBackSub(sp) && f < 0) {
          f = j;
        } else if (isInteriorMidSub(sp) || a.profile.assignedRole === 'mezzala') {
          const lat = Math.abs(toAttackerLateral(a.y, isHome) - GRAMMAR_CHANNEL_CENTERS[s === 0 ? 1 : 3]);
          if (lat < mBest) {
            mBest = lat;
            m = j;
          }
        }
      }
      if (w < 0 || (f < 0 && m < 0)) continue;
      slot.wIdx = w;
      slot.fIdx = f;
      slot.iIdx = m;
      slot.phase = 'narrow';
      slot.timer = 0;
      state.stats.flankRotations = (state.stats.flankRotations ?? 0) + 1;
    }
    slot.timer += dt;
    const w = slot.wIdx;
    const f = slot.fIdx;
    const m = slot.iIdx;
    const wingerPassed =
      state.lastPasserIsHome === isHome && state.lastPasserIdx === w && carrier.slotIndex !== w;
    if (slot.phase === 'narrow' && (wingerPassed || slot.timer >= FLANK_ROTATION_NARROW_SEC)) {
      slot.phase = 'release';
      slot.timer = 0;
      if (wingerPassed) state.stats.flankRotationReleases = (state.stats.flankRotationReleases ?? 0) + 1;
    } else if (slot.phase === 'release' && slot.timer >= FLANK_ROTATION_RELEASE_SEC) {
      slot.phase = 'idle';
      slot.cooldown = FLANK_ROTATION_COOLDOWN_SEC;
    }
    const interiorLane = s === 0 ? 1 : 3;
    const extremoLane = s === 0 ? 0 : 4;
    const ahead = (d: number) => atkX(isHome, clamp(d, 0.3, 0.84));
    // the role sits on top of the rotation: an overlapping wing-back keeps the outside lane on the
    // release (he is the crosser) and the interior midfielder makes the underlap instead
    const fOverlapper = f >= 0 && agents[f].profile.assignedRole === 'overlapping_wb';
    const under = f >= 0 && f !== carrier.slotIndex && !(fOverlapper && m >= 0) ? f : m;
    if (slot.phase === 'narrow') {
      if (w >= 0 && w !== carrier.slotIndex) {
        frame.flankOverrides.set(w, {
          x: ahead(carrierDepth + 0.07),
          y: grammarChannelY(interiorLane, isHome),
          intent: 'support_spot',
          sprint: 0.8,
        });
      }
      if (f >= 0 && f !== carrier.slotIndex) {
        frame.flankOverrides.set(f, {
          x: ahead(carrierDepth + 0.1),
          y: grammarChannelY(extremoLane, isHome),
          intent: 'overlap_run',
          sprint: fOverlapper ? 1 : 0.92,
        });
      }
    } else if (slot.phase === 'release') {
      if (w >= 0 && w !== carrier.slotIndex) {
        frame.flankOverrides.set(w, {
          x: ahead(carrierDepth + 0.16),
          y: lerp(grammarChannelY(interiorLane, isHome), 0.5, 0.25),
          intent: 'run_in_behind',
          sprint: 1,
        });
      }
      if (under >= 0 && under !== carrier.slotIndex && under !== w) {
        frame.flankOverrides.set(under, {
          x: ahead(carrierDepth + 0.06),
          y: grammarChannelY(interiorLane, isHome),
          intent: 'underlap_run',
          sprint: 0.9,
        });
      }
      if (fOverlapper && under !== f && f !== carrier.slotIndex) {
        frame.flankOverrides.set(f, {
          x: ahead(carrierDepth + 0.12),
          y: grammarChannelY(extremoLane, isHome),
          intent: 'overlap_run',
          sprint: 0.92,
        });
      }
    }
  }
}

// ----------------------------------------------------------------------------
// 5. Shape on the anchors (before the per-player jobs)
// ----------------------------------------------------------------------------

/** Counter-press lane squeeze: nobody is pulled inside this distance of the ball (the swarm is the press's). */
export const COUNTER_PRESS_LANE_MIN_DIST = 0.13;

/** A block shift that would pull a man from outside into the ball zone (the press owns that zone). */
/**
 * Out of possession with the ball in its own half, a side with waiters (counter, balanced) leaves its
 * quickest forwards up: ranked by physique + formation depth, so the same men wait every time.
 */
export function resolveFrontWaiterIdxs(params: {
  agents: readonly PlayerAgentState[];
  profile: TacticIdentityProfile;
  isHome: boolean;
  ballDepth: number;
  baseCoords: readonly SimVec2[];
}): number[] {
  const { agents, profile, isHome, ballDepth, baseCoords } = params;
  if (profile.frontWaiters <= 0 || ballDepth >= FRONT_WAITER_MAX_BALL_DEPTH) return [];
  const fwd: { idx: number; s: number }[] = [];
  for (let i = 1; i < Math.min(11, agents.length); i += 1) {
    const sp = agents[i].profile.subPosition;
    if (sp !== 'ST' && sp !== 'LW' && sp !== 'RW') continue;
    const bx = baseCoords[i] ? baseCoords[i].x : agents[i].x;
    fwd.push({ idx: i, s: resolveAttrPac(agents[i].profile.attrs) + getAttackDepth(isHome, bx) * 40 });
  }
  fwd.sort((a, b) => b.s - a.s || a.idx - b.idx);
  return fwd.slice(0, profile.frontWaiters).map((f) => f.idx);
}

/** The ball must be in the side's own half (attack depth) for its forwards to wait up the pitch. */
export const FRONT_WAITER_MAX_BALL_DEPTH = 0.48;

/** Where the counter side's waiting forwards stand while the block defends deep (attack depth). */
export const FRONT_WAITER_DEPTH = 0.5;
function frontWaiterDepth(rank: number): number {
  return FRONT_WAITER_DEPTH + (rank === 0 ? 0.04 : 0);
}

/**
 * A waiting forward (not the presser) keeps his defending target on the halfway line instead of
 * folding back into the block or a cover job, so the regain has an outlet waiting (counter identity).
 */
export function holdFrontWaiterTarget(frame: TeamGrammarFrame, idx: number, targetX: number): number {
  const rank = frame.frontWaiterIdxs.indexOf(idx);
  if (rank < 0 || frame.hasBall) return targetX;
  const hold = frontWaiterDepth(rank);
  const d = getAttackDepth(frame.isHome, targetX);
  return d >= hold ? targetX : atkX(frame.isHome, lerp(d, hold, 0.85));
}

function entersBallZone(state: PitchSimState, x0: number, y0: number, x1: number, y1: number): boolean {
  const bx = state.ball.x;
  const by = state.ball.y;
  return (
    Math.hypot(x0 - bx, y0 - by) >= COUNTER_PRESS_LANE_MIN_DIST &&
    Math.hypot(x1 - bx, y1 - by) < COUNTER_PRESS_LANE_MIN_DIST
  );
}

/**
 * Tactic-identity shape on the base anchors: the five lanes / touchline width / inverted full-back in
 * possession, a compact block (Zone 14 shut, forwards left waiting) or a higher block out of it.
 */
export function applyGrammarAnchors(params: {
  frame: TeamGrammarFrame;
  anchors: SimVec2[];
  agents: PlayerAgentState[];
  state: PitchSimState;
  counterPressActive: boolean;
}): SimVec2[] {
  const { frame, anchors, agents, state } = params;
  if (!frame.live) return anchors;
  const { profile, isHome, hasBall, ballDepth, mode } = frame;
  const out = anchors.map((a) => ({ x: a.x, y: a.y }));
  if (hasBall) {
    const progression = mode === 'progression' || mode === 'transition_attack';
    // Five-lane occupancy: the five most advanced outfielders spread across the lanes
    if (progression && profile.fiveLaneWeight > 0.05) {
      const front: { idx: number; d: number; ly: number }[] = [];
      for (let i = 1; i < 11; i += 1) {
        if (i === frame.carrierIdx) continue;
        front.push({ idx: i, d: getAttackDepth(isHome, out[i].x), ly: toAttackerLateral(out[i].y, isHome) });
      }
      front.sort((a, b) => b.d - a.d || a.idx - b.idx);
      const five = front.slice(0, 5).sort((a, b) => a.ly - b.ly || a.idx - b.idx);
      if (five.length === 5) {
        const centers = [profile.extremoInset, GRAMMAR_CHANNEL_CENTERS[1], 0.5, GRAMMAR_CHANNEL_CENTERS[3], 1 - profile.extremoInset];
        for (let k = 0; k < 5; k += 1) {
          const ref = out[five[k].idx];
          ref.y = clamp(lerp(ref.y, fromAttackerLateral(centers[k], isHome), profile.fiveLaneWeight), 0.05, 0.95);
        }
        state.stats.fiveLaneTicks = (state.stats.fiveLaneTicks ?? 0) + 1;
      }
    }
    for (let i = 1; i < 11; i += 1) {
      const p = agents[i].profile;
      const sp = p.subPosition;
      const ly = toAttackerLateral(out[i].y, isHome);
      // Touchline width: the wide men hold the EXTREMO (wing play holds it hardest)
      if (isWideSub(sp) || p.assignedRole === 'touchline_winger' || p.assignedRole === 'overlapping_wb') {
        const tgt = ly < 0.5 ? profile.extremoInset : 1 - profile.extremoInset;
        const w = profile.wideHoldWeight * (progression ? 1 : 0.55);
        out[i].y = clamp(lerp(out[i].y, fromAttackerLateral(tgt, isHome), w), 0.04, 0.96);
      }
      // Inverted full-back: tucks into midfield beside the pivot (3-2-4-1 / 3-3-3-1)
      if (
        (sp === 'LB' || sp === 'RB') &&
        ballDepth >= 0.26 &&
        (p.assignedRole === 'inverted_fb' || profile.invertedFbWeight >= 0.5)
      ) {
        // the far-side full-back inverts (the ball-side one keeps the width) unless he is the inverted_fb role
        const ballSide = flankOf(state.ball.y, isHome);
        const mySide = ly < 0.5 ? 0 : 1;
        if (p.assignedRole === 'inverted_fb' || mySide !== ballSide) {
          const w = p.assignedRole === 'inverted_fb' ? Math.max(0.7, profile.invertedFbWeight) : profile.invertedFbWeight;
          const inLy = mySide === 0 ? 0.34 : 0.66;
          const curD = getAttackDepth(isHome, out[i].x);
          out[i].y = clamp(lerp(out[i].y, fromAttackerLateral(inLy, isHome), w), 0.08, 0.92);
          out[i].x = atkX(isHome, clamp(lerp(curD, Math.max(curD, ballDepth - 0.06), w * 0.6), 0.12, 0.7));
          state.stats.invertedFbTicks = (state.stats.invertedFbTicks ?? 0) + 1;
        }
      }
    }
    return out;
  }

  // Out of possession
  const ballLy = toAttackerLateral(state.ball.y, isHome);
  if (profile.compactBlockWeight > 0.05) {
    // compact horizontally toward the ball side, Zone 14 shut by the central midfielders
    const centreLy = lerp(0.5, ballLy, 0.35);
    for (let i = 1; i < 11; i += 1) {
      const p = agents[i].profile;
      const ly = toAttackerLateral(out[i].y, isHome);
      const squeeze = profile.compactBlockWeight * 0.28;
      let nly = lerp(ly, centreLy, squeeze);
      if (isInteriorMidSub(p.subPosition)) nly = lerp(nly, 0.5, profile.compactBlockWeight * 0.25);
      const ny = clamp(fromAttackerLateral(nly, isHome), 0.06, 0.94);
      if (!entersBallZone(state, out[i].x, out[i].y, out[i].x, ny)) out[i].y = ny;
    }
  }
  if (profile.highBlockWeight > 0.05 && ballDepth >= 0.45) {
    // the whole block steps up (engagement depth already high): squeeze the space between the lines
    const push = profile.highBlockWeight * 0.035;
    for (let i = 1; i < 11; i += 1) {
      const d = getAttackDepth(isHome, out[i].x);
      const nx = atkX(isHome, clamp(d + push, 0.1, 0.88));
      if (!entersBallZone(state, out[i].x, out[i].y, nx, out[i].y)) out[i].x = nx;
    }
  }
  if (params.counterPressActive && profile.narrowCounterPress > 0.05) {
    // narrow counter-press: the men around the ball squeeze the passing lanes out of it - the 2-3 man
    // swarm on the ball itself is the press's job, nobody else steps into the ball zone
    for (let i = 1; i < 11; i += 1) {
      const d = Math.hypot(out[i].x - state.ball.x, out[i].y - state.ball.y);
      if (d > 0.36 || d < COUNTER_PRESS_LANE_MIN_DIST) continue;
      const ny = clamp(lerp(out[i].y, state.ball.y, profile.narrowCounterPress * 0.22), 0.06, 0.94);
      if (Math.hypot(out[i].x - state.ball.x, ny - state.ball.y) >= COUNTER_PRESS_LANE_MIN_DIST) out[i].y = ny;
    }
  }
  // the counter side leaves its quickest forwards up the pitch, waiting on the last line (the waiters
  // are resolved before the press jobs are handed out, so none of them is pulled back as a cover man)
  for (let k = 0; k < frame.frontWaiterIdxs.length; k += 1) {
    const i = frame.frontWaiterIdxs[k];
    const d = getAttackDepth(isHome, out[i].x);
    out[i].x = atkX(isHome, clamp(Math.max(d, frontWaiterDepth(k)), 0.1, 0.6));
    state.stats.counterFrontWaiterTicks = (state.stats.counterFrontWaiterTicks ?? 0) + 1;
  }
  return out;
}

// ----------------------------------------------------------------------------
// 6. Per-player grammar on the support target (before ball-zone spacing / offside hold)
// ----------------------------------------------------------------------------

/** Two team-mates in one lane closer than this in depth are on the same line. */
export const STAGGER_SAME_LANE_DEPTH = 0.055;
/** ... and this close laterally share the lane. */
export const STAGGER_SAME_LANE_LAT = 0.085;
export const STAGGER_DEPTH_STEP = 0.06;
export const STAGGER_LAT_STEP = 0.03;
/** Three or more attackers within this depth band ahead of the ball = a flat line. */
export const FLAT_LINE_BAND = 0.024;

function isBackLineSubPosition(sp: string | undefined): boolean {
  return sp === 'CB' || sp === 'LB' || sp === 'RB' || sp === 'LWB' || sp === 'RWB';
}

export function isGenericSupportIntent(intent: OffBallIntentId): boolean {
  return intent === 'support_spot' || intent === 'hold_shape';
}

export interface GrammarTargetResult {
  x: number;
  y: number;
  sprintDemand: number;
  intent: OffBallIntentId;
}

/**
 * One off-ball team-mate of the carrier reads the grammar: rest defence, flank rotation beat, the
 * weak-side isolation, the 3v2 third man, the vacant lane, then the staggered diagonal angle.
 */
export function applyGrammarToSupportTarget(params: {
  frame: TeamGrammarFrame;
  state: PitchSimState;
  agents: PlayerAgentState[];
  agent: PlayerAgentState;
  idx: number;
  targetX: number;
  targetY: number;
  sprintDemand: number;
  intent: OffBallIntentId;
}): GrammarTargetResult {
  const { frame, state, agents, agent, idx } = params;
  let { targetX, targetY, sprintDemand, intent } = params;
  const res = (): GrammarTargetResult => ({ x: targetX, y: targetY, sprintDemand, intent });
  if (!frame.live || !frame.hasBall || idx === 0 || idx === frame.carrierIdx) return res();
  const { isHome, profile, ballDepth } = frame;
  const generic = isGenericSupportIntent(intent);

  // Rest defence (positional superiority) - they never get dragged beyond the ball; a back-liner
  // stays a step behind it, a pivot just under it (never folded onto the centre-backs)
  if (frame.restDefenders.has(idx) && generic) {
    const d = getAttackDepth(isHome, targetX);
    const cap = Math.max(0.14, ballDepth - (isBackLineSubPosition(agent.profile.subPosition) ? 0.09 : 0.03));
    if (d > cap) {
      targetX = atkX(isHome, cap);
      state.stats.grammarRestDefenceHolds = (state.stats.grammarRestDefenceHolds ?? 0) + 1;
    }
    return res();
  }

  // Flank rotation beat (wing play / balanced vs a low block)
  const ov = frame.flankOverrides.get(idx);
  if (ov && (generic || intent === 'overlap_run' || intent === 'underlap_run')) {
    targetX = ov.x;
    targetY = ov.y;
    sprintDemand = Math.max(sprintDemand, ov.sprint);
    intent = ov.intent;
    return res();
  }
  // a v12.40 relational role (relief, decoy, cover) is the more specific read: the grammar leaves it be
  if (!generic || agent.relationalRole) return res();

  // Qualitative superiority: the weak-side ace stays wide and high for the 1v1
  if (idx === frame.isolationIdx) {
    const w = profile.isolationWeight;
    const isoX = atkX(isHome, clamp(Math.max(ballDepth + 0.1, getAttackDepth(isHome, targetX)), 0.55, 0.8));
    const isoY = fromAttackerLateral(frame.isolationLane === 0 ? profile.extremoInset : 1 - profile.extremoInset, isHome);
    targetX = lerp(targetX, isoX, w * 0.75);
    targetY = lerp(targetY, isoY, w);
    state.stats.grammarIsolations = (state.stats.grammarIsolations ?? 0) + 1;
    return res();
  }
  if (frame.isolationIdx >= 0) {
    // ... and nobody else parks in his lane (clear for the isolation)
    const lane = resolveGrammarChannelIndex(targetY, isHome);
    if (lane === frame.isolationLane) {
      targetY = grammarChannelY(frame.isolationLane === 0 ? 1 : 3, isHome);
    }
  }

  // Numerical superiority: the third man arrives to make it 3v2 around the pressed carrier
  if (idx === frame.overloadIdx && frame.overloadPoint) {
    const w = profile.overloadWeight;
    targetX = lerp(targetX, frame.overloadPoint.x, w);
    targetY = lerp(targetY, frame.overloadPoint.y, w);
    sprintDemand = Math.max(sprintDemand, 0.84);
    state.stats.grammarOverloads = (state.stats.grammarOverloads ?? 0) + 1;
    return res();
  }

  // Vacant space: the free mind takes the empty lane (the sharper he reads it, the more he commits)
  if (idx === frame.vacancyIdx && frame.vacancyPoint) {
    const iq = resolveAgentFootballIq(agent.profile);
    const w = clamp((iq - 48) / 46, 0.12, 0.78) * profile.vacancyFillWeight;
    targetX = lerp(targetX, frame.vacancyPoint.x, w);
    targetY = lerp(targetY, frame.vacancyPoint.y, w);
    state.stats.grammarVacancyFills = (state.stats.grammarVacancyFills ?? 0) + 1;
  }

  // Staggered diagonal angles: never two in one lane at one depth, never a flat line of three
  if (profile.staggerWeight > 0.05) {
    const myD = getAttackDepth(isHome, targetX);
    const myLy = toAttackerLateral(targetY, isHome);
    let flat = 0;
    let moved = false;
    for (let j = 1; j < 11; j += 1) {
      if (j === idx || j === frame.carrierIdx) continue;
      const o = agents[j];
      const oD = getAttackDepth(isHome, o.targetX);
      const oLy = toAttackerLateral(o.targetY, isHome);
      const dd = myD - oD;
      if (!moved && Math.abs(dd) < STAGGER_SAME_LANE_DEPTH && Math.abs(myLy - oLy) < STAGGER_SAME_LANE_LAT) {
        // the higher slot steps up, the lower drops off: a diagonal instead of a pair side by side
        const step = (idx > j ? 1 : -1) * STAGGER_DEPTH_STEP * profile.staggerWeight;
        const lat = (myLy >= oLy ? 1 : -1) * STAGGER_LAT_STEP * profile.staggerWeight;
        targetX = atkX(isHome, clamp(myD + step, 0.1, 0.86));
        targetY = fromAttackerLateral(clamp(myLy + lat, 0.05, 0.95), isHome);
        moved = true;
      }
      if (oD > ballDepth && Math.abs(dd) < FLAT_LINE_BAND) flat += 1;
    }
    if (!moved && flat >= 2 && myD > ballDepth) {
      const step = (idx % 2 === 0 ? 1 : -1) * 0.04 * profile.staggerWeight;
      targetX = atkX(isHome, clamp(myD + step, 0.1, 0.86));
      moved = true;
    }
    if (moved) state.stats.grammarStaggerAdjusts = (state.stats.grammarStaggerAdjusts ?? 0) + 1;
  }
  return res();
}

/** La Volpiana: does this side drop a pivot between the centre-backs, and who? */
export function resolveLavolpianaCandidate(
  agents: readonly PlayerAgentState[],
  profile: TacticIdentityProfile,
  carrierIdx: number,
): number {
  let pivot = -1;
  let cm = -1;
  let cmLat = 999;
  for (let i = 1; i < agents.length; i += 1) {
    if (i === carrierIdx) continue;
    const p = agents[i].profile;
    if (p.assignedRole === 'ball_winner_anchor' || p.assignedRole === 'regista') return i;
    if (pivot < 0 && p.subPosition === 'CDM') pivot = i;
    if (p.subPosition === 'CM') {
      const lat = Math.abs(agents[i].y - 0.5);
      if (lat < cmLat) {
        cmLat = lat;
        cm = i;
      }
    }
  }
  if (profile.lavolpianaMode === 'role') return -1;
  if (pivot >= 0) return pivot;
  return profile.lavolpianaMode === 'always' ? cm : -1;
}
