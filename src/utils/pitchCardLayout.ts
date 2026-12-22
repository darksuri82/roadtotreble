import type { FormationId } from '../types/game';

/**
 * Where the player cards sit on every formation pitch (percent of the pitch, card centre). Drawing only:
 * the tactical positions in `FORMATIONS` stay as they are. Two cards of one pitch are always at least
 * `PITCH_CARD_COL_GAP` apart sideways or `PITCH_CARD_ROW_GAP` apart in height, so a card as wide as
 * `PITCH_NODE_CLASS` (24%) on a pitch as tall as `pitchMinHeightClass` never covers another one.
 */
export const PITCH_CARD_COL_GAP = 24.6;
export const PITCH_CARD_ROW_GAP = 19.5;

type CardPoint = readonly [x: number, y: number];

const GK: CardPoint = [50, 90.5];
const BACK_FOUR: readonly CardPoint[] = [[13, 68], [37.7, 71], [62.3, 71], [87, 68]];
const BACK_THREE: readonly CardPoint[] = [[23, 71], [50, 71], [77, 71]];

/** Same slot order as `FORMATIONS[id].slots`. */
export const PITCH_CARD_POINTS: Record<FormationId, readonly CardPoint[]> = {
  '4-3-3': [GK, ...BACK_FOUR, [50, 51.5], [24, 42], [76, 42], [17, 18], [50, 12.5], [83, 18]],
  '4-4-2': [GK, ...BACK_FOUR, [13, 41], [37.7, 46], [62.3, 46], [87, 41], [35, 15], [65, 15]],
  '4-4-2-diamond': [GK, ...BACK_FOUR, [50, 51.5], [23, 42], [77, 42], [50, 32], [35, 12.5], [65, 12.5]],
  '4-2-3-1': [GK, ...BACK_FOUR, [37.7, 51.5], [62.3, 51.5], [16, 31], [50, 32], [84, 31], [50, 12.5]],
  '3-5-2': [GK, ...BACK_THREE, [13, 45], [37.7, 51.5], [62.3, 51.5], [50, 32], [87, 45], [35, 12.5], [65, 12.5]],
  '3-5-2-dm': [GK, ...BACK_THREE, [13, 45], [37.7, 51.5], [62.3, 51.5], [87, 45], [50, 32], [35, 12.5], [65, 12.5]],
  '3-4-3': [GK, ...BACK_THREE, [13, 44], [37.7, 48], [62.3, 48], [87, 44], [17, 18], [50, 12.5], [83, 18]],
  '3-4-2-1': [GK, ...BACK_THREE, [13, 51.5], [37.7, 51.5], [62.3, 51.5], [87, 51.5], [32, 32], [68, 32], [50, 12.5]],
  '3-3-3-1': [GK, ...BACK_THREE, [14, 51.5], [50, 51.5], [86, 51.5], [21, 31], [50, 32], [79, 31], [50, 12.5]],
  '3-2-4-1': [GK, ...BACK_THREE, [37.7, 51.5], [62.3, 51.5], [13, 30], [37.7, 32], [62.3, 32], [87, 30], [50, 12.5]],
};

/** Card centre of one slot, in percent of the pitch. */
export function pitchCardPoint(formation: FormationId, slotIndex: number): { x: number; y: number } {
  const [x, y] = (PITCH_CARD_POINTS[formation] ?? PITCH_CARD_POINTS['4-3-3'])[slotIndex] ?? GK;
  return { x, y };
}

/**
 * Smallest pitch height that keeps five card lines apart: a card is 48px tall with an 11px tag over its
 * top edge (53px and 11px from `@sm`, a pitch of 384px), and each extra line (stamina, age, trade value) adds 13px.
 */
export function pitchMinHeightClass(extraLines: number): string {
  if (extraLines <= 0) return 'min-h-[304px] @sm:min-h-[330px]';
  if (extraLines === 1) return 'min-h-[372px] @sm:min-h-[398px]';
  return 'min-h-[438px] @sm:min-h-[466px]';
}
