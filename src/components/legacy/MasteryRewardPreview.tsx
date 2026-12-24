import { resolveStadiumMowTone, type StadiumMowPattern } from '../../engine/pitchStadiumRenderer';
import { MANAGER_RIG_OUTLINE } from '../../engine/clubhouseManagerRig';
import { PITCH_WORLD_TURF_H, PITCH_WORLD_TURF_W } from '../../engine/pitchCameraEngine';
import type { ManagerAvatarConfig } from '../../types/game';
import type { CabinetThemeId, MasteryMowId, MasteryReward } from '../../types/mastery';
import { CABINET_THEMES } from '../common/cabinetThemes';
import { getHexColorLuminance, getManagerAvatarArt, PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelRelicSvg } from '../common/PixelRelicSvg';

/** The swatches share a 28x28 grid, two css pixels a dot: the height of a relic. */
const TILE = 28;
type Dots = readonly (readonly [fill: string, d: string])[];

/** not earned yet: none of the colours, only the dark tones of a locked relic */
const LOCKED_INK = '#2b3850';
const LOCKED_BACK = '#151e2d';
const LOCKED_MARK = '#465673';

function PixelTile({ dots, size }: { dots: Dots; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${TILE} ${TILE}`}
      shapeRendering="crispEdges"
      className="pixel-crisp block shrink-0 select-none"
      aria-hidden="true"
    >
      {dots.map(([fill, d], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

// ── Grass ───────────────────────────────────────────────────────────────────

/** turf px a dot stands for, so that a band is three or four dots wide on every cut */
const MOW_DOT: Record<MasteryMowId | 'classic', readonly [du: number, dv: number]> = {
  classic: [PITCH_WORLD_TURF_W / 64, 14],
  checker_fine: [12.5, 14],
  chevron_royal: [PITCH_WORLD_TURF_W / 64, PITCH_WORLD_TURF_W / 64 / 0.72],
  rings_arena: [(PITCH_WORLD_TURF_W * 0.087) / 7, (PITCH_WORLD_TURF_H * 0.135) / 7],
};

/** The middle of the pitch as the match draws it, reduced to two greens and the halfway line. */
function bakeMow(pattern: MasteryMowId | 'classic', locked: boolean): Dots {
  const [du, dv] = MOW_DOT[pattern];
  const [light, dark, line] = locked ? [LOCKED_INK, LOCKED_BACK, '#3a4964'] : ['#2f9152', '#1d6b3c', '#dff3e4'];
  let bands = '';
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const u = PITCH_WORLD_TURF_W / 2 + (x - TILE / 2 + 0.5) * du;
      const v = PITCH_WORLD_TURF_H / 2 + (y - TILE / 2 + 0.5) * dv;
      if (resolveStadiumMowTone(pattern satisfies StadiumMowPattern, u, v) >= 0.5) bands += `M${x} ${y}h1v1h-1z`;
    }
  }
  return [
    [light, `M0 0h${TILE}v${TILE}h-${TILE}z`],
    [dark, bands],
    [line, `M${TILE / 2} 0h1v${TILE}h-1z`],
  ];
}

const MOW_IDS: readonly (MasteryMowId | 'classic')[] = ['classic', 'checker_fine', 'chevron_royal', 'rings_arena'];
const MOW_TILES = new Map(MOW_IDS.map((id) => [id, { open: bakeMow(id, false), locked: bakeMow(id, true) }] as const));

/** `null` = the ground's own cut. */
export function MowSwatch({ id, size = TILE * 2, locked = false }: { id: MasteryMowId | null; size?: number; locked?: boolean }) {
  const tile = MOW_TILES.get(id ?? 'classic');
  return tile ? <PixelTile dots={locked ? tile.locked : tile.open} size={size} /> : null;
}

// ── Trophy cabinet ──────────────────────────────────────────────────────────

type Mark = readonly [x: number, y: number, w: number, h: number];
const vein = (x: number, y: number): readonly Mark[] => [[x, y, 1, 1], [x + 1, y + 1, 2, 1], [x + 3, y + 2, 1, 1]];

/** what tells one cabinet from the next, open or locked, taken from its drawing in the trophy room */
const CABINET_MARKS: Readonly<Record<CabinetThemeId, readonly Mark[]>> = {
  mahogany: [],
  // veins across the stone
  obsidian_marble: [
    ...vein(3, 1), ...vein(7, 4), ...vein(14, 1), ...vein(18, 4), ...vein(23, 2),
    [1, 10, 1, 1], [2, 11, 1, 2], [3, 13, 1, 1], [24, 9, 1, 1], [25, 10, 1, 2], [26, 12, 1, 1],
    [1, 20, 1, 1], [2, 21, 1, 2], [3, 23, 1, 1], [24, 18, 1, 1], [25, 19, 1, 2], [26, 21, 1, 1],
    ...vein(6, 24), ...vein(16, 24),
  ],
  // brass teeth under the top rail and a brass line down each side
  royal_navy_brass: [
    [1, 1, 26, 1], ...[3, 7, 11, 15, 19, 23].map((x): Mark => [x, 3, 2, 2]),
    [2, 6, 1, 19], [25, 6, 1, 19],
  ],
  // cut diamonds along the frieze
  champions_gold_gallery: [
    ...[2, 7, 12, 17, 22].flatMap((x): Mark[] => [[x + 1, 3, 2, 1], [x, 4, 4, 1], [x + 1, 5, 2, 1]]),
    [4, 14, 20, 1], [4, 24, 20, 1],
  ],
};

/** Two shelves with three cups each, in the inks the theme uses for the cabinet in the office. */
function bakeCabinet(id: CabinetThemeId, locked: boolean): Dots {
  const { frame, back, bulb, shelf, plate } = CABINET_THEMES[id].canvas;
  // painted in order: a cup may share its ink with a shelf that lies under it
  const layers: [string, string][] = [];
  const rect = (x: number, y: number, w: number, h: number, ink: string) => {
    const d = `M${x} ${y}h${w}v${h}h-${w}z`;
    const top = layers.at(-1);
    if (top?.[0] === ink) top[1] += d;
    else layers.push([ink, d]);
  };
  const cup = (x: number, y: number, ink: string) => {
    rect(x, y, 4, 3, ink);
    rect(x + 1, y + 3, 2, 1, ink);
    rect(x, y + 4, 4, 1, ink);
  };
  if (locked) {
    rect(1, 1, 26, 26, LOCKED_INK);
    rect(4, 6, 20, 8, LOCKED_BACK);
    rect(4, 16, 20, 8, LOCKED_BACK);
    for (const [x, y, w, h] of CABINET_MARKS[id]) rect(x, y, w, h, LOCKED_MARK);
  } else {
    rect(0, 0, TILE, TILE, frame[0]);
    rect(1, 1, 26, 26, frame[1]);
    for (const [x, y, w, h] of CABINET_MARKS[id]) rect(x, y, w, h, id === 'obsidian_marble' ? shelf[2] : frame[2]);
    rect(1, 1, 26, 1, frame[2]);
    rect(1, 26, 26, 1, frame[2]);
    for (const y of [6, 16]) {
      rect(4, y, 20, 8, back[0]);
      rect(4, y, 20, 1, back[1]);
      rect(4, y + 8, 20, 1, shelf[1]);
      rect(4, y + 9, 20, 1, shelf[0]);
    }
    if (CABINET_MARKS[id].length === 0) for (const x of [7, 13, 19]) rect(x, 4, 2, 1, bulb);
  }
  for (const x of [6, 12, 18]) {
    cup(x, 9, locked ? LOCKED_INK : plate);
    cup(x, 19, locked ? LOCKED_INK : plate);
  }
  return layers;
}

const CABINET_TILES = new Map(
  (Object.keys(CABINET_THEMES) as CabinetThemeId[]).map(
    (id) => [id, { open: bakeCabinet(id, false), locked: bakeCabinet(id, true) }] as const,
  ),
);

export function CabinetSwatch({ id, size = TILE * 2, locked = false }: { id: CabinetThemeId; size?: number; locked?: boolean }) {
  const tile = CABINET_TILES.get(id);
  return tile ? <PixelTile dots={locked ? tile.locked : tile.open} size={size} /> : null;
}

// ── Any reward ──────────────────────────────────────────────────────────────

/** one css pixel a dot, head to toe */
const OUTFIT_WIDTH = 48;

/** a locked outfit in three tones by the lightness (0 to 255) of the real ink; gold lapels stay below a white shirt */
const LOCKED_TONES = [
  ['#1f293b', 0, 64],
  ['#2f3d57', 64, 180],
  [LOCKED_MARK, 180, 256],
] as const;

interface MasteryRewardPreviewProps {
  reward: MasteryReward;
  locked: boolean;
  /** the manager who would wear the outfit */
  avatar: ManagerAvatarConfig;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
}

/** What a mastery gives, drawn in a 56x56 box; a locked reward keeps its shape and loses its colours. */
export function MasteryRewardPreview({
  reward,
  locked,
  avatar,
  clubPrimaryColor,
  clubSecondaryColor,
}: MasteryRewardPreviewProps) {
  if (reward.kind === 'mow') return <MowSwatch id={reward.id} locked={locked} />;
  if (reward.kind === 'cabinet') return <CabinetSwatch id={reward.id} locked={locked} />;
  if (reward.kind === 'relic') return <PixelRelicSvg id={reward.id} size={48} locked={locked} />;

  const dressed: ManagerAvatarConfig = {
    ...avatar,
    outfit: avatar.gender === 'female' ? reward.femaleId : reward.id,
  };
  if (!locked) {
    return (
      <PixelManagerAvatar
        avatar={dressed}
        clubPrimaryColor={clubPrimaryColor}
        clubSecondaryColor={clubSecondaryColor}
        size={OUTFIT_WIDTH}
        className="shrink-0"
      />
    );
  }
  const art = getManagerAvatarArt({ avatar: dressed, clubPrimaryColor, clubSecondaryColor });
  return (
    <svg
      width={OUTFIT_WIDTH}
      height={Math.round((OUTFIT_WIDTH * art.height) / art.width)}
      viewBox={`0 0 ${art.width} ${art.height}`}
      shapeRendering="crispEdges"
      className="pixel-crisp shrink-0 select-none"
      aria-hidden="true"
    >
      {LOCKED_TONES.map(([tone, from, to]) => (
        <path
          key={tone}
          fill={tone}
          d={art.paths
            .filter(({ fill }) => {
              const light = getHexColorLuminance(fill);
              // the outline is left to the dark box, so arms and legs stay apart
              return fill !== MANAGER_RIG_OUTLINE && light >= from && light < to;
            })
            .map((p) => p.d)
            .join('')}
        />
      ))}
    </svg>
  );
}
