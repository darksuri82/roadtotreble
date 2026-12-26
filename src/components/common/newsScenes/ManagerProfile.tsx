import { bakeManagerFrameGrid, MANAGER_RIG_CELL, MANAGER_RIG_CENTER_X, MANAGER_RIG_DOT, MANAGER_RIG_FOOT_Y } from '../../../engine/clubhouseManagerRig';
import type { ManagerRigExpression, ManagerRigReach } from '../../../engine/clubhouseManagerRig';
import type { ManagerAvatarConfig } from '../../../types/game';
import { PixelCanvas } from '../pixelEventScenes/pixelCanvas';
import { resolveManagerRigSourceFromAvatar } from '../PixelManagerAvatar';

/** what the far arm does while the near one hangs */
export type ManagerArm = 'down' | ManagerRigReach;

export interface ManagerProfileProps {
  x: number;
  footY: number;
  /** faces left instead of right */
  flip?: boolean;
  avatar?: Partial<ManagerAvatarConfig> | null;
  primary: string;
  secondary: string;
  expression?: ManagerRigExpression;
  glare?: boolean;
  /** 0 stands, 1 to 3 stride */
  step?: 0 | 1 | 2 | 3;
  arm?: ManagerArm;
}

function bake({ avatar, primary, secondary, expression = 'default', glare, step = 0, arm = 'down' }: ManagerProfileProps): readonly (readonly [string, string])[] {
  const look = resolveManagerRigSourceFromAvatar(avatar, primary, secondary);
  const grid = bakeManagerFrameGrid(look, 'side', step, expression, { accent: glare ? 'glare' : 'none', reach: arm === 'down' ? undefined : arm });
  const inks: string[] = [];
  const ink = (hex: string) => {
    const at = inks.indexOf(hex);
    return String.fromCharCode(33 + (at < 0 ? inks.push(hex) - 1 : at));
  };
  const c = new PixelCanvas(MANAGER_RIG_CELL, MANAGER_RIG_CELL);
  for (let y = 0; y < MANAGER_RIG_CELL; y++)
    for (let x = 0; x < MANAGER_RIG_CELL; x++) {
      const hex = grid.get(x, y);
      if (hex) c.px(x, y, ink(hex));
    }
  return [...c.bake()].map(([key, d]) => [inks[key.charCodeAt(0) - 33], d] as const);
}

const CACHE = new Map<string, ReturnType<typeof bake>>();
const CACHE_MAX = 24;

/** ManagerFigure from the side: the clubhouse rig that also draws the avatar, so it is the same coach. */
export function ManagerProfile(props: ManagerProfileProps) {
  const { x, footY, flip = false, avatar, primary, secondary, expression, glare, step, arm } = props;
  const key = [JSON.stringify(avatar ?? null), primary, secondary, expression, glare, step, arm].join('|');
  let paths = CACHE.get(key);
  if (!paths) {
    paths = bake(props);
    if (CACHE.size >= CACHE_MAX) CACHE.clear();
    CACHE.set(key, paths);
  }
  const top = footY - (MANAGER_RIG_FOOT_Y + 2) * MANAGER_RIG_DOT;
  const side = MANAGER_RIG_CENTER_X * MANAGER_RIG_DOT;
  return (
    <g data-manager-figure="side" transform={flip ? `translate(${x + side} ${top}) scale(${-MANAGER_RIG_DOT} ${MANAGER_RIG_DOT})` : `translate(${x - side} ${top}) scale(${MANAGER_RIG_DOT})`}>
      {paths.map(([fill, d]) => (
        <path key={fill} d={d} fill={fill} />
      ))}
    </g>
  );
}
