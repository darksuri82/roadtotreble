/**
 * v12.85+ the small gestures of a match, played now and then (render-only, like the motion library).
 *
 * The watcher reads what has just happened on the pitch - a tackle won, a foul given, a chance missed,
 * a goal, a pass given away, the ball far up the other end - and puts a gesture on the man it belongs
 * to: the roar, the appeal, the open palms, hands on the head, the wince, the keeper's and the
 * centre-backs' calls, the claps and the thumbs-up between team-mates. A gesture waits until its man is
 * free to make it (on his feet, unhurried, off the ball) and is dropped if that does not come soon.
 * Every man has a long gap between two gestures and each team one between two calls, so they stay the
 * odd detail, never a show.
 *
 * Play never reads any of it: the sim's poses, RNG stream and outcomes are the same with or without.
 * Nothing here draws a random number (the cosmetic roll is a hash of the tick and the man).
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { V13GestureId } from './pitchMotionActionIdsV2';
import { isV1285Emote, V1285_EMOTE_SEC } from './pitchMotionLibrary';
import { dressStartTimer, isV13Gesture, resolveV13StripSec, V13_LOOP_GESTURES } from './pitchMotionV2Timing';
import type {
  PitchFoulStyle,
  PitchMotionEmoteCue,
  PitchMotionEmoteState,
  PitchSimState,
  PitchSpriteAction,
  PlayerAgentState,
} from './pitchSimTypes';

/** Switched off only by the parity tests (the sim must play the same with and without it). */
export const MOTION_EMOTE_CONFIG = { enabled: true };

/** A celebration run is kept on this long (s) over his running gait. */
export const EMOTE_LOOP_HOLD_SEC = 1.9;
/** A man gestures at most once in this long (s). */
export const EMOTE_MAN_GAP_SEC = 14;
/** A team's keeper / centre-backs make one call in this long (s). */
export const EMOTE_CALL_GAP_SEC = 15;
/** A standing gesture is put on a man moving slower than this (m/s) ... */
export const EMOTE_DRESS_MAX_MS = 2.1;
/** ... and is drawn while he stays under this (m/s); quicker, it is dropped. */
export const EMOTE_DRAW_MAX_MS = 2.7;

/** The poses a standing gesture is drawn over: on his feet, walking, jogging, set. */
const STANDING_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle',
  'jog',
  'walk_scan',
  'tempo_stride',
  'backpedal_track',
  'jockey_defend',
  'gk_ready',
  'gk_sidestep_shuffle',
  'gk_backpedal_track',
]);
/** ... and a celebration run over his running gait too. */
const RUN_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  ...STANDING_HOSTS,
  'sprint',
  'chase_sprint',
  'stop_and_go_burst',
]);

const LOOP_EMOTES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'celebrate_fist_pump',
  'celebrate_airplane',
  'celebrate_point_sky',
  'celebrate_teammate_clap',
  ...V13_LOOP_GESTURES,
]);
/** v13.0 the hurt man's walk: a cycle, but only ever over an unhurried gait. */
const SLOW_LOOP: PitchSpriteAction = 'story_injury_limp';
/** v13.0 how long (s) he limps before he runs it off. */
const LIMP_HOLD_SEC = 3.6;

const speedMs = (a: Pick<PlayerAgentState, 'vx' | 'vy'>): number =>
  Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M);
const gapM = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot((ax - bx) * PITCH_LENGTH_M, (ay - by) * PITCH_WIDTH_M);
const depthOf = (isHome: boolean, x: number): number => (isHome ? x : 1 - x);
const flat = (isHome: boolean, idx: number): number => (isHome ? 0 : 11) + idx;

