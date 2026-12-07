import type { PlayerAppearance } from '../../types/appearance';
import { EPL_APPEARANCES } from './epl';
import { LALIGA_APPEARANCES } from './laliga';
import { UCL_AND_LEGENDS_APPEARANCES } from './uclAndLegends';

export { EPL_APPEARANCES, LALIGA_APPEARANCES, UCL_AND_LEGENDS_APPEARANCES };

/**
 * Curated appearance lookup map keyed by exact `player.id`.
 * Phase 1: EPL + LaLiga + UCL 16 Clubs + All Legends.
 * Phase 2 extension points:
 *   ...BUNDESLIGA_APPEARANCES,
 *   ...SERIEA_APPEARANCES,
 *   ...LIGUE1_APPEARANCES,
 */
export const PLAYER_APPEARANCE_MAP: Readonly<Record<string, PlayerAppearance>> = {
  ...EPL_APPEARANCES,
  ...LALIGA_APPEARANCES,
  ...UCL_AND_LEGENDS_APPEARANCES,
};
