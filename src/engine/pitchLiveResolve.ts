/**
 * v12.55 live-resolved match ("라이브 판정").
 *
 * Nothing about the attacking play is decided before it happens. The result engine's goal / save /
 * chance records are not replayed; the 2D pitch plays the match and reports what really happened:
 * a ball wholly over the goal line between the posts and under the bar is a goal, credited to the
 * last attacking touch (a shot deflected in off a defender or the keeper stays the shooter's), and an
 * attacking pass just before it is the assist. Bookings and substitutions still come from the record.
 *
 * Pure helpers only (no sim stepping): touch history, scorer / assist / own-goal resolution, a simple
 * distance + angle xG model and the play-driven highlight trigger.
 */
import type { MatchEvent } from '../types/league';
import type { BallFlightType, PitchLiveMoment, PitchLiveTouch, PitchSimState, PlayerAgentState } from './pitchSimTypes';
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import {
  isCombinationGoal,
  keeperClaimLine,
  LIVE_GOAL_ORIGIN_LABELS,
  liveGoalLine,
  liveGoalScoreTail,
  LONG_MOVE_GOAL_MIN_PASSES,
  LONG_RANGE_GOAL_M,
  resolveLiveGoalWord,
} from './matchLineBank';
import type { LiveGoalLineInput, LiveGoalOrigin, LiveGoalWord } from './matchLineBank';
import { HIGH_WIN_MIN_DEPTH, isWideBall } from './pitchBallWon';
import { readMove } from './pitchMoveLedger';

/** Result-engine records that a live-resolved match does not replay (decided on the pitch instead). */
// v12.56 bookings too: a live half's cards are the referee's answer to the pitch's own fouls
export const LIVE_RESOLVED_EVENT_TYPES: readonly MatchEvent['type'][] = ['goal', 'save', 'chance', 'var_offside', 'yellow', 'red'];

export function isLiveResolvedEventType(type: MatchEvent['type']): boolean {
  return LIVE_RESOLVED_EVENT_TYPES.includes(type);
}

/** The record events a live-resolved half still plays (bookings, substitutions ...). */
export function filterLiveResolveScheduledEvents(
  events: { key: string; event: MatchEvent }[],
): { key: string; event: MatchEvent }[] {
  return events.filter(({ event }) => !isLiveResolvedEventType(event.type));
}

/** Touches kept for scorer / assist resolution. */
export const PITCH_LIVE_TOUCH_HISTORY = 8;
/** A defender's / keeper's touch this soon after a shot is a deflection: the goal stays the shooter's. */
export const LIVE_DEFLECTION_CREDIT_SEC = 1.4;
/** An attacking pass counts as the assist when the scorer's touch came within this many seconds. */
export const LIVE_ASSIST_WINDOW_SEC = 9;

/**
 * Records the ball's touches as they happen (called once per sim step). The ball counts every touch
 * (`touchSeq`); a new toucher opens an entry, the same toucher keeps his and the entry takes the kind
 * of what he did with it last (a pass or a shot struck from his foot).
 */
export function observeLiveTouches(state: PitchSimState): void {
  const ball = state.ball;
  const seq = ball.touchSeq ?? 0;
  const touches = state.liveTouches;
  const last = touches.length > 0 ? touches[touches.length - 1] : null;
  const kind: PitchLiveTouch['kind'] =
    ball.ownerIdx !== null
      ? 'other'
      : ball.flightType === 'shot'
        ? 'shot'
        : ball.flightType === 'ground_pass' ||
            ball.flightType === 'through_ball' ||
            ball.flightType === 'cross' ||
            ball.flightType === 'long_switch'
          ? 'pass'
          : 'other';
  if (seq !== state.liveTouchSeqSeen) {
    state.liveTouchSeqSeen = seq;
    const isHome = ball.lastTouchTeamIsHome;
    const idx = ball.lastTouchIdx;
    if (last && last.isHome === isHome && last.idx === idx) {
      last.t = state.simTime;
      if (kind !== 'other') last.kind = kind;
      return;
    }
    touches.push({ isHome, idx, t: state.simTime, kind });
    if (touches.length > PITCH_LIVE_TOUCH_HISTORY) touches.shift();
    return;
  }
  // the same touch carries on: a carry turned into a pass / shot by the man who has it
  if (last && kind !== 'other' && last.isHome === ball.lastTouchTeamIsHome && last.idx === ball.lastTouchIdx) {
    if (last.kind !== 'shot') last.kind = kind;
  }
}

