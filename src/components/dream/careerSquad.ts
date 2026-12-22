import { loadSavedGameState, readCareerSaveSummary } from '../../store/GameContext';
import type { GameState } from '../../types/game';

function hasFullStarters(game: GameState): boolean {
  return game.starters.length === 11 && game.starters.every((p) => p !== null);
}

/**
 * The career whose squad can play a Dream Match: the one on screen, or the saved one while the
 * player is on the title screen (where the live state is blank). Reads the save, never writes it.
 */
export function findCareerWithSquad(state: GameState): GameState | null {
  if (hasFullStarters(state)) return state;
  if (state.storyMode || !readCareerSaveSummary()) return null;
  const saved = loadSavedGameState();
  return hasFullStarters(saved) ? saved : null;
}
