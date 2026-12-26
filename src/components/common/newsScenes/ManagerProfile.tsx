import { bakeManagerFrameGrid, MANAGER_RIG_CELL, MANAGER_RIG_CENTER_X, MANAGER_RIG_DOT, MANAGER_RIG_FOOT_Y } from '../../../engine/clubhouseManagerRig';
import type { ManagerRigExpression } from '../../../engine/clubhouseManagerRig';
import type { ManagerAvatarConfig } from '../../../types/game';
import { capsule, join, oval, PixelCanvas } from '../pixelEventScenes/pixelCanvas';
import { resolveManagerRigSourceFromAvatar } from '../PixelManagerAvatar';

/** what the far arm does while the near one hangs */
export type ManagerArm = 'down' | 'point' | 'plead';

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

const CELL_W = MANAGER_RIG_CELL + 24;
const LINE = '#141016';

function bake({ avatar, primary, secondary, expression = 'default', glare, step = 0, arm = 'down' }: ManagerProfileProps): readonly (readonly [string, string])[] {
  const look = resolveManagerRigSourceFromAvatar(avatar, primary, secondary);
  const grid = bakeManagerFrameGrid(look, 'side', step, expression, { accent: glare ? 'glare' : 'none' });
  const inks: string[] = [];
  const ink = (hex: string) => {
    const at = inks.indexOf(hex);
    return String.fromCharCode(33 + (at < 0 ? inks.push(hex) - 1 : at));
  };
  const c = new PixelCanvas(CELL_W, MANAGER_RIG_CELL);
  if (arm !== 'down') {
    // the far arm goes in first: the coat covers its shoulder
    const outfit = look.avatarConfig.outfit;
    const skin = [ink(look.skinShadow), ink(look.skinBase), ink(look.skinHighlight)] as const;
    // the vest has a white shirt under it, the polo ends at the elbow
    const sleeve = outfit === 'sweater_vest' ? ([ink('#aab6c8'), ink('#eef2f8'), ink('#eef2f8')] as const) : ([ink(look.topShade), ink(look.topMain), ink(look.topMain)] as const);
    const forearm = outfit === 'team_polo' || outfit === 'female_team_polo' || outfit === 'casual_shirt' ? skin : sleeve;
    const edge = ink(LINE);
    const [ex, ey, hx, hy] = arm === 'point' ? [64, 48, 77, 40] : [66, 60, 74, 51];
    const upper = capsule(51, 49, 4, ex, ey, 3.6);
    const lower = capsule(ex, ey, 3.6, hx, hy, 2.9);
    const hand = arm === 'point' ? join(oval(hx + 4, hy - 1, 3, 2.8), capsule(hx + 6, hy - 2, 1.1, hx + 11, hy - 4.5, 1)) : join(oval(hx + 1.5, hy - 4, 2.8, 3.4), capsule(hx + 2, hy - 7, 1.2, hx + 4, hy - 10, 1.1));
    const all = join(join(upper, lower), hand);
    for (let y = all.y0 - 1; y <= all.y1 + 1; y++)
      for (let x = all.x0 - 1; x <= all.x1 + 1; x++)
        if (!all.has(x, y) && (all.has(x - 1, y) || all.has(x + 1, y) || all.has(x, y - 1) || all.has(x, y + 1))) c.px(x, y, edge);
    c.form(lower, forearm, { core: 1, rim: 1 }).form(upper, sleeve, { core: 1, rim: 1 }).form(hand, skin, { core: 1, rim: 0 });
  }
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