export interface LiveGoalCredit {
  /** side that scored */
  isHome: boolean;
  /** slot of the scorer on the scoring side (own goal: -1) */
  scorerIdx: number;
  /** slot of the assist on the scoring side, -1 for none */
  assistIdx: number;
  /** own goal: the defending side's slot that put it in */
  ownGoalIdx: number;
  /** the goal came off a defender / the keeper after the shot */
  deflected: boolean;
}

/**
 * Who scored. The last touch decides it: an attacker's touch is his goal; a defender's touch right
 * after an attacker's shot (block, parry, keeper's fingertips) leaves it the shooter's; any other last
 * touch by the defending side is an own goal. The assist is the scoring side's pass that reached the
 * scorer (no defending touch in between, within LIVE_ASSIST_WINDOW_SEC).
 */
export function resolveLiveGoalCredit(
  touches: readonly PitchLiveTouch[],
  scoringIsHome: boolean,
  fallbackIdx: number,
): LiveGoalCredit {
  let i = touches.length - 1;
  let deflected = false;
  let scorerAt = -1;
  if (i >= 0 && touches[i].isHome !== scoringIsHome) {
    const def = touches[i];
    const prev = i > 0 ? touches[i - 1] : null;
    if (prev && prev.isHome === scoringIsHome && prev.kind === 'shot' && def.t - prev.t <= LIVE_DEFLECTION_CREDIT_SEC) {
      deflected = true;
      scorerAt = i - 1;
    } else {
      return { isHome: scoringIsHome, scorerIdx: -1, assistIdx: -1, ownGoalIdx: def.idx, deflected: false };
    }
  } else if (i >= 0) {
    scorerAt = i;
  }
  if (scorerAt < 0) {
    return { isHome: scoringIsHome, scorerIdx: fallbackIdx, assistIdx: -1, ownGoalIdx: -1, deflected: false };
  }
  const scorer = touches[scorerAt];
  let assistIdx = -1;
  i = scorerAt - 1;
  if (i >= 0) {
    const prev = touches[i];
    if (
      prev.isHome === scoringIsHome &&
      prev.idx !== scorer.idx &&
      prev.kind === 'pass' &&
      scorer.t - prev.t <= LIVE_ASSIST_WINDOW_SEC
    ) {
      assistIdx = prev.idx;
    }
  }
  return { isHome: scoringIsHome, scorerIdx: scorer.idx, assistIdx, ownGoalIdx: -1, deflected };
}

/** Goal mouth half width (m) for the shooting angle (7.32 m goal). */
const GOAL_HALF_WIDTH_M = 3.66;

/**
 * Expected-goals value of a strike from (x, y) for the side attacking `isHome` (home attacks x = 1).
 * Distance to the goal centre and the angle the goal mouth presents, the standard xG inputs: ~0.5 from
 * six yards, ~0.21 from the penalty spot, ~0.05 from 20 m, ~0.01 from 30 m; a header is worth about
 * half as much, a man closing down at the strike less again.
 */
export function estimateLiveShotXg(params: {
  isHome: boolean;
  x: number;
  y: number;
  header?: boolean;
  pressure?: number;
  penalty?: boolean;
}): number {
  if (params.penalty) return 0.76;
  const gx = params.isHome ? 1 : 0;
  const dx = Math.abs(gx - params.x) * PITCH_LENGTH_M;
  const dy = (params.y - 0.5) * PITCH_WIDTH_M;
  const d = Math.max(0.5, Math.hypot(dx, dy));
  const a1 = Math.atan2(dy + GOAL_HALF_WIDTH_M, Math.max(0.2, dx));
  const a2 = Math.atan2(dy - GOAL_HALF_WIDTH_M, Math.max(0.2, dx));
  const angle = Math.abs(a1 - a2);
  const angleFactor = 0.35 + 0.65 * Math.min(1, angle / 0.9);
  let xg = 1.5 * Math.exp(-0.135 * d) * angleFactor;
  if (params.header) xg *= 0.55;
  xg *= 1 - 0.35 * Math.min(1, Math.max(0, params.pressure ?? 0));
  return Math.round(Math.min(0.8, Math.max(0.01, xg)) * 1000) / 1000;
}

