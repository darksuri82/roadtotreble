/** v12.79 how far a player's live confidence (-1..1, his match morale / 3) leans each choice. */

/** Shoot tendency per point of confidence. */
export const LIVE_CONFIDENCE_SHOOT_LEAN = 0.18;
/** Take-on tendency per point of confidence. */
export const LIVE_CONFIDENCE_TAKE_ON_LEAN = 0.2;
/** Pass tendency per point of confidence (a shaken player gives it simple: + when confidence is -). */
export const LIVE_CONFIDENCE_PASS_LEAN = 0.1;
