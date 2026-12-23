/**
 * v12.71 the crowd director: the stadium crowd knows which side it is on, the score, the clock and what
 * kind of match it is. It turns the event feed into crowd reactions (a roar for a home goal, the away end
 * celebrating in its corner while the home stands fall silent, an "oh!" for a home chance that went wide,
 * a sigh of relief when the visitors miss, boos for a card against the home side, whistles for the end
 * when the home side are holding a lead late on) and a bed level for the constant murmur.
 *
 * Pure and render-only: it reads the feed and a few numbers from the match, counts time in match seconds
 * (so 1x / 2x / 4x and the tactical view hear the same crowd), uses no RNG and writes nothing back.
 */
import type { PitchFeedEvent } from './pitchMatchEventFeed';

export type CrowdReactionId =
  | 'goal_roar'
  | 'away_roar'
  | 'crowd_oh'
  | 'crowd_rise'
  | 'relief'
  | 'boo'
  | 'cheer_small'
  | 'applause'
  | 'derision'
  /** v13.0 a home end's shoulders dropping, a keeper cheered to the roof, the drum of the last ten minutes */
  | 'crowd_groan'
  | 'save_roar'
  | 'late_drum';

export interface CrowdReaction {
  id: CrowdReactionId;
  /** level multiplier on the reaction's own base level */
  gain: number;
  /** stereo position -1..1 (the away end sits to the right) */
  pan: number;
  /** pitch shift in semitones */
  semitones?: number;
  /** cut the tail after this many seconds (fast-forward) */
  maxDur?: number;
}

export interface CrowdMatchContext {
  /** the user's side (the away end is turned up when the user's club is the visitor) */
  userSide: 'home' | 'away' | null;
  bigMatch: boolean;
  derby: boolean;
  /** a final at a neutral ground: both ends are as loud */
  neutral: boolean;
  knockoutDecider: boolean;
}

export interface CrowdFrameInput {
  /** match seconds simulated since the last call */
  dt: number;
  minute: number;
  homeGoals: number;
  awayGoals: number;
  /** ball position along the pitch, 0 the home goal, 1 the away goal */
  ballX: number;
  /** null while the ball is loose */
  homeInPossession: boolean | null;
  /** playback speed (1, 2, 4): 2x drops the periodic chants, 4x keeps only the big moments, short */
  speed: number;
}

export interface CrowdDirectorState {
  readonly ctx: CrowdMatchContext;
  time: number;
  /** 0..1, jumps on a big moment and fades in match time */
  excitement: number;
  /** 0..1, the home end's silence after conceding (recovers over ~12 match seconds) */
  stun: number;
  /** match second of the next late-game chant (whistles for the end / a push) */
  nextLateCallAt: number;
  pending: { at: number; reaction: CrowdReaction }[];
  /** counts reactions for small, even variation (no RNG) */
  serial: number;
  /** the final whistle has gone: no more chants for the end */
  ended: boolean;
  /** v13.0 late pushes so far (the hands, then the drum), and the match second the next build-up may be heard */
  pushes: number;
  nextSwellAt: number;
}

/**
 * Real derbies and classic rivalries between clubs in the game (club ids of `leagues.json`). Add one only
 * with a verified, long-standing rivalry.
 */
export const PITCH_DERBY_PAIRS: readonly (readonly [string, string])[] = [
  ['epl-mci', 'epl-mun'], // Manchester derby
  ['epl-liv', 'epl-eve'], // Merseyside derby
  ['epl-ars', 'epl-tot'], // North London derby
  ['epl-new', 'epl-sun'], // Tyne-Wear derby
  ['lal-rma', 'lal-bar'], // El Clasico
  ['lal-rma', 'lal-atm'], // Madrid derby
  ['lal-bar', 'lal-esp'], // Barcelona derby
  ['lal-sev', 'lal-bet'], // Seville derby
  ['lal-ath', 'lal-rso'], // Basque derby
  ['ser-int', 'ser-acm'], // Derby della Madonnina
  ['ser-rom', 'ser-laz'], // Derby della Capitale
  ['ser-juv', 'ser-tor'], // Derby della Mole
  ['bun-bvb', 'bun-s04'], // Revierderby
  ['bun-bay', 'bun-bvb'], // Der Klassiker
  ['bun-hsv', 'bun-svw'], // Nordderby
  ['lig-psg', 'lig-om'], // Le Classique
];

