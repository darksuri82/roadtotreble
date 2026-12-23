import { bakeManagerFrameGrid, MANAGER_RIG_CELL, MANAGER_RIG_CENTER_X, MANAGER_RIG_FOOT_Y, MANAGER_RIG_OUTLINE } from '../../../engine/clubhouseManagerRig';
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

const CELL_W = MANAGER_RIG_CELL + 16;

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
    const sleeve = [ink(look.topShade), ink(look.topMain), ink(look.topMain)] as const;
    const edge = ink(MANAGER_RIG_OUTLINE);
    const [ex, ey, hx, hy] = arm === 'point' ? [43, 31, 51, 25] : [44, 39, 49, 33];
    const reach = join(capsule(35, 33, 2.6, ex, ey, 2.4), capsule(ex, ey, 2.4, hx, hy, 1.9));
    const hand = arm === 'point' ? join(oval(hx + 3, hy, 2, 1.9), capsule(hx + 4, hy - 1, 0.8, hx + 8, hy - 3, 0.8)) : join(oval(hx + 1, hy - 3, 1.9, 2.3), capsule(hx + 1.5, hy - 5, 0.8, hx + 3, hy - 7, 0.8));
    const all = join(reach, hand);
    for (let y = all.y0 - 1; y <= all.y1 + 1; y++)
      for (let x = all.x0 - 1; x <= all.x1 + 1; x++)
        if (!all.has(x, y) && (all.has(x - 1, y) || all.has(x + 1, y) || all.has(x, y - 1) || all.has(x, y + 1))) c.px(x, y, edge);
    c.form(reach, sleeve, { core: 1, rim: 1 }).form(hand, [ink(look.skinShadow), ink(look.skinBase), ink(look.skinHighlight)], { core: 1, rim: 0 });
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

/** ManagerFigure from the side: the clubhouse rig that also draws the avatar, so it is the same man. */
export function ManagerProfile(props: ManagerProfileProps) {
  const { x, footY, flip = false, avatar, primary, secondary, expression, glare, step, arm } = props;
  const key = [JSON.stringify(avatar ?? null), primary, secondary, expression, glare, step, arm].join('|');
  let paths = CACHE.get(key);
  if (!paths) {
    paths = bake(props);
    if (CACHE.size >= CACHE_MAX) CACHE.clear();
    CACHE.set(key, paths);
  }
  const top = footY - MANAGER_RIG_FOOT_Y;
  return (
    <g data-manager-figure="side" transform={flip ? `translate(${x + MANAGER_RIG_CENTER_X} ${top}) scale(-1 1)` : `translate(${x - MANAGER_RIG_CENTER_X} ${top})`}>
      {paths.map(([fill, d]) => (
        <path key={fill} d={d} fill={fill} />
      ))}
    </g>
  );
}