/** The match minute a live event happened in (the minute the clock is in, never beyond the half). */
export function resolveLiveEventMinute(state: Pick<PitchSimState, 'matchMinuteFloat' | 'startMinute' | 'endMinute'>): number {
  const m = Math.floor(state.matchMinuteFloat) + 1;
  return Math.max(state.startMinute + 1, Math.min(state.endMinute, m));
}

/** v12.56 the minute of added time it is (0 in regular time): a record line reads 45+N / 90+N. */
export function resolveLiveAddedMinute(state: Pick<PitchSimState, 'addedTime'>): number {
  const at = state.addedTime;
  if (!at || at.playedMinutes <= 0) return 0;
  return Math.max(1, Math.ceil(at.playedMinutes - 1e-6));
}

function withAddedMinute(state: Pick<PitchSimState, 'addedTime'>, ev: MatchEvent): MatchEvent {
  const added = resolveLiveAddedMinute(state);
  return added > 0 ? { ...ev, addedMinute: added } : ev;
}

function agentName(agent: PlayerAgentState | undefined): string {
  return agent?.profile.name ?? '';
}

/** The MatchEvent the live goal is reported with (same shape as the result engine's goal record). */
export function buildLiveGoalEvent(params: {
  state: PitchSimState;
  credit: LiveGoalCredit;
  xg: number;
  isPenalty?: boolean;
  isHeader?: boolean;
}): MatchEvent {
  const { state, credit } = params;
  const atk = credit.isHome ? state.homeAgents : state.awayAgents;
  const def = credit.isHome ? state.awayAgents : state.homeAgents;
  const teamId = credit.isHome ? state.homeTeamId : state.awayTeamId;
  const minute = resolveLiveEventMinute(state);
  const scoreKey = `${state.homeTeamId}|${state.awayTeamId}|${state.half}|${minute}|${state.homeGoalsLive}${state.awayGoalsLive}`;
  const mine = credit.isHome ? state.homeGoalsLive : state.awayGoalsLive;
  const theirs = credit.isHome ? state.awayGoalsLive : state.homeGoalsLive;
  const tail = liveGoalScoreTail({ key: scoreKey, word: liveGoalWord(state, credit.isHome), mine: mine + 1, theirs, minute });
  if (credit.ownGoalIdx >= 0) {
    const og = def[credit.ownGoalIdx];
    return withAddedMinute(state, {
      minute,
      half: state.half,
      type: 'goal',
      teamId,
      isOwnGoal: true,
      ownGoalPlayerId: og?.profile.playerId,
      ownGoalPlayerName: agentName(og),
      xgDelta: 0,
      highlightOutcome: 'goal',
      description: `${agentName(og)}의 몸에 맞고 골문 안으로! 자책골입니다.${tail}`,
    });
  }
  const scorer = atk[credit.scorerIdx];
  const assist = credit.assistIdx >= 0 ? atk[credit.assistIdx] : undefined;
  const how = readLiveGoalStory(state, credit);
  // v12.56 a goal at the end of a run past two or three men says so
  const chain = state.dribbleChain;
  const beaten =
    chain && chain.isHome === credit.isHome && chain.carrierIdx === credit.scorerIdx && chain.count >= 2 ? chain.count : 0;
  return withAddedMinute(state, {
    minute,
    half: state.half,
    type: 'goal',
    teamId,
    scorerId: scorer?.profile.playerId,
    scorerName: agentName(scorer),
    assistId: assist?.profile.playerId,
    assistName: assist ? agentName(assist) : undefined,
    xgDelta: params.xg,
    isPenalty: params.isPenalty || undefined,
    finishType: params.isPenalty
      ? 'penalty'
      : params.isHeader || how.finish === 'header'
        ? 'header'
        : beaten > 0
          ? 'solo_finish'
          : how.finish === 'chip'
            ? 'chip_1v1'
            : how.distM >= LONG_RANGE_GOAL_M
              ? 'long_cannon'
              : 'inside_shot',
    ...(beaten > 0 ? { dribbleBeatCount: beaten } : {}),
    highlightOutcome: 'goal',
    description: (params.isPenalty
      ? `${agentName(scorer)}의 페널티킥, 골!`
      : liveGoalLine({
          key: `${scoreKey}|${scorer?.profile.playerId}`,
          scorer: agentName(scorer),
          assist: assist ? agentName(assist) : undefined,
          finish: params.isHeader ? 'header' : how.finish,
          beaten,
          passes: how.passes,
          firstTime: how.firstTime,
          distM: how.distM,
          deflected: credit.deflected,
          origin: how.origin,
          told: state.liveEvents
            .filter((e) => e.event.type === 'goal')
            .map((e) => ({ line: e.event.description, names: [e.event.scorerName, e.event.assistName] })),
        })) + tail,
  });
}

