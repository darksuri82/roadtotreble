import { getPressCastIndex } from '../../../engine/phonePortraitPixels';
import type { NewsHeroCast } from '../../../engine/playerArtIdentity';
import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import type { SceneArt } from '../pixelEventScenes/sceneTypes';
import type { Venue } from './stage';
import { DERBY_FLARES } from './derbyFlares';
import { EX_PLAYER_PROVOKE, EX_PLAYER_RESPECT } from './exPlayerGoal';
import { EX_PLAYER_WALL_BLOCK, EX_PLAYER_WALL_SAVE } from './exPlayerWall';
import { PRESS_NIGHT, PRESS_NIGHT_ALONE } from './pressNight';
import { RAIN_LATE_GOAL } from './rainLateGoal';
import { RIVALRY_TUNNEL } from './rivalryTunnel';
import { TOUCHLINE_FEUD } from './touchlineFeud';

export const NEWS_CANVAS_KINDS = [
  'rivalry_tunnel',
  'derby_flares',
  'ex_player_goal',
  'ex_player_wall',
  'rain_late_goal',
  'touchline_feud',
  'press_night',
] as const;

export type NewsCanvasKind = (typeof NEWS_CANVAS_KINDS)[number];

/** Every painted news picture that shows a ground: ours, theirs or a neutral one. */
const AT_VENUES = {
  rivalry_tunnel: RIVALRY_TUNNEL,
  ex_player_goal: EX_PLAYER_RESPECT,
  ex_player_goal_provoke: EX_PLAYER_PROVOKE,
  ex_player_wall: EX_PLAYER_WALL_SAVE,
  ex_player_wall_block: EX_PLAYER_WALL_BLOCK,
  rain_late_goal: RAIN_LATE_GOAL,
  touchline_feud: TOUCHLINE_FEUD,
} as const satisfies Record<string, Readonly<Record<Venue, SceneArt>>>;

/** All of them by name, for tests and previews */
export const NEWS_SCENE_ARTS: Readonly<Record<string, SceneArt>> = {
  derby_flares: DERBY_FLARES,
  ...Object.fromEntries(PRESS_NIGHT.map((art, i) => [`press_night_${i}`, art])),
  press_night_alone: PRESS_NIGHT_ALONE,
  ...Object.fromEntries(
    Object.entries(AT_VENUES).flatMap(([id, arts]) =>
      Object.entries(arts).map(([venue, art]) => [venue === 'home' ? id : `${id}_${venue}`, art]),
    ),
  ),
};

export function isNewsCanvasKind(kind: string): kind is NewsCanvasKind {
  return (NEWS_CANVAS_KINDS as readonly string[]).includes(kind);
}

export function resolveNewsSceneArt(kind: NewsCanvasKind, meta: NewsHeroVisualMeta, cast: NewsHeroCast): SceneArt {
  if (kind === 'derby_flares') return DERBY_FLARES;
  // without a paper nobody asked him anything: he wrote to a player he used to train
  if (kind === 'press_night') return meta.pressName ? PRESS_NIGHT[getPressCastIndex(meta.pressName)] : PRESS_NIGHT_ALONE;
  const picture =
    kind === 'ex_player_goal' && meta.attitude === 'provoke'
      ? 'ex_player_goal_provoke'
      : kind === 'ex_player_wall' && !cast.player.isGk
        ? 'ex_player_wall_block'
        : kind;
  return AT_VENUES[picture][meta.venue ?? 'home'];
}
