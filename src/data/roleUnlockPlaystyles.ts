import type { PlaystyleId } from '../types/player';
import type { PlayerRoleId } from '../types/tactics';

/**
 * Playstyle each individual role permanently unlocks through the 3-gate role mastery
 * (`roleDevelopmentEngine`). v12.43.0: lives here so the growth log can read it too.
 */
export const ROLE_UNLOCK_PLAYSTYLE_MAP: Record<PlayerRoleId, PlaystyleId> = {
  regista: 'deep_playmaker',
  overlapping_wb: 'attacking_wingback',
  inside_forward: 'inverted_winger',
  touchline_winger: 'classic_winger',
  ball_winner_anchor: 'ball_winner',
  mezzala: 'box_to_box',
  free_roam_10: 'playmaker_10',
  ball_playing_cb: 'ball_playing_cb',
  covering_stopper: 'stopper_cb',
  target_man: 'complete_forward',
  line_breaker_st: 'line_breaker',
  inverted_fb: 'deep_playmaker',
  sweeper_keeper: 'sweeper_keeper',
  line_shot_stopper: 'shot_stopper',
  // v12.54.0
  false_nine: 'complete_forward',
  box_to_box: 'box_to_box',
  shadow_striker: 'poacher',
  tuck_in_fb: 'stopper_cb',
};