/** v15.5 a strike belongs to the goal when it was hit at most this long before the ball went in (s). */
const LIVE_FINISH_TO_GOAL_SEC = 4;

/** v15.5 how a live goal came about: the strike, how far out, and the passes that led to it. */
function readLiveGoalStory(
  state: PitchSimState,
  credit: LiveGoalCredit,
): { finish: LiveGoalLineInput['finish']; distM: number; passes: number; firstTime: number; origin: LiveGoalOrigin | null } {
  const f = state.lastLiveFinish;
  const his = f && f.isHome === credit.isHome && f.actorIdx === credit.scorerIdx && state.simTime - f.at <= LIVE_FINISH_TO_GOAL_SEC ? f : null;
  const move = readMove(state, credit.isHome);
  return {
    finish: his?.kind ?? 'plain',
    distM: his?.distM ?? 0,
    passes: move.passes,
    firstTime: move.firstTime,
    origin: resolveLiveGoalOrigin(state, credit),
  };
}

/** v15.7 a shot of his side this soon before his own: he put away what came back from it (s). */
export const GOAL_REBOUND_SEC = 3.5;
/** A goal this soon after a corner / free kick / throw-in belongs to it (s). */
export const GOAL_SET_PIECE_SEC = 8;
/** A goal this soon after the ball was won high, or won deep and carried up in this few passes (s). */
export const GOAL_PRESS_SEC = 8;
export const GOAL_COUNTER_SEC = 10;
export const GOAL_COUNTER_MAX_PASSES = 3;
/** Ball pulled back from this close to the goal line, this far out from the middle (m). */
const CUTBACK_MIN_DEPTH = 1 - 15 / PITCH_LENGTH_M;
const CUTBACK_MIN_OUT_M = 7;