/** Deterministic cosmetic roll in [0, 1) from the tick and a salt (no RNG draw). */
function emoteRoll(state: Pick<PitchSimState, 'simTime'>, salt: number): number {
  const tick = Math.floor(state.simTime * 60 + 0.5);
  let h = Math.imul(tick ^ 0x27d4eb2f, 0x165667b1) ^ Math.imul(salt + 0x3c6ef372, 0xd3a2646c);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function isMotionEmoteLoop(action: PitchSpriteAction): boolean {
  return LOOP_EMOTES.has(action);
}

/** How long (s) a gesture is kept on before it is dropped. */
export function resolveEmoteHoldSec(action: PitchSpriteAction): number {
  if (action === SLOW_LOOP) return LIMP_HOLD_SEC;
  if (LOOP_EMOTES.has(action)) return EMOTE_LOOP_HOLD_SEC;
  if (isV13Gesture(action)) return resolveV13StripSec(action);
  return isV1285Emote(action) ? V1285_EMOTE_SEC[action] : 0;
}

/** Whether a man's gesture is drawn now: over its engine pose, or over a host while he is unhurried. */
export function isMotionEmoteShown(
  agent: Pick<PlayerAgentState, 'spriteAction' | 'motionVariant' | 'motionVariantBase'> &
    Partial<Pick<PlayerAgentState, 'vx' | 'vy'>>,
): boolean {
  const v = agent.motionVariant;
  if (!v || (!isV1285Emote(v) && !isV13Gesture(v))) return false;
  if (agent.motionVariantBase && agent.spriteAction === agent.motionVariantBase) return true;
  // a V1285 gesture ends with the pose it dresses, a longer one of the second library is seen out
  if (agent.motionVariantBase && !isV13Gesture(v)) return false;
  if (LOOP_EMOTES.has(v) && v !== SLOW_LOOP) return RUN_HOSTS.has(agent.spriteAction);
  if (!STANDING_HOSTS.has(agent.spriteAction)) return false;
  return speedMs({ vx: agent.vx ?? 0, vy: agent.vy ?? 0 }) < EMOTE_DRAW_MAX_MS;
}

function initEmoteState(state: PitchSimState): PitchMotionEmoteState {
  return {
    homeGoals: state.homeGoalsLive,
    awayGoals: state.awayGoalsLive,
    foulKey: null,
    foulPalms: false,
    shot: null,
    flight: null,
    lastPass: null,
    beat: -1,
    manAt: Array.from({ length: 22 }, () => 0),
    callAt: [0, 0],
    queue: [],
  };
}

const teamOf = (state: PitchSimState, isHome: boolean): PlayerAgentState[] =>
  isHome ? state.homeAgents : state.awayAgents;

function isOnBall(state: PitchSimState, a: PlayerAgentState): boolean {
  return state.ball.ownerTeamIsHome === a.isHome && state.ball.ownerIdx === a.slotIndex;
}

/** On his feet and unhurried: a gesture can go on over his own stance. */
export function isStandingHost(a: PlayerAgentState): boolean {
  return STANDING_HOSTS.has(a.spriteAction) && speedMs(a) < EMOTE_DRESS_MAX_MS;
}

/** He is free to gesture: on his feet in a standing pose (a run for a celebration), off the ball, unhurried. */
function isFree(state: PitchSimState, a: PlayerAgentState, emote: PitchSpriteAction): boolean {
  if (a.sentOff || a.motionVariant || isOnBall(state, a)) return false;
  if (LOOP_EMOTES.has(emote) && emote !== SLOW_LOOP) return RUN_HOSTS.has(a.spriteAction);
  return STANDING_HOSTS.has(a.spriteAction) && speedMs(a) < EMOTE_DRESS_MAX_MS;
}

function putEmote(
  state: PitchSimState,
  em: PitchMotionEmoteState,
  a: PlayerAgentState,
  emote: PitchSpriteAction,
  base: PitchSpriteAction | null,
  faceX: number | null,
): void {
  a.motionVariant = emote;
  a.motionVariantBase = base;
  a.motionVariantTimer = dressStartTimer(a, base);
  a.motionVariantKeyLead = undefined;
  a.motionVariantFaceRight = faceX !== null && Math.abs(faceX - a.x) > 0.004 ? faceX > a.x : undefined;
  em.manAt[flat(a.isHome, a.slotIndex)] = state.simTime + EMOTE_MAN_GAP_SEC;
  const counts = state.stats.motionEmoteCounts ?? (state.stats.motionEmoteCounts = {});
  counts[emote] = (counts[emote] ?? 0) + 1;
}

function cue(
  state: PitchSimState,
  em: PitchMotionEmoteState,
  a: PlayerAgentState | undefined,
  emote: PitchSpriteAction,
  delaySec: number,
  windowSec: number,
  faceX: number | null = null,
  goalsAt?: number,
  own = false,
): void {
  if (!a || a.sentOff) return;
  if (em.manAt[flat(a.isHome, a.slotIndex)] > state.simTime) return;
  if (!own && em.queue.some((q) => q.own === true && q.isHome === a.isHome && q.idx === a.slotIndex)) return;
  // one cue per man at a time (the newest event wins)
  for (let i = em.queue.length - 1; i >= 0; i -= 1) {
    const q = em.queue[i];
    if (q.isHome === a.isHome && q.idx === a.slotIndex) em.queue.splice(i, 1);
  }
  const c: PitchMotionEmoteCue = {
    isHome: a.isHome,
    idx: a.slotIndex,
    emote,
    notBefore: state.simTime + delaySec,
    until: state.simTime + delaySec + windowSec,
    faceX,
    goalsAt,
    own,
  };
  em.queue.push(c);
  if (em.queue.length > 12) em.queue.shift();
}

/** v13.0 a gesture of the second library waits for its man to be free, like the others. */
export function cueGesture(
  state: PitchSimState,
  a: PlayerAgentState,
  gesture: V13GestureId,
  delaySec: number,
  windowSec: number,
  faceX: number | null = null,
  /** The moment is his (a card, a goal let in): it does not wait for his gap to the last gesture. */
  own = false,
): void {
  if (!MOTION_EMOTE_CONFIG.enabled) return;
  const em = state.motionEmote ?? (state.motionEmote = initEmoteState(state));
  if (own) em.manAt[flat(a.isHome, a.slotIndex)] = state.simTime;
  cue(state, em, a, gesture, delaySec, windowSec, faceX, undefined, own);
}

/** v13.0 ... or goes on at once: a set piece's own ritual, a celebration over its pose. */
export function gestureNow(
  state: PitchSimState,
  a: PlayerAgentState,
  gesture: V13GestureId,
  base: PitchSpriteAction | null,
  faceX: number | null = null,
): void {
  if (!MOTION_EMOTE_CONFIG.enabled || a.sentOff) return;
  const em = state.motionEmote ?? (state.motionEmote = initEmoteState(state));
  const onPose = base ?? (STANDING_HOSTS.has(a.spriteAction) ? null : a.spriteAction);
  putEmote(state, em, a, gesture, onPose, faceX);
}

/** The nearest team-mate of `a` (keeper left out unless asked) within `maxM`, not in `skip`. */
function nearestMate(
  state: PitchSimState,
  a: PlayerAgentState,
  maxM: number,
  withKeeper = false,
  skip = -1,
): PlayerAgentState | undefined {
  let best: PlayerAgentState | undefined;
  let bestD = maxM;
  for (const m of teamOf(state, a.isHome)) {
    if (m === a || m.sentOff || m.slotIndex === skip || (!withKeeper && m.slotIndex === 0)) continue;
    const d = gapM(m.x, m.y, a.x, a.y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

// ============================================================================
// Hooks from the moments the motion dressing already reads
// ============================================================================

/** A defender won it (a tackle, a block, a header clear): a small roar now and then, a team-mate's clap. */
export function noteDefensiveWin(state: PitchSimState, man: PlayerAgentState, kind: 'tackle' | 'block' | 'header'): void {
  if (!MOTION_EMOTE_CONFIG.enabled || man.slotIndex === 0) return;
  const em = state.motionEmote ?? (state.motionEmote = initEmoteState(state));
  const salt = man.slotIndex * 37 + (man.isHome ? 5 : 11);
  const u = emoteRoll(state, salt);
  const share = kind === 'block' ? 0.42 : kind === 'tackle' ? 0.3 : 0.18;
  if (u < share) cue(state, em, man, 'react_fist_clench', 0.35, 2.2);
  const mate = nearestMate(state, man, 17);
  if (mate && emoteRoll(state, salt + 101) < (kind === 'block' ? 0.3 : 0.2)) {
    cue(state, em, mate, emoteRoll(state, salt + 211) < 0.6 ? 'mate_clap_encourage' : 'mate_thumbs_up', 0.6, 2.2, man.x);
  }
}

// ============================================================================
// The watcher (every step)
// ============================================================================

function teamGoals(state: PitchSimState, isHome: boolean): number {
  return isHome ? state.homeGoalsLive : state.awayGoalsLive;
}

function watchGoals(state: PitchSimState, em: PitchMotionEmoteState): void {
  const hg = state.homeGoalsLive;
  const ag = state.awayGoalsLive;
  if (hg === em.homeGoals && ag === em.awayGoals) return;
  const scoredHome = hg > em.homeGoals;
  const scoredAway = ag > em.awayGoals;
  em.homeGoals = hg;
  em.awayGoals = ag;
  if (scoredHome === scoredAway) return;
  const scoringIsHome = scoredHome;
  const conceding = teamOf(state, !scoringIsHome);
  // the goal wipes out what was waiting, except the moments that are a man's own
  for (let i = em.queue.length - 1; i >= 0; i -= 1) if (em.queue[i].own !== true) em.queue.splice(i, 1);
  // the beaten keeper and the two men nearest his goal
  const gk = conceding[0];
  if (gk) {
    const u = emoteRoll(state, 401);
    if (u < 0.5) cue(state, em, gk, 'react_hands_on_head', 0.45, 1.6);
    else if (u < 0.82) cue(state, em, gk, 'react_frustrated_swipe', 0.45, 1.6);
  }
  const goalX = scoringIsHome ? 1 : 0;
  const near = conceding
    .filter((a) => a.slotIndex !== 0 && !a.sentOff && gapM(a.x, a.y, goalX, 0.5) < 30)
    .sort((a, b) => gapM(a.x, a.y, goalX, 0.5) - gapM(b.x, b.y, goalX, 0.5) || a.slotIndex - b.slotIndex)
    .slice(0, 2);
  near.forEach((a, k) => {
    const u = emoteRoll(state, 431 + k * 17);
    if (u < 0.55) cue(state, em, a, u < 0.35 ? 'react_hands_on_head' : 'react_frustrated_swipe', 0.5 + k * 0.2, 1.5);
  });
  // the scorer's side: the far keeper's roar, a man or two clapping as they come in
  const scoring = teamOf(state, scoringIsHome);
  const own = scoring[0];
  if (own && emoteRoll(state, 467) < 0.6) cue(state, em, own, 'react_fist_clench', 0.3, 1.8);
  const dir = state.director;
  const celebrating = new Set<number>([dir?.scorerIdx ?? -1, ...(dir?.celebrateMateIdxs ?? [])]);
  const scorer = dir ? scoring[dir.scorerIdx] : undefined;
  if (scorer) {
    const clappers = scoring
      .filter((a) => a.slotIndex !== 0 && !celebrating.has(a.slotIndex) && !a.sentOff && gapM(a.x, a.y, scorer.x, scorer.y) < 34)
      .sort((a, b) => gapM(a.x, a.y, scorer.x, scorer.y) - gapM(b.x, b.y, scorer.x, scorer.y) || a.slotIndex - b.slotIndex)
      .slice(0, 2);
    clappers.forEach((a, k) => {
      if (emoteRoll(state, 491 + k * 13) < 0.55) cue(state, em, a, 'celebrate_teammate_clap', 0.2 + k * 0.25, 1.4, scorer.x);
    });
  }
}

const HARD_FOULS: ReadonlySet<PitchFoulStyle> = new Set<PitchFoulStyle>(['tackle', 'slide', 'trip', 'high_foot', 'shove']);

function watchFoul(state: PitchSimState, em: PitchMotionEmoteState): void {
  const fh = state.foulSpotHighlight;
  if (!fh) {
    em.foulKey = null;
    return;
  }
  const key = `${fh.victimIsHome ? 'h' : 'a'}${fh.victimIdx}:${fh.foulerIdx}:${Math.round(fh.x * 1000)}:${Math.round(fh.y * 1000)}`;
  if (key !== em.foulKey) {
    em.foulKey = key;
    em.foulPalms = false;
    const victim = teamOf(state, fh.victimIsHome)[fh.victimIdx];
    const fouler = teamOf(state, !fh.victimIsHome)[fh.foulerIdx];
    if (victim) {
      const u = emoteRoll(state, 503 + fh.victimIdx);
      const hard = HARD_FOULS.has(fh.style);
      // he gets up first (the cue waits for him to be on his feet)
      const emote: PitchSpriteAction = hard && u < 0.5 ? 'react_pain_wince' : 'react_arms_appeal';
      if (u < 0.8) cue(state, em, victim, emote, 0.3, 6, fouler ? fouler.x : null);
      const mate = nearestMate(state, victim, 16);
      if (mate && emoteRoll(state, 541 + fh.victimIdx) < 0.3) cue(state, em, mate, 'react_arms_appeal', 0.7, 2.5);
    }
  }
  // the fouler's arms-up at the call: now and then shown as the open palms
  if (fh.protested && !em.foulPalms) {
    em.foulPalms = true;
    const fouler = teamOf(state, !fh.victimIsHome)[fh.foulerIdx];
    if (
      fouler &&
      !fouler.motionVariant &&
      fouler.spriteAction === 'set_piece_signal_double' &&
      emoteRoll(state, 577 + fh.foulerIdx) < 0.6
    ) {
      putEmote(state, em, fouler, 'react_innocent_palms', 'set_piece_signal_double', null);
    }
  }
}

function watchShot(state: PitchSimState, em: PitchMotionEmoteState): void {
  const s = state.openPlayShot;
  if (s && !s.resolved && !em.shot) {
    const lp = em.lastPass;
    const shooterIdx = s.shooterIdx ?? -1;
    const passerIdx =
      lp && lp.isHome === s.isHome && lp.receiverIdx === shooterIdx && state.simTime - lp.at < 3 ? lp.passerIdx : -1;
    em.shot = { isHome: s.isHome, shooterIdx, xg: s.xg ?? 0.08, goalsAt: teamGoals(state, s.isHome), passerIdx };
    return;
  }
  const shot = em.shot;
  if (!shot || (s && !s.resolved)) return;
  em.shot = null;
  if (teamGoals(state, shot.isHome) !== shot.goalsAt) return;
  const shooter = teamOf(state, shot.isHome)[shot.shooterIdx];
  if (!shooter) return;
  const u = emoteRoll(state, 601 + shot.shooterIdx);
  // a big chance gone: hands on the head; a half-chance: the arm slashed down; a long shot: nothing
  if (shot.xg >= 0.17 && u < 0.7) cue(state, em, shooter, 'react_hands_on_head', 0.5, 1.8, null, shot.goalsAt);
  else if (shot.xg >= 0.07 && u < 0.4) cue(state, em, shooter, 'react_frustrated_swipe', 0.45, 1.6, null, shot.goalsAt);
  // the man who made it: "unlucky" (or the shooter thanks him for the ball)
  const passer = shot.passerIdx >= 0 ? teamOf(state, shot.isHome)[shot.passerIdx] : undefined;
  if (passer && emoteRoll(state, 631 + shot.passerIdx) < 0.35) {
    cue(state, em, passer, 'mate_clap_encourage', 0.8, 2.2, shooter.x, shot.goalsAt);
  } else if (passer && shot.xg < 0.17 && u >= 0.4 && u < 0.62) {
    cue(state, em, shooter, 'mate_point_thanks', 0.6, 1.8, passer.x, shot.goalsAt);
  }
}

function watchPasses(state: PitchSimState, em: PitchMotionEmoteState): void {
  const ball = state.ball;
  if (ball.ownerIdx === null) {
    if (!em.flight && ball.passTargetIdx !== null && ball.passTargetTeamIsHome === ball.lastTouchTeamIsHome) {
      em.flight = {
        isHome: ball.lastTouchTeamIsHome,
        passerIdx: ball.lastTouchIdx,
        targetIdx: ball.passTargetIdx,
        at: state.simTime,
      };
    }
    return;
  }
  const f = em.flight;
  if (!f) return;
  em.flight = null;
  if (state.simTime - f.at > 4) return;
  if (ball.ownerTeamIsHome === f.isHome) {
    if (ball.ownerIdx !== f.passerIdx) {
      em.lastPass = { isHome: f.isHome, passerIdx: f.passerIdx, receiverIdx: ball.ownerIdx, at: state.simTime };
    }
    return;
  }
  // given away: the passer's raised hand now and then
  const passer = teamOf(state, f.isHome)[f.passerIdx];
  if (passer && passer.slotIndex !== 0 && emoteRoll(state, 661 + f.passerIdx) < 0.28) {
    cue(state, em, passer, 'mate_hand_raise_sorry', 0.35, 1.8);
  }
}

/** Whether play is live (no restart staged, no goal / highlight scene, no whistle beat). */
function isLivePlay(state: PitchSimState): boolean {
  return (
    !state.restart &&
    !state.director &&
    !state.kickoffPending &&
    !state.sceneCut &&
    state.whistlePauseTimer <= 0 &&
    !state.addedTime?.finalWhistle
  );
}

/** Twice a second in live play: the keeper's and the centre-backs' calls, now and then. */
function watchCalls(state: PitchSimState, em: PitchMotionEmoteState): void {
  if (!isLivePlay(state)) return;
  const ball = state.ball;
  for (let t = 0; t < 2; t += 1) {
    const isHome = t === 0;
    if (em.callAt[t] > state.simTime) continue;
    const team = teamOf(state, isHome);
    const ballDepth = depthOf(isHome, ball.x);
    const ours = ball.ownerTeamIsHome === isHome;
    const theirs = ball.ownerTeamIsHome === !isHome;
    const attackX = isHome ? 1 : 0;
    for (const cb of team) {
      if (cb.slotIndex === 0 || cb.profile.subPosition !== 'CB' || em.manAt[flat(isHome, cb.slotIndex)] > state.simTime) continue;
      if (!isFree(state, cb, 'cb_line_push_up')) continue;
      const u = emoteRoll(state, 733 + cb.slotIndex * 7 + t);
      if (ours && ballDepth >= 0.56 && u < 0.12) {
        // ours, up the pitch: "up, up" - the line steps on
        putEmote(state, em, cb, 'cb_line_push_up', null, attackX);
        em.callAt[t] = state.simTime + EMOTE_CALL_GAP_SEC;
        break;
      }
      if (theirs && gapM(ball.x, ball.y, cb.x, cb.y) > 24 && u < 0.1) {
        // theirs, away from him: a runner coming near him is pointed out for a team-mate to pick up
        let runner: PlayerAgentState | undefined;
        let bestD = 15;
        for (const o of teamOf(state, !isHome)) {
          if (o.slotIndex === 0 || o.sentOff || isOnBall(state, o)) continue;
          const d = gapM(o.x, o.y, cb.x, cb.y);
          if (d > 4 && d < bestD) {
            bestD = d;
            runner = o;
          }
        }
        if (runner) {
          putEmote(state, em, cb, 'cb_point_mark', null, runner.x);
          em.callAt[t] = state.simTime + EMOTE_CALL_GAP_SEC;
          break;
        }
      }
    }
    // the keeper, with the ball up the other end: points his men to their spots / claps them on
    const gk = team[0];
    if (em.callAt[t] > state.simTime) continue;
    if (gk && ballDepth > 0.45 && isFree(state, gk, 'gk_command_point') && em.manAt[flat(isHome, 0)] <= state.simTime) {
      const u = emoteRoll(state, 701 + t);
      if (u < 0.04) {
        putEmote(state, em, gk, u < 0.028 ? 'gk_command_point' : 'gk_clap_rally', null, attackX);
        em.callAt[t] = state.simTime + EMOTE_CALL_GAP_SEC;
      }
    }
  }
}

function drainQueue(state: PitchSimState, em: PitchMotionEmoteState): void {
  for (let i = em.queue.length - 1; i >= 0; i -= 1) {
    const q = em.queue[i];
    if (state.simTime > q.until || (q.goalsAt !== undefined && teamGoals(state, q.isHome) !== q.goalsAt)) {
      em.queue.splice(i, 1);
      continue;
    }
    if (state.simTime < q.notBefore) continue;
    const a = teamOf(state, q.isHome)[q.idx];
    // gone, or he has made a gesture since the cue was put in
    if (!a || a.sentOff || em.manAt[flat(q.isHome, q.idx)] > state.simTime) {
      em.queue.splice(i, 1);
      continue;
    }
    if (!isFree(state, a, q.emote)) continue;
    putEmote(state, em, a, q.emote, null, q.faceX);
    em.queue.splice(i, 1);
  }
}

/** Every step (after the motion dressing): the watcher reads the moment, the waiting gestures go on. */
export function stepMotionEmotes(state: PitchSimState): void {
  if (!MOTION_EMOTE_CONFIG.enabled) return;
  const em = state.motionEmote ?? (state.motionEmote = initEmoteState(state));
  watchGoals(state, em);
  watchFoul(state, em);
  watchShot(state, em);
  watchPasses(state, em);
  const beat = Math.floor(state.simTime * 2);
  if (beat !== em.beat) {
    em.beat = beat;
    watchCalls(state, em);
  }
  drainQueue(state, em);
}
