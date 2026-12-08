import type { PlayerAppearance } from '../../types/appearance';
import { PLAYER_BEARD_STYLE_MAP } from './beards';
import { BUNDESLIGA_APPEARANCES } from './bundesliga';
import { EPL_APPEARANCES } from './epl';
import { LALIGA_APPEARANCES } from './laliga';
import { LIGUE1_APPEARANCES } from './ligue1';
import { SERIEA_APPEARANCES } from './seriea';
import { UCL_AND_LEGENDS_APPEARANCES } from './uclAndLegends';

export {
  BUNDESLIGA_APPEARANCES,
  EPL_APPEARANCES,
  LALIGA_APPEARANCES,
  LIGUE1_APPEARANCES,
  PLAYER_BEARD_STYLE_MAP,
  SERIEA_APPEARANCES,
  UCL_AND_LEGENDS_APPEARANCES,
};

/**
 * Curated appearance lookup map keyed by exact `player.id`.
 * Phase 1 + Phase 2: All 5 Major Leagues (EPL, LaLiga, Bundesliga, Serie A, Ligue 1)
 * + UCL 16 Clubs + All Classic Legends.
 */
export const PLAYER_APPEARANCE_MAP: Readonly<Record<string, PlayerAppearance>> = {
  ...EPL_APPEARANCES,
  ...LALIGA_APPEARANCES,
  ...BUNDESLIGA_APPEARANCES,
  ...SERIEA_APPEARANCES,
  ...LIGUE1_APPEARANCES,
  ...UCL_AND_LEGENDS_APPEARANCES,
};