/** v15.7 how the chance came about, from what the pitch recorded (null: nothing worth a name). */
export function resolveLiveGoalOrigin(state: PitchSimState, credit: LiveGoalCredit): LiveGoalOrigin | null {
  const { isHome } = credit;
  const touches = state.liveTouches;
  let his = touches.length - 1;
  while (his >= 0 && !(touches[his].isHome === isHome && touches[his].idx === credit.scorerIdx)) his -= 1;
  for (let i = his - 1; i >= 0 && touches[his].t - touches[i].t <= GOAL_REBOUND_SEC; i -= 1) {
    if (touches[i].isHome === isHome && touches[i].kind === 'shot') return 'rebound';
  }
  const won = state.ballWon && state.ballWon.isHome === isHome ? state.ballWon : null;
  const since = won ? state.simTime - won.t : Infinity;
  const { passes } = readMove(state, isHome);
  // the man who took it, and nobody of either side on the ball between his kick and the net
  const taken = state.restartReleasedAt;
  const struckIt =
    taken?.restart.takerIdx === credit.scorerIdx && !credit.deflected && !touches.slice(0, Math.max(0, his)).some((t) => t.t > taken.simTime);
  if (won && since <= GOAL_SET_PIECE_SEC) {
    if (won.from === 'corner_kick') return 'corner';
    if (won.from === 'free_kick' && won.depth >= HIGH_WIN_MIN_DEPTH) return struckIt && credit.assistIdx < 0 && passes === 0 ? 'direct_free_kick' : 'free_kick';
  }
  const last = passes > 0 ? state.move!.passes[state.move!.passes.length - 1] : null;
  const ball = last && credit.assistIdx >= 0 && last.idx === credit.assistIdx ? last : null;
  if (ball?.to) {
    const depth = isHome ? ball.x : 1 - ball.x;
    const toDepth = isHome ? ball.to.x : 1 - ball.to.x;
    if (depth >= CUTBACK_MIN_DEPTH && toDepth < depth && Math.abs(ball.y - 0.5) * PITCH_WIDTH_M >= CUTBACK_MIN_OUT_M) return 'cutback';
    if (ball.flight === 'cross') return 'cross';
    if (isWideBall(isHome, ball, ball.to)) return ball.flight === 'long_switch' ? 'cross' : 'low_cross';
  }
  if (won && won.from === null) {
    if (won.depth >= HIGH_WIN_MIN_DEPTH && since <= GOAL_PRESS_SEC) return 'press';
    if (won.depth < 0.5 && since <= GOAL_COUNTER_SEC && passes <= GOAL_COUNTER_MAX_PASSES) return 'counter';
  }
  if (ball?.flight === 'through_ball') return 'through';
  return won?.from === 'throw_in' && since <= GOAL_SET_PIECE_SEC ? 'throw_in' : null;
}

/** v15.7 what the goal about to be counted does to the score. */
export function liveGoalWord(state: PitchSimState, isHome: boolean): LiveGoalWord {
  return resolveLiveGoalWord({
    mine: isHome ? state.homeGoalsLive : state.awayGoalsLive,
    theirs: isHome ? state.awayGoalsLive : state.homeGoalsLive,
    trailed: (isHome ? state.homeTrailed : state.awayTrailed) === true,
  });
}

/** v15.7 who has been behind since he last led, goal by goal (true: the home side's goal). */
export function readTrailed(goals: readonly boolean[]): { home: boolean; away: boolean } {
  let diff = 0;
  const trailed = { home: false, away: false };
  for (const homeGoal of goals) {
    diff += homeGoal ? 1 : -1;
    if (diff !== 0) {
      trailed.home = diff < 0;
      trailed.away = diff > 0;
    }
  }
  return trailed;
}

/** v15.5 what kind of goal it was, in a word or two for the goal banner. */
export function liveGoalTag(state: PitchSimState, credit: LiveGoalCredit, isPenalty = false): string {
  if (credit.ownGoalIdx >= 0) return '자책골';
  if (isPenalty) return '페널티킥';
  const how = readLiveGoalStory(state, credit);
  if (how.origin === 'direct_free_kick') return LIVE_GOAL_ORIGIN_LABELS[how.origin];
  const chain = state.dribbleChain;
  const beaten = chain && chain.isHome === credit.isHome && chain.carrierIdx === credit.scorerIdx ? chain.count : 0;
  if (how.finish === 'round') return '키퍼까지 제친 골';
  if (beaten >= 2) return `수비 ${beaten}명 돌파`;
  if (how.finish === 'chip') return '칩슛';
  if (isCombinationGoal(how.passes, how.firstTime)) return `원터치 ${how.firstTime}번 연계`;
  if (how.finish === 'header') return how.origin === 'corner' || how.origin === 'free_kick' ? `${LIVE_GOAL_ORIGIN_LABELS[how.origin]} 헤더` : '헤더';
  if (how.finish === 'one_on_one') return '1대1';
  if (credit.deflected) return '굴절 골';
  if (how.distM >= LONG_RANGE_GOAL_M) return '중거리 슛';
  if (how.origin) return LIVE_GOAL_ORIGIN_LABELS[how.origin];
  return how.passes >= LONG_MOVE_GOAL_MIN_PASSES ? `패스 ${how.passes}번` : '';
}

