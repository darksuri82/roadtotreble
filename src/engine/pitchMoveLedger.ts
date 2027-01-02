/**
 * v15.5 the move in progress: the passes a side has strung together since it last lost the ball, and
 * which of them were played first time. Reads only - the record of a goal, the highlight of a
 * combination and the line drawn through it all come from here.
 */
import type { BallFlightType, PitchSimState } from './pitchSimTypes';

export interface PitchMovePass {
  /** simTime it was struck */
  t: number;
  /** who struck it, from where */
  idx: number;
  x: number;
  y: number;
  firstTime: boolean;
  /** a cross or a switch of play: no part of a short one-touch combination */
  long?: boolean;
  flight?: BallFlightType;
  /** where it was taken: his first touch, or the boot that played it on (absent: still on its way) */
  to?: { x: number; y: number };
}

export interface PitchMoveState {
  isHome: boolean;
  passes: PitchMovePass[];
  /** the shot that came out of the move, from where it was struck */
  shot?: { x: number; y: number };
}

/** Longer than this between two passes and the move has gone stale: the next pass starts a new one (s). */
export const MOVE_GAP_SEC = 7;
/** Passes kept of one move (the trail and the record never need more). */
export const MOVE_MAX_PASSES = 24;
/** A combination: this many first-time passes inside this time, the last ones of the move. */
export const COMBINATION_MIN_FIRST_TIME = 2;
export const COMBINATION_WINDOW_SEC = 6.5;

/** The other side had the ball (a real touch, not a shot that came off someone) after `since`. */
function lostSince(state: Pick<PitchSimState, 'liveTouches'>, isHome: boolean, since: number): boolean {
  for (let i = state.liveTouches.length - 1; i >= 0; i -= 1) {
    const touch = state.liveTouches[i];
    if (touch.t <= since) return false;
    if (touch.isHome !== isHome) return true;
  }
  return false;
}

export function noteMovePass(state: PitchSimState, isHome: boolean, pass: PitchMovePass): void {
  const move = state.move;
  const last = move && move.passes.length > 0 ? move.passes[move.passes.length - 1] : null;
  if (!move || !last || move.isHome !== isHome || pass.t - last.t > MOVE_GAP_SEC || lostSince(state, isHome, last.t)) {
    state.move = { isHome, passes: [pass] };
    return;
  }
  last.to ??= { x: pass.x, y: pass.y };
  move.shot = undefined;
  move.passes.push(pass);
  if (move.passes.length > MOVE_MAX_PASSES) move.passes.shift();
}

/** The shot of the side on the move: the way the ball goes from here on starts at his boot. */
export function noteMoveShot(state: PitchSimState, isHome: boolean, x: number, y: number): void {
  const move = state.move;
  if (!move || move.isHome !== isHome || move.passes.length === 0) return;
  move.passes[move.passes.length - 1].to ??= { x, y };
  move.shot = { x, y };
}

/** Every step: the last pass of the move ends where somebody takes it. */
export function stepMoveLedger(state: Pick<PitchSimState, 'move' | 'ball' | 'simTime'>): void {
  const move = state.move;
  const last = move?.passes[move.passes.length - 1];
  if (!last || last.to || state.ball.ownerIdx === null || state.simTime <= last.t) return;
  if (state.ball.ownerTeamIsHome === move!.isHome && state.ball.ownerIdx === last.idx) return;
  last.to = { x: state.ball.x, y: state.ball.y };
}

/** The quick part of a move: its last passes inside the window, short ones only. */
function quickRun(passes: readonly PitchMovePass[]): readonly PitchMovePass[] {
  const last = passes[passes.length - 1];
  if (!last || last.long) return [];
  let from = passes.length - 1;
  while (from > 0 && !passes[from - 1].long && last.t - passes[from - 1].t <= COMBINATION_WINDOW_SEC) from -= 1;
  return passes.slice(from);
}

/** The move a side is on right now: how many passes, and the run of quick ones it ends in. */
export function readMove(
  state: PitchSimState,
  isHome: boolean,
): { passes: number; firstTime: number; quick: readonly PitchMovePass[] } {
  const move = state.move;
  const none = { passes: 0, firstTime: 0, quick: [] };
  if (!move || move.isHome !== isHome || move.passes.length === 0) return none;
  const last = move.passes[move.passes.length - 1];
  if (state.simTime - last.t > MOVE_GAP_SEC || lostSince(state, isHome, last.t)) return none;
  const quick = quickRun(move.passes);
  return { passes: move.passes.length, firstTime: quick.filter((p) => p.firstTime).length, quick };
}

/** Two or more first-time passes one after another: a combination worth showing. */
export function isCombination(move: { firstTime: number; quick: readonly PitchMovePass[] }): boolean {
  return move.firstTime >= COMBINATION_MIN_FIRST_TIME && move.quick.length >= COMBINATION_MIN_FIRST_TIME + 1;
}

export interface PitchComboLeg {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** The line through a combination stays this long after its last pass, then fades over the same again (s). */
export const COMBO_PATH_HOLD_SEC = 1.3;
export const COMBO_PATH_FADE_SEC = 1.1;

/**
 * v15.5 the way the ball went in a one-touch move, as the pitch draws it: each pass from the boot that
 * struck it to the man who took it (or to the ball, still on its way), then the shot from where it was
 * struck. A dribble in between is left open. After a goal that came from it, the line stays for the
 * first look at the scorer.
 */
export function resolveComboPath(
  state: Pick<PitchSimState, 'move' | 'simTime' | 'liveTouches' | 'ball' | 'director'>,
): { legs: PitchComboLeg[]; alpha: number; isHome: boolean } | null {
  const move = state.move;
  if (!move || move.passes.length < COMBINATION_MIN_FIRST_TIME + 1) return null;
  const last = move.passes[move.passes.length - 1];
  const scored = state.director?.goalTag !== undefined && state.director.isHomeAttack === move.isHome && state.director.goalTag.includes('연계');
  const age = scored ? Math.max(0, state.director!.stageTimer - COMBO_PATH_HOLD_SEC) : state.simTime - last.t;
  if (age > COMBO_PATH_HOLD_SEC + COMBO_PATH_FADE_SEC) return null;
  const quick = quickRun(move.passes);
  if (!isCombination({ quick, firstTime: quick.filter((p) => p.firstTime).length })) return null;
  if (!scored && lostSince(state, move.isHome, last.t)) return null;
  const ball = { x: state.ball.x, y: state.ball.y };
  const legs: PitchComboLeg[] = quick.map((p) => ({ from: { x: p.x, y: p.y }, to: p.to ?? ball }));
  if (move.shot) legs.push({ from: move.shot, to: ball });
  return {
    legs,
    alpha: age <= COMBO_PATH_HOLD_SEC ? 1 : 1 - (age - COMBO_PATH_HOLD_SEC) / COMBO_PATH_FADE_SEC,
    isHome: move.isHome,
  };
}
