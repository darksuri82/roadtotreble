/**
 * v12.57 the pass ledger: every pass the match really plays, by kind and by side, and how it ended.
 *
 * Why it exists: the legacy counters (`stats.passesAttempted` / `passesCompleted`) read 95.7% in
 * v12.56 because they do not count the same thing - the attempt is counted by the open-play decision
 * paths only (a live attack's through ball / cross / cut-back and some keeper distributions are not),
 * while the completion is counted on any change of the man on the ball inside one side (the receptions
 * of those uncounted passes, a loose ball won back by a team-mate). This ledger watches the ball itself
 * once per fixed step: a pass leaves a foot (a pass flight starts), and it ends with a team-mate on it
 * (or playing it on first time), an opponent on it, or the ball out of play. It only reads the state -
 * no RNG, no effect on the play - so the `1x / 2x / 4x` match is untouched.
 */
import type { BallFlightType, PitchSimState } from './pitchSimTypes';

export const PASS_LEDGER_KINDS = [
  'short_safe',
  'forward',
  'through',
  'long_switch',
  'cross',
  'one_touch',
  'keeper',
  'set_piece',
] as const;
export type PassLedgerKind = (typeof PASS_LEDGER_KINDS)[number];

export interface PassLedgerCell {
  att: number;
  ok: number;
  /** won by the other side (a foot in the lane, a header, the keeper's hands, a tackle on reception) */
  lost: number;
  /** out of play before anyone had it */
  out: number;
}

export interface PassLedger {
  home: Record<PassLedgerKind, PassLedgerCell>;
  away: Record<PassLedgerKind, PassLedgerCell>;
}

export interface PassLedgerPending {
  isHome: boolean;
  kind: PassLedgerKind;
}

/** What the ledger needs to know about the step before (taken before the step runs). */
export interface PassLedgerPre {
  ownerIdx: number | null;
  ownerTeamIsHome: boolean | null;
  ownedTime: number;
  flightType: BallFlightType;
  flightElapsed: number;
  originX: number;
  originY: number;
  restart: boolean;
}

/** A ground pass that gains this much toward goal (m) is a forward pass, not a safe one. */
export const PASS_LEDGER_FORWARD_GAIN_M = 10;
/** A pass played off a touch held shorter than this (s) - or straight off a loose ball - is one-touch. */
export const PASS_LEDGER_ONE_TOUCH_SEC = 0.3;

const PASS_FLIGHTS: readonly BallFlightType[] = ['ground_pass', 'through_ball', 'long_switch', 'cross'];

function emptySide(): Record<PassLedgerKind, PassLedgerCell> {
  const r = {} as Record<PassLedgerKind, PassLedgerCell>;
  for (const k of PASS_LEDGER_KINDS) r[k] = { att: 0, ok: 0, lost: 0, out: 0 };
  return r;
}

export function createPassLedger(): PassLedger {
  return { home: emptySide(), away: emptySide() };
}

export function capturePassLedgerPre(state: PitchSimState): PassLedgerPre {
  const b = state.ball;
  return {
    ownerIdx: b.ownerIdx,
    ownerTeamIsHome: b.ownerTeamIsHome,
    ownedTime: b.ownedTime,
    flightType: b.flightType,
    flightElapsed: b.flightElapsed,
    originX: b.originX,
    originY: b.originY,
    restart: state.restart !== null,
  };
}

/** The kind of pass just struck (from the flight, the passer and how long he had it). */
export function classifyLedgerPass(state: PitchSimState, pre: PassLedgerPre): PassLedgerKind {
  const b = state.ball;
  const team = b.lastTouchTeamIsHome;
  if (pre.restart || b.setPieceDelivery === true) return 'set_piece';
  if (b.lastTouchIdx === 0) return 'keeper';
  if (b.flightType === 'cross') return 'cross';
  if (b.flightType === 'long_switch') return 'long_switch';
  if (b.flightType === 'through_ball') return 'through';
  if (pre.ownerIdx === null) return 'one_touch';
  if (pre.ownerIdx === b.lastTouchIdx && pre.ownerTeamIsHome === team && pre.ownedTime < PASS_LEDGER_ONE_TOUCH_SEC) return 'one_touch';
  const gainM = (team ? 1 : -1) * (b.destX - b.originX) * 105;
  return gainM >= PASS_LEDGER_FORWARD_GAIN_M ? 'forward' : 'short_safe';
}

function closePending(ledger: PassLedger, p: PassLedgerPending, result: 'ok' | 'lost' | 'out'): void {
  const cell = (p.isHome ? ledger.home : ledger.away)[p.kind];
  cell.att += 1;
  if (result === 'ok') cell.ok += 1;
  else if (result === 'lost') cell.lost += 1;
  else cell.out += 1;
}

/** Called once after every fixed step with what the step started from. */
export function updatePassLedger(state: PitchSimState, pre: PassLedgerPre): void {
  const ledger = (state.stats.passLedger ??= createPassLedger());
  const b = state.ball;
  const isPassFlight = PASS_FLIGHTS.includes(b.flightType);
  const launched =
    b.ownerIdx === null &&
    (isPassFlight || b.flightType === 'shot') &&
    (pre.ownerIdx !== null ||
      pre.flightType !== b.flightType ||
      b.flightElapsed < pre.flightElapsed - 1e-9 ||
      b.originX !== pre.originX ||
      b.originY !== pre.originY);
  const pending = state.passLedgerPending ?? null;
  if (launched) {
    const team = b.lastTouchTeamIsHome;
    // a team-mate played it on (first time, a header on, the shot) - or the other side struck it
    if (pending) closePending(ledger, pending, team === pending.isHome ? 'ok' : 'lost');
    state.passLedgerPending = isPassFlight ? { isHome: team, kind: classifyLedgerPass(state, pre) } : null;
    return;
  }
  if (!pending) return;
  if (b.ownerIdx !== null && b.ownerTeamIsHome !== null) {
    closePending(ledger, pending, b.ownerTeamIsHome === pending.isHome ? 'ok' : 'lost');
    state.passLedgerPending = null;
  } else if (!pre.restart && state.restart !== null) {
    closePending(ledger, pending, 'out');
    state.passLedgerPending = null;
  }
}

export interface PassLedgerSummary {
  att: number;
  ok: number;
  lost: number;
  out: number;
  /** completed share, 0..1 (0 with no pass) */
  pct: number;
}

/** Totals for one side (or both), open play only unless `withSetPieces`. */
export function summarizePassLedger(
  ledger: PassLedger | undefined,
  side: 'home' | 'away' | 'both' = 'both',
  kinds: readonly PassLedgerKind[] = PASS_LEDGER_KINDS.filter((k) => k !== 'set_piece'),
): PassLedgerSummary {
  const out: PassLedgerSummary = { att: 0, ok: 0, lost: 0, out: 0, pct: 0 };
  if (!ledger) return out;
  const sides = side === 'both' ? [ledger.home, ledger.away] : [ledger[side]];
  for (const s of sides) {
    for (const k of kinds) {
      out.att += s[k].att;
      out.ok += s[k].ok;
      out.lost += s[k].lost;
      out.out += s[k].out;
    }
  }
  out.pct = out.att > 0 ? out.ok / out.att : 0;
  return out;
}