/** The live save / chance record (the result engine's 'save' / 'chance' shape). */
export function buildLiveShotEvent(params: {
  state: PitchSimState;
  isHome: boolean;
  shooterIdx: number;
  kind: 'save' | 'chance';
  xg: number;
  detail: string;
}): MatchEvent {
  const { state, isHome } = params;
  const atk = isHome ? state.homeAgents : state.awayAgents;
  const shooter = atk[params.shooterIdx];
  return withAddedMinute(state, {
    minute: resolveLiveEventMinute(state),
    half: state.half,
    // a save record names the side that saved it (result engine convention)
    type: params.kind,
    teamId: params.kind === 'save' ? (isHome ? state.awayTeamId : state.homeTeamId) : isHome ? state.homeTeamId : state.awayTeamId,
    scorerId: shooter?.profile.playerId,
    scorerName: agentName(shooter),
    xgDelta: params.xg,
    description: `${agentName(shooter)}의 ${params.detail}`,
  });
}

/** A highlight-worthy moment (a big chance) needs at least this xG, or a clear 1v1 / box move. */
export const LIVE_MOMENT_MIN_XG = 0.18;
/** A short gap after one live highlight before the next can start (s, sim time). */
export const LIVE_MOMENT_GAP_SEC = 4;
/** How long the slow-motion keeps going after the outcome (s): long enough to read it. */
export const LIVE_MOMENT_TAIL_SEC = 0.9;
/** Longest a moment may run on from its last act without an outcome (s): a chance that fizzles out ends the slow-motion. */
export const LIVE_MOMENT_MAX_SEC = 3.6;

/**
 * Starts the slow-motion highlight for a big chance as it happens. The outcome is not known yet: the
 * play goes on at its own pace and the moment simply records how it ended.
 */
export function beginLiveMoment(
  state: PitchSimState,
  kind: PitchLiveMoment['kind'],
  isHome: boolean,
  actorIdx: number,
  xg: number,
): boolean {
  if (!state.liveResolve) return false;
  if (state.liveMoment && state.liveMoment.outcome === null) {
    // an ongoing chance turning into a shot keeps one highlight (the kind follows the play)
    if (state.liveMoment.isHome === isHome) {
      state.liveMoment.kind = kind === 'shot' ? state.liveMoment.kind : kind;
      state.liveMoment.xg = Math.max(state.liveMoment.xg, xg);
      if (kind === 'shot') state.liveMoment.strikeXg = Math.max(state.liveMoment.strikeXg ?? 0, xg);
      state.liveMoment.actorIdx = actorIdx;
      state.liveMoment.lastActAt = state.simTime;
      return true;
    }
    return false;
  }
  if (state.simTime - state.liveMomentEndedAt < LIVE_MOMENT_GAP_SEC) return false;
  state.liveMoment = {
    kind,
    isHome,
    actorIdx,
    startedAt: state.simTime,
    lastActAt: state.simTime,
    outcome: null,
    outcomeAt: null,
    xg,
    ...(kind === 'shot' ? { strikeXg: xg } : {}),
  };
  state.stats.liveMoments = (state.stats.liveMoments ?? 0) + 1;
  return true;
}

/**
 * v12.84 notes the strike's own xG on the ongoing highlight (render-only: how much slow-motion the
 * strike earns). A strike below the highlight bar still marks the chance it finishes.
 */
export function noteLiveMomentStrike(state: PitchSimState, isHome: boolean, xg: number): void {
  const m = state.liveMoment;
  if (!m || m.outcome !== null || m.isHome !== isHome) return;
  m.strikeXg = Math.max(m.strikeXg ?? 0, xg);
}

/** Records how the highlight's chance ended (first outcome wins). */
export function resolveLiveMoment(state: PitchSimState, outcome: NonNullable<PitchLiveMoment['outcome']>): void {
  const m = state.liveMoment;
  if (!m || m.outcome !== null) return;
  m.outcome = outcome;
  m.outcomeAt = state.simTime;
}

