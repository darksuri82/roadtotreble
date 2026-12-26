import { MANAGER_RIG_DOT } from '../../engine/clubhouseManagerRig';
import {
  getMatchSpriteArt,
  MATCH_SPRITE_CENTER_X,
  MATCH_SPRITE_DOT,
  MATCH_SPRITE_FOOT_Y,
  type MatchSpriteArtInput,
} from '../../engine/matchSpriteArt';
import type { ManagerAvatarConfig } from '../../types/game';
import { getManagerAvatarArt, MANAGER_AVATAR_CENTER_X, MANAGER_AVATAR_FOOT_Y, type ManagerExpressionId, type ManagerPoseId } from './PixelManagerAvatar';

const SHADOW = '#04070d';

/** One sprite pixel stays a whole or half unit of the scene, so the dots keep an even size. */
type FigureScale = 0.5 | 1 | 1.5 | 2;

export interface MatchPlayerFigureProps extends MatchSpriteArtInput {
  /** middle of the figure */
  x: number;
  /** the ground he stands on */
  footY: number;
  flip?: boolean;
  scale?: FigureScale;
  shadow?: boolean;
  /** recolours every dot (a statue, a newspaper photo) */
  tint?: (fill: string) => string;
}

/** A player inside a scene SVG: a frame of his match sprite, dot for dot. */
export function MatchPlayerFigure({
  x,
  footY,
  flip = false,
  scale = 1,
  shadow = true,
  tint,
  ...sprite
}: MatchPlayerFigureProps) {
  const { paths } = getMatchSpriteArt(sprite);
  const dot = scale * MATCH_SPRITE_DOT;
  const left = x - MATCH_SPRITE_CENTER_X * dot;
  const top = footY - MATCH_SPRITE_FOOT_Y * dot;
  return (
    <g data-match-player={sprite.player.id}>
      {shadow && (
        <rect x={x - 12 * scale} y={footY - scale} width={24 * scale} height={2 * scale} fill={SHADOW} opacity={0.55} />
      )}
      <g
        transform={
          flip
            ? `translate(${left + 2 * MATCH_SPRITE_CENTER_X * dot} ${top}) scale(${-dot} ${dot})`
            : `translate(${left} ${top}) scale(${dot})`
        }
      >
        {paths.map((p) => (
          <path key={p.fill} d={p.d} fill={tint ? tint(p.fill) : p.fill} />
        ))}
      </g>
    </g>
  );
}

export interface ManagerFigureProps {
  x: number;
  footY: number;
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  expression?: ManagerExpressionId;
  pose?: ManagerPoseId;
  facing?: 'front' | 'back';
  scale?: FigureScale;
  shadow?: boolean;
  /** recolours every dot (a bronze statue, a rim of light behind him) */
  tint?: (fill: string) => string;
}

/** The manager inside a scene SVG: the same head coach as the avatar chips, dot for dot. */
export function ManagerFigure({
  x,
  footY,
  avatar,
  clubPrimaryColor,
  clubSecondaryColor,
  expression,
  pose,
  facing = 'front',
  scale = 1,
  shadow = true,
  tint,
}: ManagerFigureProps) {
  const { paths } = getManagerAvatarArt({
    avatar,
    clubPrimaryColor,
    clubSecondaryColor,
    expression,
    pose,
    facing,
    crop: 'full',
  });
  const dot = scale * MANAGER_RIG_DOT;
  return (
    <g data-manager-figure={facing}>
      {shadow && (
        <rect x={x - 11 * scale} y={footY - scale} width={22 * scale} height={2 * scale} fill={SHADOW} opacity={0.55} />
      )}
      <g transform={`translate(${x - MANAGER_AVATAR_CENTER_X * dot} ${footY - MANAGER_AVATAR_FOOT_Y * dot}) scale(${dot})`}>
        {paths.map((p) => (
          <path key={p.fill} d={p.d} fill={tint ? tint(p.fill) : p.fill} />
        ))}
      </g>
    </g>
  );
}