export function isPitchDerby(homeTeamId: string, awayTeamId: string): boolean {
  return PITCH_DERBY_PAIRS.some(([a, b]) => (a === homeTeamId && b === awayTeamId) || (b === homeTeamId && a === awayTeamId));
}

/** Pan of the away end. */
const AWAY_END_PAN = 0.72;
const EXCITEMENT_DECAY_PER_SEC = 0.32;
const STUN_RECOVERY_SEC = 12;
const LATE_CALL_GAP_SEC = 22;
/** v13.0 a build-up is answered at most this often (match s) */
const BUILD_UP_GAP_SEC = 40;
/** reactions kept at 4x (the big moments), each cut short */
const FAST_KEEP: ReadonlySet<CrowdReactionId> = new Set<CrowdReactionId>(['goal_roar', 'away_roar', 'crowd_oh', 'relief', 'boo', 'save_roar']);
const FAST_MAX_DUR = 2.2;

export function createCrowdDirector(ctx: CrowdMatchContext): CrowdDirectorState {
  return { ctx, time: 0, excitement: 0, stun: 0, nextLateCallAt: 0, pending: [], serial: 0, ended: false, pushes: 0, nextSwellAt: 0 };
}

/** Context loudness (dB-ish 0..1 lift): a final, a derby, a big match. */
export function resolveCrowdContextBoost(ctx: CrowdMatchContext): number {
  return Math.min(0.22, (ctx.neutral ? 0.1 : 0) + (ctx.derby ? 0.12 : 0) + (ctx.bigMatch ? 0.08 : 0) + (ctx.knockoutDecider ? 0.05 : 0));
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * The constant murmur 0..1: louder in a big match, when the ball is near a goal, late in a close game;
 * quiet after the home side concede.
 */
export function resolveCrowdBedLevel(state: CrowdDirectorState, input: CrowdFrameInput): number {
  const ctx = state.ctx;
  const diff = input.homeGoals - input.awayGoals;
  const late = input.minute >= 75 && Math.abs(diff) <= 1 ? clamp01((input.minute - 75) / 15) : 0;
  // danger: the home side near the away goal, or the visitors near the home goal (a tense murmur)
  const homeDanger = input.homeInPossession === true ? clamp01((input.ballX - 0.62) / 0.3) : 0;
  const awayDanger = input.homeInPossession === false ? clamp01((0.38 - input.ballX) / 0.3) * 0.7 : 0;
  const mood = ctx.neutral ? 0 : clamp01(0.5 + diff * 0.12) - 0.5;
  const level =
    0.22 +
    resolveCrowdContextBoost(ctx) +
    state.excitement * 0.42 +
    Math.max(homeDanger, awayDanger) * 0.12 +
    late * 0.1 +
    mood * 0.12 -
    state.stun * 0.55;
  return clamp01(level);
}

function homeFor(ctx: CrowdMatchContext): number {
  // the home stands' share of the noise (a neutral final splits it)
  return ctx.neutral ? 0.75 : 1;
}

/** The crowd's answer to one feed event (pure: the time-delayed follow-ups are returned separately). */
export function resolveCrowdReactions(
  state: CrowdDirectorState,
  e: PitchFeedEvent,
  input: CrowdFrameInput,
): { now: CrowdReaction[]; later: { delay: number; reaction: CrowdReaction }[] } {
  const ctx = state.ctx;
  const boost = resolveCrowdContextBoost(ctx);
  const awayGain = ctx.neutral ? 0.85 : ctx.userSide === 'away' ? 0.62 : 0.4;
  const home = homeFor(ctx);
  const now: CrowdReaction[] = [];
  const later: { delay: number; reaction: CrowdReaction }[] = [];
  switch (e.kind) {
    case 'goal': {
      // a goal that changes the result late on is louder and longer
      const diffAfter = input.homeGoals - input.awayGoals;
      const decisive = input.minute >= 75 && Math.abs(diffAfter) <= 1 ? 0.18 : 0;
      if (e.isHome) {
        now.push({ id: 'goal_roar', gain: (1 + boost * 0.5 + decisive) * home, pan: ctx.neutral ? -0.35 : 0 });
        later.push({ delay: 3.4, reaction: { id: 'applause', gain: 0.75 * home, pan: 0 } });
        later.push({ delay: 6.2, reaction: { id: 'cheer_small', gain: 0.55 * home, pan: 0 } });
      } else if (ctx.neutral) {
        now.push({ id: 'goal_roar', gain: (1 + boost * 0.5 + decisive) * home, pan: 0.35 });
        later.push({ delay: 3.4, reaction: { id: 'applause', gain: 0.7 * home, pan: 0.3 } });
      } else {
        // the away end in its corner; the home stands go quiet (and boo in a derby / a big match)
        now.push({ id: 'away_roar', gain: awayGain * (1 + decisive), pan: AWAY_END_PAN });
        if (decisive > 0) later.push({ delay: 0.5, reaction: { id: 'crowd_groan', gain: 0.9, pan: -0.15 } });
        if (ctx.derby || ctx.bigMatch) later.push({ delay: 3, reaction: { id: 'boo', gain: 0.45, pan: -0.2 } });
      }
      break;
    }
    case 'save':
      if (e.shooterIsHome) now.push({ id: 'crowd_oh', gain: 0.85, pan: 0 });
      else if (e.big) {
        // a save the whole ground gets up for
        now.push({ id: 'save_roar', gain: 0.95 + boost * 0.4, pan: 0 });
        later.push({ delay: 1.6, reaction: { id: 'applause', gain: 0.7, pan: 0 } });
      } else now.push({ id: 'applause', gain: 0.62, pan: 0 }, { id: 'cheer_small', gain: 0.5, pan: 0 });
      break;
    case 'woodwork':
      if (e.shooterIsHome) now.push({ id: 'crowd_oh', gain: 1, pan: 0, semitones: 1 });
      else now.push({ id: 'relief', gain: 0.85, pan: 0 });
      break;
    case 'block':
      if (e.shooterIsHome) now.push({ id: 'crowd_oh', gain: 0.45, pan: 0, semitones: -1 });
      break;
    case 'chance_end': {
      // "oh!" in proportion to how good it was; the visitors missing is a sigh of relief
      const size = Math.max(0.42, Math.min(1, 0.42 + e.xg * 1.6));
      if (e.isHome) {
        now.push({ id: 'crowd_oh', gain: size, pan: 0, semitones: e.xg >= 0.3 ? 1 : 0 });
        // one that had to go in: the hands go to the heads
        if (e.xg >= 0.45) later.push({ delay: 0.9, reaction: { id: 'crowd_groan', gain: 0.75, pan: 0 } });
      }
      else now.push({ id: 'relief', gain: Math.max(0.5, size * 0.9), pan: 0 });
      break;
    }
    case 'card':
      if (e.isHome) now.push({ id: 'boo', gain: e.red ? 0.85 : 0.45, pan: -0.15 });
      else now.push({ id: 'cheer_small', gain: e.red ? 0.9 : 0.42, pan: 0 });
      break;
    case 'corner':
      if (e.isHome) now.push({ id: 'applause', gain: 0.5, pan: 0 });
      break;
    case 'offside':
      if (e.isHome) now.push({ id: 'boo', gain: 0.3, pan: -0.1 });
      else now.push({ id: 'cheer_small', gain: 0.32, pan: 0 });
      break;
    case 'big_chance':
      now.push({ id: 'crowd_rise', gain: e.isHome ? 1 : 0.55, pan: 0 });
      break;
    case 'whistle': {
      const diff = input.homeGoals - input.awayGoals;
      if (e.call === 'kickoff' && input.minute <= 46.5 && Math.abs(diff) === 0 && input.homeGoals === 0) {
        now.push({ id: 'applause', gain: 0.55, pan: 0 });
      } else if (e.call === 'half') {
        now.push({ id: diff < 0 && !ctx.neutral ? 'boo' : 'applause', gain: diff < 0 ? 0.35 : 0.5, pan: 0 });
      } else if (e.call === 'final') {
        if (ctx.neutral || diff === 0) now.push({ id: 'applause', gain: 0.7, pan: 0 });
        else if (diff > 0) now.push({ id: 'goal_roar', gain: 0.62, pan: 0 }, { id: 'applause', gain: 0.8, pan: 0 });
        else now.push({ id: 'boo', gain: 0.7, pan: -0.1 }, { id: 'away_roar', gain: awayGain * 0.8, pan: AWAY_END_PAN });
      }
      break;
    }
    default:
      break;
  }
  return { now, later };
}

function fitToSpeed(r: CrowdReaction, speed: number): CrowdReaction | null {
  if (speed >= 3.5) {
    if (!FAST_KEEP.has(r.id)) return null;
    if (r.id === 'crowd_oh' && r.gain < 0.6) return null;
    return { ...r, maxDur: Math.min(r.maxDur ?? FAST_MAX_DUR, FAST_MAX_DUR) };
  }
  if (speed >= 1.5) return { ...r, maxDur: r.maxDur ?? 4 };
  return r;
}

/**
 * One step of match time: the reactions to play now and the bed level. Call it once per simulated step,
 * with the feed events of that step.
 */
export function stepCrowdDirector(
  state: CrowdDirectorState,
  input: CrowdFrameInput,
  events: readonly PitchFeedEvent[],
): { reactions: CrowdReaction[]; bed: number } {
  const dt = Math.max(0, input.dt);
  state.time += dt;
  state.excitement = Math.max(0, state.excitement - dt * EXCITEMENT_DECAY_PER_SEC);
  state.stun = Math.max(0, state.stun - dt / STUN_RECOVERY_SEC);
  const out: CrowdReaction[] = [];
  const push = (r: CrowdReaction) => {
    const fitted = fitToSpeed(r, input.speed);
    if (fitted) out.push(fitted);
  };

  for (const e of events) {
    if (e.kind === 'goal') {
      if (e.isHome || state.ctx.neutral) state.excitement = 1;
      else {
        state.excitement = Math.max(state.excitement, 0.3);
        state.stun = 1;
      }
    } else if (e.kind === 'save' || e.kind === 'woodwork') state.excitement = Math.max(state.excitement, 0.75);
    else if (e.kind === 'chance_end') state.excitement = Math.max(state.excitement, 0.45 + e.xg * 0.6);
    else if (e.kind === 'big_chance') state.excitement = Math.max(state.excitement, e.isHome ? 0.55 : 0.4);
    else if (e.kind === 'card' && e.red) state.excitement = Math.max(state.excitement, 0.6);
    else if (e.kind === 'whistle' && e.call === 'final') state.ended = true;
    const { now, later } = resolveCrowdReactions(state, e, input);
    for (const r of now) push(r);
    // the follow-ups (applause after the roar ...) belong to the 1x / 2x broadcast
    if (input.speed < 3.5) for (const l of later) state.pending.push({ at: state.time + l.delay, reaction: l.reaction });
  }

  if (state.pending.length > 0) {
    const due = state.pending.filter((p) => p.at <= state.time);
    if (due.length > 0) {
      state.pending = state.pending.filter((p) => p.at > state.time);
      for (const p of due) push(p.reaction);
    }
  }

  // late drama, at 1x only (a chant at 2x / 4x would pile up): whistles for the end, or a push
  if (input.speed < 1.5 && !state.ctx.neutral && !state.ended && input.minute >= 80 && state.time >= state.nextLateCallAt) {
    const diff = input.homeGoals - input.awayGoals;
    if (diff === 1 || diff === 2) {
      push({ id: 'derision', gain: 0.42, pan: 0 });
      state.nextLateCallAt = state.time + LATE_CALL_GAP_SEC + (state.serial % 3) * 3;
    } else if (diff === -1 || diff === 0) {
      push(state.pushes % 2 === 0 ? { id: 'applause', gain: 0.55, pan: 0 } : { id: 'late_drum', gain: 0.9, pan: -0.2 });
      state.pushes += 1;
      state.nextLateCallAt = state.time + LATE_CALL_GAP_SEC + 4 + (state.serial % 3) * 3;
    } else {
      state.nextLateCallAt = state.time + LATE_CALL_GAP_SEC;
    }
  }
  // the ground lifting as the home side come into the last quarter of the pitch (1x, not too often)
  if (
    input.speed < 1.5 &&
    !state.ended &&
    input.homeInPossession === true &&
    input.ballX > 0.76 &&
    state.stun < 0.3 &&
    state.time >= state.nextSwellAt
  ) {
    push({ id: 'crowd_rise', gain: 0.42, pan: 0.15 });
    state.nextSwellAt = state.time + BUILD_UP_GAP_SEC;
  }
  state.serial += out.length;
  return { reactions: out, bed: resolveCrowdBedLevel(state, input) };
}