/** The keeper had it off the man through on goal before he could shoot: a line in the record, no shot and no save. */
function noteKeeperClaim(state: PitchSimState, m: PitchLiveMoment): void {
  const runner = (m.isHome ? state.homeAgents : state.awayAgents)[m.actorIdx];
  const keeper = (m.isHome ? state.awayAgents : state.homeAgents)[0];
  if (!runner || !keeper) return;
  const event = buildLiveShotEvent({ state, isHome: m.isHome, shooterIdx: m.actorIdx, kind: 'chance', xg: 0, detail: '' });
  event.description = keeperClaimLine(`${state.homeTeamId}|${state.awayTeamId}|${event.minute}`, agentName(keeper), agentName(runner));
  state.liveEvents.push({ key: `live:${state.half}:${state.liveEvents.length + 1}`, event });
}

/** A defender back across him this long (s) and it is no one-on-one any more. */
export const ONE_ON_ONE_CLOSED_SEC = 0.2;

/** v15.6 whether the man the highlight calls through on goal still is: the label follows the picture. */
export function noteOneOnOneOpen(state: PitchSimState, isHome: boolean, actorIdx: number, open: boolean): void {
  const m = state.liveMoment;
  if (!m || m.kind !== 'one_v_one' || m.outcome !== null || m.isHome !== isHome || m.actorIdx !== actorIdx) return;
  if (open) {
    m.closedSince = undefined;
    return;
  }
  m.closedSince ??= state.simTime;
  if (state.simTime - m.closedSince >= ONE_ON_ONE_CLOSED_SEC) m.kind = 'shot';
}

/** Ends a finished (or fizzled-out) highlight. Called every step. */
export function stepLiveMoment(state: PitchSimState): void {
  const m = state.liveMoment;
  if (!m) return;
  // the defending side won the ball before anything was struck: the chance was snuffed out
  if (m.outcome === null && state.ball.ownerTeamIsHome !== null && state.ball.ownerTeamIsHome !== m.isHome) {
    const claimed = m.kind === 'one_v_one' && state.ball.ownerIdx === 0;
    resolveLiveMoment(state, claimed ? 'claimed' : 'cleared');
    if (claimed) noteKeeperClaim(state, m);
  }
  const done =
    (m.outcomeAt !== null && state.simTime - m.outcomeAt >= LIVE_MOMENT_TAIL_SEC) ||
    (m.outcome === null && state.simTime - m.lastActAt >= LIVE_MOMENT_MAX_SEC);
  if (done) {
    state.liveMoment = null;
    state.liveMomentEndedAt = state.simTime;
  }
}

/**
 * v12.76 how much of the slow-motion (and the push-in) a moment earns by how big its chance is: a
 * half-chance plays on at (nearly) real time, a real big chance gets all of it - a smooth curve of the
 * moment's xG, no line. Render-only.
 */
export const LIVE_MOMENT_SLOWMO_XG_FROM = 0.2;
export const LIVE_MOMENT_SLOWMO_XG_FULL = 0.46;
export function resolveLiveMomentSlowMoGain(xg: number): number {
  const t = Math.max(0, Math.min(1, (xg - LIVE_MOMENT_SLOWMO_XG_FROM) / (LIVE_MOMENT_SLOWMO_XG_FULL - LIVE_MOMENT_SLOWMO_XG_FROM)));
  return t * t * (3 - 2 * t);
}
/** v12.76 the render eases the earned share in / out over this (s), so a chance that grows never snaps. */
export const LIVE_MOMENT_GAIN_EASE_SEC = 0.2;

/**
 * v12.84 how much slow-motion the strike itself earns, by its own xG (distance, angle, the man closing
 * him): a routine finish plays at real time, only a truly decisive strike slows - a smooth curve, no
 * line. (The chance's push-in keeps `resolveLiveMomentSlowMoGain`.) Render-only.
 */
