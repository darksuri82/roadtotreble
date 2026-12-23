import type { MatchSpriteArtInput } from '../../../engine/matchSpriteArt';
import type { ChronicleCardId, ChronicleSceneFacts } from '../../../types/chronicle';
import type { ManagerExpressionId, ManagerPoseId } from '../../common/PixelManagerAvatar';

export type StageRole = 'player' | 'foe' | 'mate' | 'mate2' | 'manager' | 'rival_manager';

/** Where a person stands in a picture and what he does there */
export interface StageMark {
  role: StageRole;
  kit?: 'club' | 'rival';
  x: number;
  footY: number;
  action?: MatchSpriteArtInput['action'];
  frame?: number;
  view?: number;
  faceMood?: MatchSpriteArtInput['faceMood'];
  flip?: boolean;
  pose?: ManagerPoseId;
  expression?: ManagerExpressionId;
  /** share of his club's colour in the light he stands in */
  glow?: number;
}

export const CHRONICLE_STAGE: Readonly<Record<ChronicleCardId, readonly StageMark[]>> = {
  bargain: [{ role: 'player', x: 114, footY: 127, action: 'mate_thumbs_up', frame: 3, view: 3, faceMood: 'joy' }],
  flop: [{ role: 'player', x: 230, footY: 123, view: 1, faceMood: 'dejected', flip: true }],
  late_hero: [
    // beaten, sitting on the grass and looking away from the men who celebrate
    { role: 'foe', kit: 'rival', x: 30, footY: 108, action: 'slip_sit_fall', frame: 3, view: 0, flip: true, faceMood: 'dejected' },
    { role: 'mate', x: 158, footY: 112, action: 'celebrate_airplane', frame: 1, view: 1, faceMood: 'shout' },
    { role: 'mate2', x: 104, footY: 116, action: 'story_run_to_fans', frame: 3, view: 1, faceMood: 'joy' },
    { role: 'player', x: 224, footY: 130, action: 'celebrate_knee_slide', frame: 4, view: 1, faceMood: 'shout' },
  ],
  big_game: [{ role: 'player', x: 134, footY: 131, action: 'celebrate_point_sky', frame: 3, view: 3, faceMood: 'joy' }],
  rival: [
    { role: 'manager', kit: 'club', x: 160, footY: 131, pose: 'arms_crossed_smug', expression: 'fierce_glare', glow: 0.1 },
    { role: 'rival_manager', kit: 'rival', x: 200, footY: 131, pose: 'arms_crossed_smug', expression: 'grim', glow: 0.1 },
  ],
  ex_player: [{ role: 'player', kit: 'rival', x: 156, footY: 110, action: 'mate_hand_raise_sorry', frame: 3, view: 3 }],
  homegrown: [{ role: 'player', x: 132, footY: 128, view: 1, faceMood: 'confident' }],
  one_club: [{ role: 'player', x: 62, footY: 122, view: 3, faceMood: 'confident' }],
  uncrowned: [{ role: 'player', x: 210, footY: 131, view: 4 }],
  classic: [],
  nightmare: [{ role: 'manager', kit: 'club', x: 150, footY: 128, pose: 'hands_on_head_despair', expression: 'grim' }],
  small_miracle: [{ role: 'manager', kit: 'club', x: 262, footY: 133, pose: 'fist_pump', expression: 'cheer_grin' }],
};

/** the men who run to him when there is no ceremony to stand still for */
const BIG_GAME_RUN: readonly StageMark[] = [
  { role: 'mate2', x: 84, footY: 122, action: 'story_run_to_fans', frame: 6, view: 1, faceMood: 'joy' },
  { role: 'mate', x: 190, footY: 125, action: 'celebrate_airplane', frame: 3, view: 1, faceMood: 'shout', flip: true },
];

export function resolveChronicleStage(id: ChronicleCardId, scene: ChronicleSceneFacts = {}): readonly StageMark[] {
  return id === 'big_game' && !scene.won ? [...BIG_GAME_RUN, ...CHRONICLE_STAGE.big_game] : CHRONICLE_STAGE[id];
}