export const LIVE_STRIKE_SLOWMO_XG_FROM = 0.12;
export const LIVE_STRIKE_SLOWMO_XG_FULL = 0.34;
export function resolveLiveStrikeSlowMoGain(strikeXg: number): number {
  const t = Math.max(
    0,
    Math.min(1, (strikeXg - LIVE_STRIKE_SLOWMO_XG_FROM) / (LIVE_STRIKE_SLOWMO_XG_FULL - LIVE_STRIKE_SLOWMO_XG_FROM)),
  );
  return t * t * (3 - 2 * t);
}
/** v12.84 the strike's slow-motion eases in / out over this (s, real time): quick, but never a snap. */
export const LIVE_STRIKE_SLOWMO_EASE_SEC = 0.12;

/** v12.84 how long (s, sim time) the slow-motion lingers on the outcome of the strike. */
export const LIVE_MOMENT_STRIKE_HOLD_SEC = 0.26;

/**
 * v12.84 the slow-motion is kept for the decisive instant only: the strike in flight and a short beat
 * on how it ended. The build-up (the final ball, a 1v1 carry) plays at real time, framed by the push-in
 * alone. 0 or 1; the render eases it, so it never snaps. Render-only (the match runs at its fixed step).
 */
export function resolveLiveMomentStrikeWindow(
  moment: Pick<PitchLiveMoment, 'outcome' | 'outcomeAt'> | null,
  ballFlightType: BallFlightType | null,
  simTime: number,
): number {
  if (!moment) return 0;
  if (moment.outcomeAt !== null) {
    // a chance snuffed out before the strike (the ball won back) gets no slow-motion beat
    if (moment.outcome === 'cleared') return 0;
    return simTime - moment.outcomeAt < LIVE_MOMENT_STRIKE_HOLD_SEC ? 1 : 0;
  }
  return ballFlightType === 'shot' ? 1 : 0;
}

/** v12.55 how fast the slow-motion closes in once a moment starts (s, sim time). */
export const LIVE_MOMENT_EASE_IN_SEC = 0.28;
/** v12.55 the share of the outcome tail held at full slow-motion before it eases back to real time. */
export const LIVE_MOMENT_HOLD_SHARE = 0.45;

/**
 * v12.55 0..1 depth of a live moment's slow-motion right now: it closes in as the chance opens up,
 * holds while the play decides it, and eases back out over the outcome tail. Render-only (the match
 * itself runs at its fixed step either way).
 */
export function resolveLiveMomentIntensity(
  moment: Pick<PitchLiveMoment, 'startedAt' | 'outcomeAt'> | null,
  simTime: number,
): number {
  if (!moment) return 0;
  let k = Math.max(0, Math.min(1, (simTime - moment.startedAt) / LIVE_MOMENT_EASE_IN_SEC));
  if (moment.outcomeAt !== null) {
    const since = simTime - moment.outcomeAt;
    const hold = LIVE_MOMENT_TAIL_SEC * LIVE_MOMENT_HOLD_SHARE;
    const out = Math.max(0, Math.min(1, (since - hold) / Math.max(0.01, LIVE_MOMENT_TAIL_SEC - hold)));
    k *= 1 - out;
  }
  // smoothstep: no visible snap at either end
  return k * k * (3 - 2 * k);
}

/** v12.55 the broadcast pill while a live moment is on (short broadcast captions, no explanations). */
export const LIVE_MOMENT_KIND_LABELS: Record<PitchLiveMoment['kind'], string> = {
  shot: '결정적 슈팅',
  one_v_one: '1대1 찬스',
  through_ball: '침투 패스',
  cutback: '컷백',
  box_combo: '원터치 연계',
  penalty: '페널티킥',
  free_kick: '프리킥',
  header: '크로스',
};

/** v12.55 how the moment ended, as the pill reads it once it is known. */
export const LIVE_MOMENT_OUTCOME_LABELS: Record<NonNullable<PitchLiveMoment['outcome']>, string> = {
  goal: '골!',
  save: '선방',
  claimed: '키퍼가 먼저',
  woodwork: '골대 강타',
  wide: '빗나감',
  blocked: '몸 날린 블록',
  cleared: '차단',
};
