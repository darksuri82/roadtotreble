import { useId, useMemo } from 'react';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  standInSpritePlayer,
  toMatchSpritePlayer,
  type MatchSpriteArtInput,
  type MatchSpritePlayer,
} from '../../engine/matchSpriteArt';
import type { AppearanceInputPlayer } from '../../engine/playerAppearanceEngine';
import { resolveMeetingKits, type MatchKit } from '../../engine/playerArtIdentity';
import { ManagerFigure, MatchPlayerFigure, type ManagerFigureProps } from '../common/MatchFigures';
import { guardClubKitContrast, type ManagerPoseId } from '../common/PixelManagerAvatar';
import {
  getPixelTrophyRects,
  type PixelTrophyVariant,
} from '../common/PixelTrophySvg';

/**
 * v11.8.4 Cinematic 3-Season Dynasty Pixel Epilogue scenes (560x236 native 1px crispEdges).
 * 18 dedicated epilogue-grade scenes: dithered skies, layered depth, spotlight beams,
 * restrained pixel twinkle / fire / rain / snow, integer pixel scales, the user's custom
 * manager sprite, contrast-guarded club colors and the trophies actually won.
 */
export type DynastyEpilogueSceneId =
  | 'dynasty_genesis'
  | 'dynasty_breakout'
  | 'dynasty_youth_star'
  | 'dynasty_title_clash'
  | 'dynasty_rival_betrayal'
  | 'dynasty_cup_night'
  | 'dynasty_rebuild_winter'
  | 'dynasty_ucl_summit'
  | 'dynasty_threepeat_parade'
  | 'dynasty_trophy_hall'
  | 'dynasty_bittersweet_sunset'
  | 'dynasty_monument'
  // v11.8.4 (1-B-2): 6 new high-density dynasty milestone scenes (18 total)
  | 'dynasty_late_miracle'
  | 'dynasty_iron_fortress'
  | 'dynasty_baton_pass'
  | 'dynasty_rainy_final_tears'
  | 'dynasty_golden_gala'
  | 'dynasty_wall_of_fame';

export const DYNASTY_EPILOGUE_SCENE_IDS: readonly DynastyEpilogueSceneId[] = [
  'dynasty_genesis',
  'dynasty_breakout',
  'dynasty_youth_star',
  'dynasty_title_clash',
  'dynasty_rival_betrayal',
  'dynasty_cup_night',
  'dynasty_rebuild_winter',
  'dynasty_ucl_summit',
  'dynasty_threepeat_parade',
  'dynasty_trophy_hall',
  'dynasty_bittersweet_sunset',
  'dynasty_monument',
  'dynasty_late_miracle',
  'dynasty_iron_fortress',
  'dynasty_baton_pass',
  'dynasty_rainy_final_tears',
  'dynasty_golden_gala',
  'dynasty_wall_of_fame',
];

export interface PixelDynastyEpilogueSvgProps {
  sceneId: DynastyEpilogueSceneId;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  /** Trophy variants actually won (trophy hall / parade / finals) */
  trophyVariants?: readonly PixelTrophyVariant[];
  /** Total trophies won (text-free intensity parameter) */
  trophyCount?: number;
  /** Opponent / rival club primary color (title clash, rival betrayal) */
  rivalColor?: string;
  rivalSecondary?: string;
  /** the match was played on their ground: we are the ones who change on a clash */
  away?: boolean;
  /** the caption tells of defeats: nobody smiles */
  mood?: 'somber';
  /** a match the save knows: no rain is made up for it */
  dry?: boolean;
  /** the match went to extra time: how far its clock came */
  overtime?: 105 | 120;
  /** Club trophies per season [S1, S2, S3] for monument plaques */
  seasonTrophyCounts?: readonly number[];
  /** the players the chapter's caption names, in the order of the picture */
  cast?: readonly AppearanceInputPlayer[];
  className?: string;
}

// =============================================================================
// Pixel primitives
// =============================================================================

const O = '#141016';

interface PxRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function lcg(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function bitmapToRects(rows: readonly string[], pal: Record<string, string>): PxRect[] {
  const out: PxRect[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = pal[ch];
      if (ch === '.' || !fill) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w += 1;
      out.push({ x, y, w, fill });
      x += w;
    }
  });
  return out;
}

function hexLum(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.3;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** The same dot in bronze: only its brightness stays. */
function toBronze(fill: string): string {
  return BRONZE_RAMP[Math.min(BRONZE_RAMP.length - 1, Math.floor(hexLum(fill) * BRONZE_RAMP.length))];
}

/** Snaps to exact 0.5 steps so every rect maps to integer pixels under <g transform="scale(2)">. */
function snapHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

function Px({
  rects,
  x,
  y,
  s = 1,
  flip = false,
  width = 0,
  opacity,
}: {
  rects: readonly PxRect[];
  x: number;
  y: number;
  s?: 0.5 | 1 | 1.5 | 2;
  flip?: boolean;
  width?: number;
  opacity?: number;
}) {
  const sx = snapHalf(x);
  const sy = snapHalf(y);
  const t = flip
    ? `translate(${snapHalf(sx + width * s)} ${sy}) scale(${-s} ${s})`
    : `translate(${sx} ${sy}) scale(${s})`;
  return (
    <g transform={t} opacity={opacity}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

const TROPHY_CACHE = new Map<PixelTrophyVariant, ReturnType<typeof getPixelTrophyRects>>();
function trophyData(v: PixelTrophyVariant) {
  let d = TROPHY_CACHE.get(v);
  if (!d) {
    d = getPixelTrophyRects(v);
    TROPHY_CACHE.set(v, d);
  }
  return d;
}

/** Stands on `base` (a plinth top or a pair of raised hands), centred on `cx`; every cup has its own drawn height. */
function Trophy({ variant, cx, base, s = 1 }: { variant: PixelTrophyVariant; cx: number; base: number; s?: 0.5 | 1 | 1.5 }) {
  const { cols, rects } = trophyData(variant);
  const drawnRows = Math.max(...rects.map((r) => r.y)) + 1;
  return <Px rects={rects} x={cx - (cols * s) / 2} y={base - drawnRows * s} s={s} />;
}

/** Ordered fine-pixel dither seam (1px native on 560x236) between horizontal sky/turf bands. */
function DitherSeam({ y, upper, lower, x0 = 0, x1 = 280 }: { y: number; upper: string; lower: string; x0?: number; x1?: number }) {
  const cells: number[] = [];
  for (let x = x0; x < x1; x += 2) cells.push(x);
  return (
    <g>
      {cells.map((x) => (
        <g key={x}>
          <rect x={x} y={y - 1} width={0.5} height={0.5} fill={lower} opacity={0.55} />
          <rect x={x} y={y - 0.5} width={1} height={0.5} fill={lower} />
          <rect x={x + 1} y={y} width={1} height={0.5} fill={upper} />
          <rect x={x + 1.5} y={y + 0.5} width={0.5} height={0.5} fill={upper} opacity={0.55} />
        </g>
      ))}
    </g>
  );
}

function Sky({ bands }: { bands: readonly { y: number; h: number; c: string }[] }) {
  return (
    <g>
      {bands.map((b) => (
        <rect key={`b-${b.y}`} x={0} y={b.y} width={280} height={b.h} fill={b.c} />
      ))}
      {bands.slice(1).map((b, i) => (
        <DitherSeam key={`d-${b.y}`} y={b.y} upper={bands[i].c} lower={b.c} />
      ))}
    </g>
  );
}

function Stars({ seed, n, yMax, x0 = 0, x1 = 280, colors = ['#e2e8f0', '#fde68a', '#94a3b8'] }: {
  seed: string;
  n: number;
  yMax: number;
  x0?: number;
  x1?: number;
  colors?: readonly string[];
}) {
  const rnd = lcg(seed);
  const stars = Array.from({ length: Math.round(n * 1.4) }, (_, i) => ({
    x: Math.floor((x0 + rnd() * (x1 - x0)) * 2) / 2,
    y: Math.floor((1 + rnd() * yMax) * 2) / 2,
    big: rnd() > 0.86,
    c: colors[i % colors.length],
    cls: ['dynEpi-tw1', 'dynEpi-tw2', 'dynEpi-tw3', ''][i % 4],
  }));
  return (
    <g>
      {stars.map((s, i) =>
        s.big ? (
          <g key={i} className={s.cls || undefined}>
            <rect x={s.x} y={s.y - 0.5} width={0.5} height={1.5} fill={s.c} />
            <rect x={s.x - 0.5} y={s.y} width={1.5} height={0.5} fill={s.c} />
          </g>
        ) : (
          <rect key={i} x={s.x} y={s.y} width={0.5} height={0.5} fill={s.c} className={s.cls || undefined} opacity={0.85} />
        ),
      )}
    </g>
  );
}

/** Fine-pixel stadium crowd (1px native on 560x236: dense heads, scarves, camera flashes). */
function Crowd({
  seed,
  x,
  y,
  w,
  h,
  colors,
  density = 0.55,
  flashes = 0,
}: {
  seed: string;
  x: number;
  y: number;
  w: number;
  h: number;
  colors: readonly string[];
  density?: number;
  flashes?: number;
}) {
  const rnd = lcg(seed);
  const dots: { x: number; y: number; c: string }[] = [];
  for (let yy = y; yy < y + h; yy += 1) {
    const off = (yy - y) % 2 === 0 ? 0 : 0.5;
    for (let xx = x + off; xx < x + w; xx += 1.5) {
      if (rnd() > density) continue;
      dots.push({ x: xx, y: yy, c: colors[Math.floor(rnd() * colors.length)] });
    }
  }
  const fl = Array.from({ length: flashes }, () => ({
    x: Math.floor((x + rnd() * w) * 2) / 2,
    y: Math.floor((y + rnd() * h) * 2) / 2,
    cls: rnd() > 0.5 ? 'dynEpi-tw1' : 'dynEpi-tw2',
  }));
  return (
    <g>
      {dots.map((d, i) => (
        <rect key={i} x={d.x} y={d.y} width={0.5} height={0.5} fill={d.c} />
      ))}
      {fl.map((f, i) => (
        <rect key={`f-${i}`} x={f.x} y={f.y} width={0.5} height={0.5} fill="#ffffff" className={f.cls} />
      ))}
    </g>
  );
}

function Floodlight({ x, y, h, on = true }: { x: number; y: number; h: number; on?: boolean }) {
  const lamp = on ? '#fef9c3' : '#3b4a60';
  const lamp2 = on ? '#ffffff' : '#2b384b';
  return (
    <g>
      <rect x={x + 4} y={y + 5} width={2} height={h} fill="#1e293b" />
      <rect x={x + 5} y={y + 5} width={1} height={h} fill="#334155" />
      <rect x={x} y={y} width={10} height={5} fill="#26354d" />
      <rect x={x + 1} y={y + 1} width={8} height={3} fill="#0f172a" />
      <rect x={x + 1} y={y + 1} width={2} height={2} fill={lamp} />
      <rect x={x + 4} y={y + 1} width={2} height={2} fill={lamp2} />
      <rect x={x + 7} y={y + 1} width={2} height={2} fill={lamp} />
    </g>
  );
}

function Beam({ points, color, opacity = 0.1 }: { points: string; color: string; opacity?: number }) {
  return (
    <g className="dynEpi-beam" shapeRendering="auto">
      <polygon points={points} fill={color} opacity={opacity} />
    </g>
  );
}

function Pitch({ y, h = 118 - y, a, b, stripe = 20, line = true }: {
  y: number;
  h?: number;
  a: string;
  b: string;
  stripe?: number;
  line?: boolean;
}) {
  const stripes: number[] = [];
  for (let x = 0; x < 280; x += stripe * 2) stripes.push(x);
  return (
    <g>
      <rect x={0} y={y} width={280} height={h} fill={a} />
      {stripes.map((x) => (
        <rect key={x} x={x} y={y} width={stripe} height={h} fill={b} />
      ))}
      {stripes.map((x) => (
        <g key={`sd-${x}`} opacity={0.7}>
          {Array.from({ length: Math.floor(h / 4) }, (_, i) => (
            <rect key={i} x={x + stripe - (i % 2)} y={y + i * 4 + 1} width={1} height={2} fill={i % 2 ? a : b} />
          ))}
        </g>
      ))}
      {line && <rect x={0} y={y + 2} width={280} height={1} fill="#e2e8f0" opacity={0.32} />}
    </g>
  );
}

type FbPose = 'stand' | 'arms_up' | 'lift' | 'back' | 'run' | 'reach' | 'slide' | 'dive' | 'sit';
/** Every footballer here is a frame of the match sprite, so one team is one size in one kit. */
const FB_POSES: Record<FbPose, Pick<MatchSpriteArtInput, 'action' | 'frame' | 'view' | 'faceMood'>> = {
  stand: { action: 'idle', view: 0 },
  arms_up: { action: 'celebrate', frame: 7 },
  // both hands up beside his head: whatever he holds is drawn at one of them, 8 units out and 18 over his feet
  lift: { action: 'celebrate_point_sky', frame: 3, view: 3 },
  back: { action: 'idle', view: 4 },
  run: { action: 'sprint' },
  reach: { action: 'walk_scan' },
  slide: { action: 'celebrate_knee_slide', frame: 3 },
  dive: { action: 'gk_dive', frame: 3 },
  // down on the grass after the whistle
  sit: { action: 'slip_sit_fall', frame: 3, view: 1, faceMood: 'dejected' },
};

function Footballer({
  x,
  footY,
  pose = 'stand',
  kit,
  trim,
  shorts,
  extra = 0,
  veteran = false,
  isGk = false,
  flip = false,
  who,
}: {
  /** middle of the figure */
  x: number;
  footY: number;
  pose?: FbPose;
  /** the player the caption names; without one a stand-in, `extra` picks which */
  who?: MatchSpritePlayer;
  kit: string;
  trim: string;
  shorts?: string;
  extra?: number;
  /** grey hair for a stand-in at the end of his career */
  veteran?: boolean;
  isGk?: boolean;
  flip?: boolean;
}) {
  const standIn = standInSpritePlayer(`squad-${extra}`, isGk);
  const nameless: MatchSpritePlayer = veteran
    ? { ...standIn, id: `${standIn.id}-veteran`, appearance: { ...standIn.appearance, hairColor: 'gray' } }
    : standIn;
  return (
    <MatchPlayerFigure
      x={snapHalf(x)}
      footY={snapHalf(footY)}
      player={who ?? nameless}
      kitPrimary={kit}
      kitSecondary={trim}
      kitShorts={shorts}
      {...FB_POSES[pose]}
      flip={flip}
      scale={0.5}
      shadow={false}
    />
  );
}

function Shadow({ x, y, w, opacity = 0.4 }: { x: number; y: number; w: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <rect x={x + 1} y={y} width={w - 2} height={1} fill="#020617" />
      <rect x={x} y={y + 1} width={w} height={1} fill="#020617" />
    </g>
  );
}

function Ball({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={3} height={3} fill={O} />
      <rect x={x} y={y} width={2} height={2} fill="#f8fafc" />
      <rect x={x + 1} y={y + 1} width={1} height={1} fill="#334155" />
    </g>
  );
}

function Firework({ cx, cy, r, color, cls }: { cx: number; cy: number; r: number; color: string; cls: string }) {
  const rays: { x: number; y: number; c: string }[] = [];
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1],
  ];
  for (const [dx, dy] of dirs) {
    for (let k = 2; k <= r; k += 2) {
      const diag = dx !== 0 && dy !== 0 ? 0.72 : 1;
      rays.push({
        x: Math.round(cx + dx * k * diag),
        y: Math.round(cy + dy * k * diag),
        c: k >= r - 1 ? '#ffffff' : color,
      });
    }
  }
  return (
    <g className={cls}>
      <rect x={cx} y={cy} width={1} height={1} fill="#ffffff" />
      {rays.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={1} height={1} fill={p.c} />
      ))}
    </g>
  );
}

function Confetti({ seed, n, x0, x1, y0, y1, colors }: {
  seed: string;
  n: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  colors: readonly string[];
}) {
  const rnd = lcg(seed);
  const bits = Array.from({ length: n }, (_, i) => ({
    x: Math.floor(x0 + rnd() * (x1 - x0)),
    y: Math.floor(y0 + rnd() * (y1 - y0)),
    c: colors[i % colors.length],
    tall: rnd() > 0.5,
    cls: ['dynEpi-tw1', 'dynEpi-tw2', 'dynEpi-tw3'][i % 3],
  }));
  return (
    <g>
      {bits.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.tall ? 0.5 : 1} height={b.tall ? 1 : 0.5} fill={b.c} className={b.cls} />
      ))}
    </g>
  );
}

function Rain({ seed, n, color = '#93c5fd', opacity = 0.35, cls = 'dynEpi-rain' }: {
  seed: string;
  n: number;
  color?: string;
  opacity?: number;
  cls?: string;
}) {
  const rnd = lcg(seed);
  const drops = Array.from({ length: n }, () => ({
    x: Math.floor(rnd() * 568) / 2,
    y: Math.floor(rnd() * 240) / 2 - 8,
  }));
  return (
    <g className={cls} opacity={opacity}>
      {drops.map((d, i) => (
        <g key={i}>
          <rect x={d.x} y={d.y} width={0.5} height={2.5} fill={color} />
          <rect x={d.x - 0.5} y={d.y + 2.5} width={0.5} height={2} fill={color} />
        </g>
      ))}
    </g>
  );
}

function Snow({ seed, n, cls = 'dynEpi-snow' }: { seed: string; n: number; cls?: string }) {
  const rnd = lcg(seed);
  const flakes = Array.from({ length: n }, () => ({
    x: Math.floor(rnd() * 560) / 2,
    y: Math.floor(rnd() * 232) / 2,
    big: rnd() > 0.82,
  }));
  return (
    <g className={cls}>
      {flakes.map((f, i) => (
        <rect
          key={i}
          x={f.x}
          y={f.y}
          width={f.big ? 1 : 0.5}
          height={f.big ? 1 : 0.5}
          fill="#f8fafc"
          opacity={f.big ? 0.9 : 0.7}
        />
      ))}
    </g>
  );
}

function Embers({ seed, n, x0, x1, y0, y1, colors = ['#fb923c', '#fbbf24', '#ef4444'] }: {
  seed: string;
  n: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  colors?: readonly string[];
}) {
  const rnd = lcg(seed);
  const pts = Array.from({ length: n }, (_, i) => ({
    x: Math.floor((x0 + rnd() * (x1 - x0)) * 2) / 2,
    y: Math.floor((y0 + rnd() * (y1 - y0)) * 2) / 2,
    c: colors[i % colors.length],
    delay: `${(rnd() * 1.6).toFixed(2)}s`,
  }));
  return (
    <g>
      {pts.map((p, i) => (
        <g key={i} className="dynEpi-rise" style={{ animationDelay: p.delay }}>
          <rect x={p.x} y={p.y} width={0.5} height={0.5} fill={p.c} />
        </g>
      ))}
    </g>
  );
}

function Banner({ x, y, w, h, primary, secondary }: { x: number; y: number; w: number; h: number; primary: string; secondary: string }) {
  return (
    <g>
      <rect x={x - 1} y={y - 1} width={w + 2} height={h + 2} fill={O} />
      <rect x={x} y={y} width={w} height={h} fill={primary} />
      <rect x={x} y={y + Math.floor(h / 2)} width={w} height={1} fill={secondary} />
      <rect x={x} y={y} width={w} height={1} fill={secondary} opacity={0.6} />
    </g>
  );
}

/** Pixel club crest (shield) with primary field + secondary chevron & gold rim. */
function Crest({ x, y, primary, secondary, s = 1 }: { x: number; y: number; primary: string; secondary: string; s?: 0.5 | 1 | 1.5 }) {
  const guarded = guardClubKitContrast(primary, secondary);
  const rects = bitmapToRects(
    [
      'GGGGGGGGGGG',
      'GPPPPPPPPPG',
      'GPPPPPPPPPG',
      'GPSPPPPPSPG',
      'GPPSPPPSPPG',
      'GPPPSPSPPPG',
      'GPPPPSPPPPG',
      'GPPPPPPPPPG',
      '.GPPPPPPPG.',
      '..GPPPPPG..',
      '...GPPPG...',
      '....GGG....',
    ],
    { G: '#f59e0b', P: guarded.primary, S: guarded.secondary },
  );
  return <Px rects={rects} x={x} y={y} s={s} />;
}

const BRONZE_RAMP = ['#2a1a0e', '#4a2f17', '#6e4520', '#8f5a2a', '#b07a3c', '#d4a35a'] as const;

const STYLE_CSS = `
@keyframes dynEpiTwinkle { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
@keyframes dynEpiFlicker { 0%, 100% { opacity: 0.95; transform: translateY(0); } 50% { opacity: 0.6; transform: translateY(-1px); } }
@keyframes dynEpiRain { from { transform: translateY(-6px); } to { transform: translateY(6px); } }
@keyframes dynEpiSnow { from { transform: translate(0, -4px); } to { transform: translate(2px, 4px); } }
@keyframes dynEpiBurst { 0% { opacity: 0; } 18% { opacity: 1; } 60% { opacity: 0.75; } 100% { opacity: 0; } }
@keyframes dynEpiBeam { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }
@keyframes dynEpiRise { 0% { transform: translateY(2px); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateY(-9px); opacity: 0; } }
.dynEpi-tw1 { animation: dynEpiTwinkle 2.6s steps(4, end) infinite; }
.dynEpi-tw2 { animation: dynEpiTwinkle 3.3s steps(4, end) 0.9s infinite; }
.dynEpi-tw3 { animation: dynEpiTwinkle 4.2s steps(4, end) 0.4s infinite; }
.dynEpi-fire { animation: dynEpiFlicker 0.7s steps(2, end) infinite; }
.dynEpi-fire2 { animation: dynEpiFlicker 0.9s steps(2, end) 0.3s infinite; }
.dynEpi-rain { animation: dynEpiRain 0.5s steps(4, end) infinite; }
.dynEpi-rain2 { animation: dynEpiRain 0.65s steps(4, end) 0.2s infinite; }
.dynEpi-snow { animation: dynEpiSnow 3.6s steps(6, end) infinite alternate; }
.dynEpi-snow2 { animation: dynEpiSnow 4.4s steps(6, end) 1.2s infinite alternate; }
.dynEpi-burst1 { animation: dynEpiBurst 2.4s steps(6, end) infinite; }
.dynEpi-burst2 { animation: dynEpiBurst 2.9s steps(6, end) 0.8s infinite; }
.dynEpi-burst3 { animation: dynEpiBurst 3.3s steps(6, end) 1.6s infinite; }
.dynEpi-beam { animation: dynEpiBeam 5.2s ease-in-out infinite; }
.dynEpi-rise { animation: dynEpiRise 1.9s steps(6, end) infinite; }
@media (prefers-reduced-motion: reduce) {
  .dynEpi-tw1, .dynEpi-tw2, .dynEpi-tw3, .dynEpi-fire, .dynEpi-fire2, .dynEpi-rain, .dynEpi-rain2,
  .dynEpi-snow, .dynEpi-snow2, .dynEpi-burst1, .dynEpi-burst2, .dynEpi-burst3, .dynEpi-beam, .dynEpi-rise {
    animation: none;
  }
}
`;

type ManagerLook = Pick<
  ManagerFigureProps,
  'avatar' | 'clubPrimaryColor' | 'clubSecondaryColor' | 'expression' | 'pose'
>;

interface SceneCtx {
  uid: string;
  primary: string;
  secondary: string;
  /** their club colours, for seats and scarves */
  rival: string;
  rivalTrim: string;
  /** what the two teams wore against each other */
  kits: { readonly ours: MatchKit; readonly theirs: MatchKit };
  dry: boolean;
  overtime?: 105 | 120;
  mgr: ManagerLook;
  /** the players the caption names, in the order of the picture */
  cast: readonly MatchSpritePlayer[];
  trophies: readonly PixelTrophyVariant[];
  trophyCount: number;
  seasonCounts: readonly number[];
}

/** Flattened pixel ellipse outline points (for center circles / halos). */
function ellipsePoints(cx: number, cy: number, rx: number, ry: number, step = 10): { x: number; y: number }[] {
  const pts = new Map<string, { x: number; y: number }>();
  for (let a = 0; a < 360; a += step) {
    const rad = (a * Math.PI) / 180;
    const x = Math.round(cx + Math.cos(rad) * rx);
    const y = Math.round(cy + Math.sin(rad) * ry);
    pts.set(`${x},${y}`, { x, y });
  }
  return Array.from(pts.values());
}

// =============================================================================
// SCENES
// =============================================================================

function SceneGenesis({ primary, secondary, mgr }: SceneCtx) {
  const circle = ellipsePoints(84, 96, 24, 8, 8);
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 14, c: '#0a1222' },
          { y: 14, h: 12, c: '#141d36' },
          { y: 26, h: 10, c: '#262947' },
          { y: 36, h: 8, c: '#43334f' },
          { y: 44, h: 10, c: '#73464f' },
        ]}
      />
      <Stars seed="gen-stars" n={16} yMax={26} colors={['#94a3b8', '#cbd5e1']} />
      {/* The night before: a moon with one thin cloud across it, the glow of the town low over the stand */}
      {[[60, 8, 8], [57, 9, 14], [55, 11, 18], [54, 13, 20], [55, 19, 18], [57, 22, 14], [60, 24, 8]].map(([mx, my, mw], i, rows) => (
        <rect key={my} x={mx} y={my} width={mw} height={(rows[i + 1]?.[1] ?? my + 1) - my} fill="#dbe4f0" />
      ))}
      {[[67, 10, 4, 3], [58, 14, 3, 2], [64, 18, 5, 3], [70, 16, 2, 2]].map(([mx, my, mw, mh]) => (
        <rect key={`${mx}`} x={mx} y={my} width={mw} height={mh} fill="#aebbd0" />
      ))}
      <rect x={44} y={20} width={30} height={2} fill="#262947" />
      <rect x={50} y={19} width={16} height={1} fill="#3a3c5e" />
      {/* Empty stadium bowl with home-color seats */}
      <rect x={0} y={44} width={280} height={22} fill="#111827" />
      <rect x={0} y={42} width={280} height={2} fill="#1f2a40" />
      <rect x={0} y={41} width={280} height={1} fill="#334155" opacity={0.7} />
      {Array.from({ length: 7 }, (_, r) => (
        <g key={r}>
          <rect x={0} y={46 + r * 3} width={280} height={1} fill="#1a2335" />
          {Array.from({ length: 70 }, (_, c) => (
            <rect
              key={c}
              x={c * 4 + (r % 2) * 2}
              y={47 + r * 3}
              width={2}
              height={1}
              fill={c % 9 === 4 ? secondary : primary}
              opacity={0.28}
            />
          ))}
        </g>
      ))}
      <rect x={0} y={64} width={280} height={2} fill="#0b1220" />
      <Floodlight x={18} y={18} h={24} on={false} />
      <Floodlight x={252} y={18} h={24} on={false} />
      {/* Roof flag */}
      <rect x={139} y={27} width={1} height={14} fill="#cbd5e1" />
      <rect x={140} y={27} width={9} height={6} fill={primary} />
      <rect x={140} y={30} width={9} height={1} fill={secondary} />
      {/* Fresh pitch */}
      <Pitch y={66} a="#0f3d2b" b="#124731" />
      <rect x={0} y={66} width={280} height={6} fill="#020617" opacity={0.28} />
      <rect x={84} y={68} width={1} height={50} fill="#e2e8f0" opacity={0.3} />
      {circle.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={1} height={1} fill="#e2e8f0" opacity={0.35} />
      ))}
      <rect x={83} y={96} width={2} height={1} fill="#f8fafc" opacity={0.6} />
      <Ball x={82} y={93} />
      {/* Dew sparkles */}
      {[[30, 104], [200, 110], [240, 96], [120, 112]].map(([dx, dy], i) => (
        <rect key={i} x={dx} y={dy} width={1} height={1} fill="#e0f2fe" className={`dynEpi-tw${(i % 3) + 1}`} />
      ))}
      {/* Tactics board on easel */}
      <rect x={180} y={80} width={1} height={18} fill="#3b2f25" />
      <rect x={210} y={80} width={1} height={18} fill="#3b2f25" />
      <rect x={195} y={82} width={1} height={14} fill="#2b221b" />
      <rect x={176} y={56} width={40} height={26} fill={O} />
      <rect x={177} y={57} width={38} height={24} fill="#334155" />
      <rect x={178} y={58} width={36} height={22} fill="#14532d" />
      <rect x={196} y={58} width={1} height={22} fill="#e2e8f0" opacity={0.5} />
      <rect x={178} y={68} width={36} height={1} fill="#e2e8f0" opacity={0.25} />
      {[[182, 62], [182, 74], [188, 68], [202, 61], [202, 75], [208, 68]].map(([px, py], i) => (
        <rect key={i} x={px} y={py} width={2} height={2} fill={i < 3 ? '#fbbf24' : '#f8fafc'} />
      ))}
      <rect x={190} y={68} width={6} height={1} fill="#fbbf24" />
      <rect x={195} y={67} width={1} height={1} fill="#fbbf24" />
      <rect x={195} y={69} width={1} height={1} fill="#fbbf24" />
      <rect x={176} y={96} width={40} height={2} fill="#020617" opacity={0.35} />
      {/* Young manager before the board */}
      <Shadow x={148} y={95} w={16} />
      <ManagerFigure {...mgr} x={156} footY={96} scale={0.5} shadow={false} />
    </g>
  );
}

function SceneBreakout({ uid, primary, secondary, mgr, cast }: SceneCtx) {
  const rnd = lcg('brk-trees');
  const trees = Array.from({ length: 35 }, (_, i) => ({ x: i * 8, h: 6 + Math.floor(rnd() * 9) }));
  const flames = [
    { x: 124, h: 16 }, { x: 127, h: 22 }, { x: 130, h: 28 }, { x: 133, h: 34 }, { x: 136, h: 30 },
    { x: 139, h: 36 }, { x: 142, h: 31 }, { x: 145, h: 35 }, { x: 148, h: 27 }, { x: 151, h: 21 }, { x: 154, h: 15 },
  ];
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 16, c: '#05080f' },
          { y: 16, h: 14, c: '#0a0f1c' },
          { y: 30, h: 12, c: '#131628' },
          { y: 42, h: 12, c: '#24142a' },
        ]}
      />
      <Stars seed="brk-stars" n={20} yMax={30} />
      {trees.map((t) => (
        <rect key={t.x} x={t.x} y={54 - t.h} width={8} height={t.h + 4} fill="#07130f" />
      ))}
      <rect x={0} y={54} width={280} height={6} fill="#081610" />
      {/* Training fence */}
      <rect x={0} y={56} width={280} height={1} fill="#334155" opacity={0.6} />
      {Array.from({ length: 29 }, (_, i) => (
        <rect key={i} x={i * 10} y={54} width={1} height={8} fill="#1f2937" />
      ))}
      {/* Light poles & converging spotlight beams */}
      <Beam points="40,14 52,14 168,108 96,112" color="#fde68a" opacity={0.11} />
      <Beam points="228,14 240,14 186,112 114,108" color="#fde68a" opacity={0.11} />
      <Floodlight x={38} y={10} h={46} />
      <Floodlight x={230} y={10} h={46} />
      <Pitch y={60} a="#0b3122" b="#0e3a29" />
      {/* Light pool */}
      <g opacity={0.55}>
        <rect x={104} y={90} width={72} height={20} fill="#17573c" />
        <rect x={96} y={94} width={88} height={12} fill="#17573c" />
      </g>
      <g opacity={0.3}>
        <rect x={124} y={100} width={32} height={1} fill="#f97316" />
        <rect x={118} y={101} width={44} height={2} fill="#f97316" />
        <rect x={124} y={103} width={32} height={1} fill="#f97316" />
      </g>
      {/* Cones & mini goal & mannequins */}
      {[24, 42, 60, 210, 228, 246].map((cx) => (
        <g key={cx}>
          <rect x={cx + 1} y={98} width={1} height={1} fill="#fdba74" />
          <rect x={cx} y={99} width={3} height={2} fill="#f97316" />
          <rect x={cx - 1} y={101} width={5} height={1} fill="#c2410c" />
        </g>
      ))}
      <rect x={18} y={70} width={26} height={1} fill="#e2e8f0" opacity={0.7} />
      <rect x={18} y={70} width={1} height={12} fill="#e2e8f0" opacity={0.7} />
      <rect x={43} y={70} width={1} height={12} fill="#e2e8f0" opacity={0.7} />
      {[200, 208, 216].map((mx) => (
        <g key={mx}>
          <rect x={mx} y={70} width={5} height={3} fill="#1e3a8a" />
          <rect x={mx} y={73} width={5} height={8} fill="#facc15" opacity={0.75} />
          <rect x={mx + 2} y={81} width={1} height={4} fill="#475569" />
        </g>
      ))}
      {/* Fire aura */}
      <g className="dynEpi-fire">
        {flames.map((f) => (
          <rect key={`o-${f.x}`} x={f.x} y={104 - f.h} width={3} height={f.h} fill="#9a1d1d" opacity={0.85} />
        ))}
      </g>
      <g className="dynEpi-fire2">
        {flames.slice(1, -1).map((f) => (
          <rect key={`m-${f.x}`} x={f.x} y={106 - f.h + 6} width={3} height={f.h - 6} fill="#ea580c" opacity={0.9} />
        ))}
      </g>
      <g className="dynEpi-fire">
        {flames.slice(3, -3).map((f) => (
          <rect key={`i-${f.x}`} x={f.x} y={106 - f.h + 13} width={3} height={f.h - 13} fill="#fbbf24" opacity={0.9} />
        ))}
      </g>
      <Embers seed={`brk-emb-${uid}`} n={16} x0={118} x1={162} y0={62} y1={84} />
      {/* Awakened ace */}
      <Shadow x={130} y={104} w={20} opacity={0.6} />
      <Footballer x={140} footY={105.5} pose="stand" kit={primary} trim={secondary} extra={1} who={cast[0]} />
      <rect x={136} y={82} width={1} height={1} fill="#fef08a" className="dynEpi-tw1" />
      <Ball x={154} y={102} />
      {/* Manager watching, arms crossed */}
      <Shadow x={70} y={102} w={16} />
      <ManagerFigure {...mgr} x={78} footY={102} scale={0.5} shadow={false} />
    </g>
  );
}

function SceneYouthStar({ uid, primary, secondary, cast }: SceneCtx) {
  return (
    <g>
      <rect x={0} y={0} width={280} height={118} fill="#06090f" />
      {/* Bright opening onto the pitch */}
      <rect x={84} y={30} width={112} height={62} fill="#16233d" />
      <rect x={84} y={30} width={112} height={10} fill="#1d2d4d" />
      <rect x={84} y={44} width={112} height={18} fill="#1b2438" />
      <Crowd
        seed={`ys-crowd-${uid}`}
        x={84}
        y={44}
        w={112}
        h={18}
        colors={[primary, secondary, '#fef9c3', '#cbd5e1', primary]}
        density={0.6}
        flashes={8}
      />
      <rect x={84} y={62} width={112} height={2} fill="#0f172a" />
      <rect x={84} y={64} width={112} height={28} fill="#1f8a4c" />
      {[84, 112, 140, 168].map((sx) => (
        <rect key={sx} x={sx} y={64} width={14} height={28} fill="#239756" />
      ))}
      <rect x={84} y={66} width={112} height={1} fill="#f8fafc" opacity={0.6} />
      <rect x={84} y={30} width={112} height={62} fill="#fef9c3" opacity={0.12} />
      {/* Tunnel perspective */}
      <polygon points="0,0 280,0 196,30 84,30" fill="#0d131f" />
      <polygon points="0,0 84,30 84,92 0,118" fill="#101725" />
      <polygon points="280,0 196,30 196,92 280,118" fill="#101725" />
      <polygon points="0,118 84,92 196,92 280,118" fill="#151c28" />
      {/* Club color wall stripes */}
      <polygon points="0,62 84,70 84,73 0,67" fill={primary} opacity={0.85} />
      <polygon points="0,68 84,74 84,75 0,70" fill={secondary} opacity={0.8} />
      <polygon points="280,62 196,70 196,73 280,67" fill={primary} opacity={0.85} />
      <polygon points="280,68 196,74 196,75 280,70" fill={secondary} opacity={0.8} />
      {/* Ceiling lights */}
      {[
        [96, 4, 88, 2],
        [110, 12, 60, 2],
        [120, 19, 40, 1],
        [127, 25, 26, 1],
      ].map(([lx, ly, lw, lh], i) => (
        <rect key={i} x={lx} y={ly} width={lw} height={lh} fill="#e2e8f0" opacity={0.55 - i * 0.08} />
      ))}
      {/* Light spilling into the tunnel */}
      <g shapeRendering="auto">
        <polygon points="84,92 196,92 250,118 30,118" fill="#fef9c3" opacity={0.1} />
        <polygon points="120,92 160,92 176,118 104,118" fill="#fef9c3" opacity={0.08} />
      </g>
      {/* Academy banner above the mouth */}
      <rect x={112} y={31} width={56} height={7} fill={O} />
      <rect x={113} y={32} width={54} height={5} fill={primary} />
      <rect x={113} y={34} width={54} height={1} fill={secondary} />
      <Crest x={137} y={31} primary={primary} secondary={secondary} s={0.5} />
      {/* Stewards silhouettes */}
      <rect x={88} y={74} width={5} height={18} fill="#0a0f18" />
      <rect x={89} y={71} width={3} height={3} fill="#0a0f18" />
      <rect x={187} y={74} width={5} height={18} fill="#0a0f18" />
      <rect x={188} y={71} width={3} height={3} fill="#0a0f18" />
      {/* Long shadow toward camera */}
      <polygon points="134,104 146,104 158,118 122,118" fill="#020617" opacity={0.55} />
      {/* Academy graduate walking out (back view, rim-lit) */}
      <Footballer x={140} footY={103.5} pose="back" kit={primary} trim={secondary} extra={2} who={cast[0]} />
      <rect x={133} y={86} width={1} height={10} fill="#fef9c3" opacity={0.55} />
      <rect x={146} y={86} width={1} height={10} fill="#fef9c3" opacity={0.55} />
      {/* Floor sheen */}
      <rect x={60} y={108} width={20} height={1} fill="#334155" opacity={0.6} />
      <rect x={200} y={108} width={20} height={1} fill="#334155" opacity={0.6} />
    </g>
  );
}

/** a match kit in the words a figure here understands */
const worn = ({ primary, secondary, shorts }: MatchKit) => ({ kit: primary, trim: secondary, shorts });

function SceneTitleClash({ uid, primary, secondary, rival, kits, dry, mgr }: SceneCtx) {
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 14, c: '#04070d' },
          { y: 14, h: 14, c: '#070c16' },
          { y: 28, h: 14, c: '#0b1220' },
        ]}
      />
      {/* Heavy clouds, or a clear night */}
      {dry ? (
        <Stars seed="tc-stars" n={20} yMax={30} colors={['#cbd5e1', '#94a3b8', '#fde68a']} />
      ) : (
        [[10, 6, 60], [96, 3, 70], [190, 8, 80]].map(([cx, cy, cw]) => (
          <g key={cx}>
            <rect x={cx} y={cy} width={cw} height={5} fill="#111a2a" />
            <rect x={cx + 6} y={cy - 2} width={cw - 16} height={2} fill="#152033" />
          </g>
        ))
      )}
      {/* Scoreboard (text-free) */}
      <rect x={120} y={18} width={40} height={14} fill={O} />
      <rect x={121} y={19} width={38} height={12} fill="#0b1220" />
      <rect x={124} y={22} width={10} height={6} fill={kits.ours.primary} />
      <rect x={146} y={22} width={10} height={6} fill={kits.theirs.primary} />
      <rect x={138} y={23} width={4} height={1} fill="#fbbf24" />
      <rect x={138} y={26} width={4} height={1} fill="#fbbf24" />
      <rect x={139} y={32} width={2} height={10} fill="#1e293b" />
      {/* Stands */}
      <rect x={0} y={40} width={280} height={24} fill="#0f1626" />
      <Crowd
        seed={`tc-crowd-${uid}`}
        x={0}
        y={42}
        w={280}
        h={20}
        colors={[primary, '#94a3b8', rival, secondary, '#475569']}
        density={0.5}
        flashes={10}
      />
      <rect x={0} y={62} width={280} height={2} fill="#0a0f1a" />
      {/* Floodlights and their beams */}
      <Beam points="20,14 30,14 92,112 0,112" color="#cbd5e1" opacity={0.09} />
      <Beam points="250,14 260,14 280,112 188,112" color="#cbd5e1" opacity={0.09} />
      <Floodlight x={18} y={10} h={30} />
      <Floodlight x={250} y={10} h={30} />
      <Floodlight x={84} y={22} h={18} />
      <Floodlight x={186} y={22} h={18} />
      <Pitch y={64} a="#0c3626" b="#0f402d" />
      {!dry && (
        <g opacity={0.5}>
          {[[30, 84, 26], [200, 92, 30], [110, 106, 22], [236, 108, 18]].map(([px, py, pw]) => (
            <g key={px}>
              <rect x={px} y={py} width={pw} height={2} fill="#1c3f52" />
              <rect x={px + 4} y={py} width={pw - 10} height={1} fill="#64748b" />
            </g>
          ))}
        </g>
      )}
      <rect x={22} y={66} width={2} height={46} fill="#cbd5e1" opacity={0.06} />
      <rect x={254} y={66} width={2} height={46} fill="#cbd5e1" opacity={0.06} />
      {/* Technical area */}
      <rect x={24} y={96} width={44} height={1} fill="#e2e8f0" opacity={0.45} />
      <rect x={24} y={96} width={1} height={16} fill="#e2e8f0" opacity={0.45} />
      <rect x={67} y={96} width={1} height={16} fill="#e2e8f0" opacity={0.45} />
      <rect x={20} y={88} width={52} height={8} fill="#1e293b" />
      <rect x={20} y={86} width={52} height={2} fill="#334155" />
      {/* Six-pointer duel */}
      <Shadow x={146} y={104} w={16} opacity={0.5} />
      <Shadow x={166} y={104} w={16} opacity={0.5} />
      <Footballer x={152} footY={105.5} pose="run" {...worn(kits.ours)} extra={0} flip />
      <Footballer x={172} footY={105.5} pose="run" {...worn(kits.theirs)} extra={3} />
      <Ball x={160} y={101} />
      {/* Manager on the touchline */}
      <Shadow x={38} y={110} w={16} opacity={0.5} />
      <ManagerFigure {...mgr} x={46} footY={110} scale={0.5} shadow={false} />
      {!dry && <Rain seed={`tc-rain-a-${uid}`} n={70} />}
      {!dry && <Rain seed={`tc-rain-b-${uid}`} n={50} opacity={0.22} cls="dynEpi-rain2" />}
      {!dry && [[60, 112], [130, 114], [210, 113], [176, 110]].map(([sx, sy], i) => (
        <g key={i} className={`dynEpi-tw${(i % 3) + 1}`}>
          <rect x={sx} y={sy} width={1} height={1} fill="#bfdbfe" />
          <rect x={sx - 2} y={sy + 1} width={1} height={1} fill="#bfdbfe" />
          <rect x={sx + 2} y={sy + 1} width={1} height={1} fill="#bfdbfe" />
        </g>
      ))}
    </g>
  );
}

function SceneRivalBetrayal({ uid, primary, secondary, rival, rivalTrim, kits, mgr, cast }: SceneCtx) {
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 14, c: '#07080f' },
          { y: 14, h: 12, c: '#0f0b16' },
          { y: 26, h: 10, c: '#1c0f1a' },
          { y: 36, h: 8, c: '#2a1218' },
        ]}
      />
      <Stars seed="rb-stars" n={10} yMax={20} colors={['#94a3b8', '#fda4af']} />
      {/* Split stadium */}
      <rect x={0} y={34} width={140} height={32} fill="#0f1626" />
      <rect x={140} y={34} width={140} height={32} fill="#1a0f16" />
      <Crowd seed={`rb-l-${uid}`} x={0} y={38} w={136} h={24} colors={[primary, secondary, primary, '#94a3b8']} density={0.58} flashes={4} />
      <Crowd seed={`rb-r-${uid}`} x={144} y={38} w={136} h={24} colors={[rival, rivalTrim, rival, '#64748b']} density={0.58} flashes={4} />
      <rect x={136} y={34} width={8} height={32} fill="#05070c" />
      <rect x={139} y={34} width={2} height={32} fill="#ef4444" opacity={0.55} />
      <Banner x={30} y={36} w={40} h={5} primary={primary} secondary={secondary} />
      <Banner x={210} y={36} w={40} h={5} primary={rival} secondary={rivalTrim} />
      <rect x={0} y={32} width={280} height={2} fill="#1f2937" />
      {/* Dual spotlights */}
      <Beam points="0,0 26,0 120,108 74,110" color="#fde68a" opacity={0.1} />
      <Beam points="254,0 280,0 210,110 160,108" color="#f87171" opacity={0.11} />
      <Pitch y={66} a="#0b2f21" b="#0d3626" />
      <rect x={139} y={68} width={2} height={50} fill="#f8fafc" opacity={0.55} />
      <rect x={0} y={66} width={280} height={8} fill="#020617" opacity={0.3} />
      {/* Former player now in rival colors, facing the manager */}
      <polygon points="168,106 186,106 214,114 196,114" fill="#020617" opacity={0.4} />
      <polygon points="96,106 112,106 82,114 64,114" fill="#020617" opacity={0.4} />
      <Shadow x={96} y={104} w={16} opacity={0.55} />
      <ManagerFigure {...mgr} x={104} footY={104} scale={0.5} shadow={false} />
      <Shadow x={168} y={104} w={16} opacity={0.55} />
      <Footballer x={176} footY={105.5} pose="stand" {...worn(kits.theirs)} extra={1} flip who={cast[0]} />
      <rect x={170} y={84} width={1} height={12} fill="#fca5a5" opacity={0.45} />
      <Ball x={139} y={103} />
      <Embers seed={`rb-ash-${uid}`} n={12} x0={110} x1={170} y0={60} y1={96} colors={['#ef4444', '#f97316', '#fca5a5']} />
    </g>
  );
}

function SceneCupNight({ uid, primary, secondary, mgr, trophies }: SceneCtx) {
  const cupVariant: PixelTrophyVariant = trophies[0] ?? 'fa_cup';
  const penDots = ['#22c55e', '#22c55e', '#ef4444', '#22c55e', '#22c55e'];
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 16, c: '#050913' },
          { y: 16, h: 14, c: '#09101f' },
          { y: 30, h: 12, c: '#0e172b' },
        ]}
      />
      <Stars seed="cn-stars" n={14} yMax={24} />
      {/* Crescent moon */}
      <rect x={22} y={7} width={3} height={1} fill="#fef3c7" />
      <rect x={21} y={8} width={2} height={4} fill="#fef3c7" />
      <rect x={22} y={12} width={3} height={1} fill="#fde68a" />
      {/* Shootout board (text-free) */}
      <rect x={112} y={12} width={56} height={12} fill={O} />
      <rect x={113} y={13} width={54} height={10} fill="#0b1220" />
      {penDots.map((c, i) => (
        <rect key={i} x={118 + i * 10} y={16} width={4} height={4} fill={c} />
      ))}
      <rect x={139} y={24} width={2} height={16} fill="#1e293b" />
      <rect x={0} y={40} width={280} height={26} fill="#101a2c" />
      <Crowd seed={`cn-crowd-${uid}`} x={0} y={42} w={280} h={22} colors={[primary, secondary, '#fef08a', primary, '#cbd5e1']} density={0.62} flashes={14} />
      {[18, 70, 190, 242].map((bx, i) => (
        <Banner key={bx} x={bx} y={44 + (i % 2) * 4} w={22} h={6} primary={i % 2 ? secondary : primary} secondary={i % 2 ? primary : secondary} />
      ))}
      <Beam points="132,0 148,0 136,106 78,106" color="#fef9c3" opacity={0.12} />
      <Pitch y={66} a="#0e3b29" b="#114430" />
      {/* Goal & net with ball in the corner */}
      <rect x={214} y={60} width={50} height={2} fill="#f8fafc" />
      <rect x={214} y={60} width={2} height={34} fill="#f8fafc" />
      <rect x={262} y={60} width={2} height={34} fill="#f8fafc" />
      <g opacity={0.28}>
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={`v-${i}`} x={218 + i * 4} y={62} width={1} height={32} fill="#cbd5e1" />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={`h-${i}`} x={216} y={66 + i * 4} width={46} height={1} fill="#cbd5e1" />
        ))}
      </g>
      <Ball x={254} y={89} />
      <rect x={196} y={102} width={3} height={1} fill="#f8fafc" opacity={0.8} />
      {/* Captain and a teammate with the cup between them */}
      <Shadow x={88} y={104} w={14} opacity={0.55} />
      <Shadow x={124} y={104} w={14} opacity={0.55} />
      <Footballer x={154.5} footY={105} pose="arms_up" kit={primary} trim={secondary} extra={4} />
      <Trophy variant={cupVariant} cx={113} base={88} />
      <Footballer x={96.5} footY={105.5} pose="lift" kit={primary} trim={secondary} extra={0} />
      <Footballer x={129.5} footY={105.5} pose="lift" kit={primary} trim={secondary} extra={3} />
      <rect x={105} y={59} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      {/* Manager celebrating */}
      <Shadow x={40} y={108} w={16} opacity={0.5} />
      <ManagerFigure {...mgr} x={48} footY={108} scale={0.5} shadow={false} />
      <Confetti seed={`cn-cf-${uid}`} n={34} x0={20} x1={200} y0={26} y1={96} colors={['#fde047', primary, '#ffffff', secondary]} />
    </g>
  );
}

function SceneRebuildWinter({ uid, primary, secondary, mgr, cast }: SceneCtx) {
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 12, c: '#1e1b3a' },
          { y: 12, h: 10, c: '#3a2a52' },
          { y: 22, h: 9, c: '#6b3a5a' },
          { y: 31, h: 8, c: '#b0564f' },
          { y: 39, h: 8, c: '#df8a4e' },
        ]}
      />
      {/* Setting sun over the stand */}
      <rect x={204} y={34} width={22} height={8} fill="#fcd34d" />
      <rect x={207} y={31} width={16} height={3} fill="#fde68a" />
      <rect x={211} y={29} width={8} height={2} fill="#fef3c7" />
      <rect x={204} y={37} width={22} height={1} fill="#df8a4e" />
      {/* Snow-capped stand with applauding crowd */}
      <rect x={0} y={42} width={280} height={24} fill="#1c1626" />
      <rect x={0} y={40} width={280} height={2} fill="#e2e8f0" />
      <rect x={0} y={42} width={280} height={1} fill="#94a3b8" />
      <Crowd seed={`rw-crowd-${uid}`} x={0} y={45} w={280} h={18} colors={[primary, secondary, '#fde68a', primary, '#f8fafc']} density={0.55} flashes={10} />
      <rect x={0} y={63} width={280} height={3} fill="#0f0c18" />
      <Floodlight x={14} y={14} h={26} />
      <Floodlight x={256} y={14} h={26} on={false} />
      {/* Snowy pitch */}
      <Pitch y={66} a="#16452f" b="#1a4f36" />
      <rect x={0} y={66} width={280} height={3} fill="#e2e8f0" opacity={0.8} />
      {[[12, 72, 30], [70, 78, 18], [210, 74, 34], [248, 86, 22], [26, 104, 24]].map(([sx, sy, sw]) => (
        <rect key={sx} x={sx} y={sy} width={sw} height={2} fill="#f1f5f9" opacity={0.55} />
      ))}
      {/* Long sunset shadows */}
      {[88, 102, 116, 166, 180, 194].map((gx) => (
        <rect key={gx} x={gx - 20} y={103} width={18} height={1} fill="#020617" opacity={0.28} />
      ))}
      {/* Guard of honor */}
      {[88, 102, 116].map((gx, i) => (
        <Footballer key={gx} x={gx} footY={103} pose="stand" kit={primary} trim={secondary} extra={i + 1} />
      ))}
      {[166, 180, 194].map((gx, i) => (
        <Footballer key={gx} x={gx} footY={103} pose="stand" kit={primary} trim={secondary} extra={i + 4} flip />
      ))}
      {/* Departing veteran waving farewell */}
      <Shadow x={134} y={103} w={16} opacity={0.5} />
      <Footballer x={141} footY={104.5} pose="arms_up" kit={primary} trim={secondary} extra={0} veteran who={cast[0]} />
      {/* Footprints */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={142 + i * 4} y={108 + (i % 2)} width={2} height={1} fill="#cbd5e1" opacity={0.5} />
      ))}
      <Shadow x={54} y={104} w={16} opacity={0.5} />
      <ManagerFigure {...mgr} x={62} footY={104} scale={0.5} shadow={false} />
      <Snow seed={`rw-snow-a-${uid}`} n={60} />
      <Snow seed={`rw-snow-b-${uid}`} n={40} cls="dynEpi-snow2" />
    </g>
  );
}

function SceneUclSummit({ uid, primary, secondary, mgr }: SceneCtx) {
  const haloId = `dynEpi-halo-${uid}`;
  const ring = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.round(140 + Math.cos(a) * 46), y: Math.round(40 + Math.sin(a) * 26) };
  });
  return (
    <g>
      <defs>
        <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.32" />
          <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0" />
        </radialGradient>
      </defs>
      <Sky
        bands={[
          { y: 0, h: 16, c: '#03050c' },
          { y: 16, h: 16, c: '#060a18' },
          { y: 32, h: 14, c: '#0a1228' },
          { y: 46, h: 10, c: '#0f1a36' },
        ]}
      />
      <Stars seed="ucl-stars" n={46} yMax={50} colors={['#e2e8f0', '#bae6fd', '#fde68a', '#ffffff']} />
      <g shapeRendering="auto">
        <circle cx={140} cy={44} r={46} fill={`url(#${haloId})`} />
      </g>
      {/* Starball ring */}
      {ring.map((p, i) => (
        <g key={i} className={`dynEpi-tw${(i % 3) + 1}`}>
          <rect x={p.x} y={p.y - 2} width={1} height={5} fill="#e2e8f0" />
          <rect x={p.x - 2} y={p.y} width={5} height={1} fill="#e2e8f0" />
          <rect x={p.x} y={p.y} width={1} height={1} fill="#ffffff" />
        </g>
      ))}
      {/* Stadium bowl full of flashes */}
      <rect x={0} y={56} width={280} height={14} fill="#0c1426" />
      <Crowd seed={`ucl-crowd-${uid}`} x={0} y={57} w={280} h={12} colors={['#1e3a8a', '#38bdf8', primary, '#e2e8f0']} density={0.5} flashes={18} />
      {/* Converging spotlights */}
      <Beam points="0,20 10,20 132,96 112,96" color="#e0f2fe" opacity={0.1} />
      <Beam points="270,20 280,20 168,96 148,96" color="#e0f2fe" opacity={0.1} />
      <Beam points="60,0 76,0 136,96 120,96" color="#fde68a" opacity={0.08} />
      <Beam points="204,0 220,0 160,96 144,96" color="#fde68a" opacity={0.08} />
      <Pitch y={70} a="#0c3a2a" b="#0f4331" />
      {/* Ceremony stage */}
      <rect x={92} y={98} width={96} height={10} fill="#1e293b" />
      <rect x={92} y={98} width={96} height={1} fill="#cbd5e1" />
      <rect x={98} y={101} width={84} height={3} fill="#0f172a" />
      <rect x={98} y={101} width={84} height={1} fill="#38bdf8" opacity={0.6} />
      {/* Big-ear lift */}
      <Footballer x={100.5} footY={99} pose="arms_up" kit={primary} trim={secondary} extra={1} />
      <Footballer x={179.5} footY={99} pose="arms_up" kit={primary} trim={secondary} extra={2} />
      <Trophy variant="ucl" cx={140} base={83} />
      <Footballer x={124} footY={100.5} pose="lift" kit={primary} trim={secondary} extra={0} />
      <Footballer x={156.5} footY={100.5} pose="lift" kit={primary} trim={secondary} extra={3} />
      <rect x={131} y={55} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      <rect x={150} y={53} width={1} height={1} fill="#ffffff" className="dynEpi-tw2" />
      <ManagerFigure {...mgr} x={69} footY={107} scale={0.5} shadow={false} />
      <Confetti seed={`ucl-cf-${uid}`} n={30} x0={60} x1={220} y0={20} y1={90} colors={['#e2e8f0', '#38bdf8', '#fde68a', '#ffffff']} />
    </g>
  );
}

function SceneParade({ uid, primary, secondary, mgr, trophies }: SceneCtx) {
  const rnd = lcg('parade-city');
  const buildings = Array.from({ length: 18 }, (_, i) => ({
    x: i * 16 - 2,
    w: 12 + Math.floor(rnd() * 6),
    h: 18 + Math.floor(rnd() * 30),
    c: i % 2 ? '#0c1322' : '#101a2c',
  }));
  const deckTrophies = (trophies.length > 0 ? trophies : (['league'] as PixelTrophyVariant[])).slice(0, 5);
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 18, c: '#050812' },
          { y: 18, h: 18, c: '#0a1020' },
          { y: 36, h: 20, c: '#121a30' },
        ]}
      />
      <Stars seed="pp-stars" n={10} yMax={20} />
      <Firework cx={46} cy={18} r={10} color="#fde047" cls="dynEpi-burst1" />
      <Firework cx={142} cy={12} r={12} color={primary} cls="dynEpi-burst2" />
      <Firework cx={226} cy={20} r={10} color="#f8fafc" cls="dynEpi-burst3" />
      <Firework cx={96} cy={28} r={7} color={secondary} cls="dynEpi-burst3" />
      <Firework cx={190} cy={30} r={7} color="#fb7185" cls="dynEpi-burst1" />
      {/* Skyline */}
      {buildings.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={76 - b.h} width={b.w} height={b.h} fill={b.c} />
          {Array.from({ length: Math.floor(b.h / 5) }, (_, r) =>
            Array.from({ length: Math.floor(b.w / 4) }, (_, c) =>
              (r * 7 + c * 3 + i) % 3 === 0 ? (
                <rect key={`${r}-${c}`} x={b.x + 2 + c * 4} y={76 - b.h + 3 + r * 5} width={1} height={2} fill="#fcd34d" opacity={0.6} />
              ) : null,
            ),
          )}
        </g>
      ))}
      {/* Spire */}
      <rect x={250} y={18} width={2} height={20} fill="#0c1322" />
      <rect x={246} y={38} width={10} height={38} fill="#0c1322" />
      <rect x={250} y={44} width={2} height={3} fill="#fcd34d" opacity={0.7} />
      {/* Street & crowds */}
      <rect x={0} y={76} width={280} height={42} fill="#151a25" />
      <rect x={0} y={76} width={280} height={8} fill="#1b2130" />
      <Crowd seed={`pp-crowd-a-${uid}`} x={0} y={76} w={280} h={8} colors={[primary, secondary, '#fde68a', '#e2e8f0']} density={0.75} flashes={10} />
      <rect x={0} y={104} width={280} height={14} fill="#1b2130" />
      <Crowd seed={`pp-crowd-b-${uid}`} x={0} y={106} w={280} h={10} colors={[primary, secondary, '#fde68a', primary]} density={0.75} flashes={8} />
      {[0, 40, 80, 120, 160, 200, 240].map((lx) => (
        <rect key={lx} x={lx + 6} y={98} width={14} height={1} fill="#e2e8f0" opacity={0.35} />
      ))}
      {/* Flares */}
      {[24, 252].map((fx) => (
        <g key={fx}>
          <g className="dynEpi-fire">
            <rect x={fx} y={68} width={3} height={8} fill="#ef4444" opacity={0.8} />
            <rect x={fx + 1} y={64} width={2} height={5} fill="#fb923c" opacity={0.75} />
          </g>
          <rect x={fx - 4} y={58} width={10} height={6} fill="#fca5a5" opacity={0.12} />
        </g>
      ))}
      {/* Open-top bus */}
      <rect x={66} y={100} width={150} height={3} fill="#020617" opacity={0.5} />
      <rect x={66} y={72} width={150} height={28} fill={O} />
      <rect x={67} y={73} width={148} height={26} fill={primary} />
      <rect x={67} y={86} width={148} height={3} fill={secondary} />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={76 + i * 15} y={77} width={11} height={7} fill="#0f172a" opacity={0.7} />
      ))}
      <rect x={67} y={73} width={148} height={1} fill="#ffffff" opacity={0.3} />
      <rect x={66} y={70} width={150} height={2} fill="#cbd5e1" />
      {[70, 100, 130, 160, 190, 212].map((px) => (
        <rect key={px} x={px} y={66} width={1} height={4} fill="#cbd5e1" />
      ))}
      <rect x={66} y={66} width={150} height={1} fill="#cbd5e1" />
      {[84, 186].map((wx) => (
        <g key={wx}>
          <rect x={wx} y={96} width={12} height={7} fill={O} />
          <rect x={wx + 3} y={98} width={6} height={3} fill="#475569" />
        </g>
      ))}
      <rect x={212} y={88} width={3} height={3} fill="#fef08a" />
      {/* Players & trophies on the top deck */}
      {deckTrophies.map((v, i) => (
        <Trophy key={`${v}-${i}`} variant={v} cx={[80, 108, 136, 164, 192][i] + 5} base={51} s={0.5} />
      ))}
      {[80, 108, 136, 164, 192].map((px, i) => (
        <Footballer key={px} x={px - 4.5} footY={69} pose={i < deckTrophies.length ? 'lift' : 'arms_up'} kit={primary} trim={secondary} extra={i} />
      ))}
      <ManagerFigure {...mgr} x={208} footY={67} scale={0.5} shadow={false} />
      <Confetti seed={`pp-cf-${uid}`} n={40} x0={10} x1={270} y0={30} y1={100} colors={['#fde047', primary, '#ffffff', secondary, '#fb7185']} />
    </g>
  );
}

function SceneTrophyHall({ uid, primary, secondary, mgr, trophies }: SceneCtx) {
  const list = trophies.slice(0, 10);
  const front = list.slice(0, Math.min(list.length, 6));
  const back = list.slice(front.length);
  const frontSlots = front.map((_, i) => {
    const span = 240;
    const step = front.length > 1 ? span / (front.length - 1) : 0;
    return Math.round((front.length > 1 ? 20 + i * step : 140) - 9);
  });
  const backSlots = back.map((_, i) => Math.round(74 + i * (132 / Math.max(1, back.length - 1 || 1))));
  return (
    <g>
      <rect x={0} y={0} width={280} height={118} fill="#140f09" />
      <Sky
        bands={[
          { y: 0, h: 10, c: '#0f0b07' },
          { y: 10, h: 22, c: '#1a130b' },
          { y: 32, h: 26, c: '#23190d' },
          { y: 58, h: 20, c: '#2c2010' },
        ]}
      />
      {/* Arches & pillars */}
      {[10, 80, 150, 220].map((ax) => (
        <g key={ax}>
          <rect x={ax} y={20} width={50} height={58} fill="#1b140b" />
          <rect x={ax + 4} y={18} width={42} height={2} fill="#1b140b" />
          <rect x={ax + 10} y={16} width={30} height={2} fill="#1b140b" />
          <rect x={ax} y={20} width={50} height={1} fill="#b45309" opacity={0.5} />
          <rect x={ax + 10} y={16} width={30} height={1} fill="#f59e0b" opacity={0.6} />
        </g>
      ))}
      {[4, 66, 136, 206, 274].map((px) => (
        <g key={px}>
          <rect x={px} y={10} width={6} height={68} fill="#3a2a14" />
          <rect x={px} y={10} width={2} height={68} fill="#5b4220" />
          <rect x={px - 1} y={10} width={8} height={2} fill="#b45309" />
        </g>
      ))}
      <rect x={0} y={8} width={280} height={2} fill="#f59e0b" opacity={0.7} />
      {/* Hanging club banner with crest */}
      <rect x={124} y={10} width={32} height={30} fill={O} />
      <rect x={125} y={10} width={30} height={29} fill={primary} />
      <rect x={125} y={34} width={30} height={2} fill={secondary} />
      <Crest x={134} y={14} primary={primary} secondary={secondary} s={1} />
      <rect x={125} y={39} width={6} height={3} fill={primary} />
      <rect x={149} y={39} width={6} height={3} fill={primary} />
      {/* Ceiling spot cones */}
      {frontSlots.map((sx, i) => (
        <Beam key={`fb-${i}`} points={`${sx + 7},0 ${sx + 11},0 ${sx + 20},92 ${sx - 2},92`} color="#fde68a" opacity={0.08} />
      ))}
      {/* Marble floor */}
      <rect x={0} y={78} width={280} height={40} fill="#211810" />
      {Array.from({ length: 14 }, (_, c) =>
        Array.from({ length: 4 }, (_, r) =>
          (c + r) % 2 === 0 ? (
            <rect key={`${c}-${r}`} x={c * 20} y={80 + r * 10} width={20} height={10} fill="#2b2015" />
          ) : null,
        ),
      )}
      <rect x={0} y={78} width={280} height={2} fill="#b45309" opacity={0.6} />
      {/* Red carpet runner */}
      <polygon points="126,80 154,80 176,118 104,118" fill="#7f1d1d" />
      <polygon points="128,80 152,80 172,118 108,118" fill="#991b1b" />
      {/* Back row (smaller, on wall shelf) */}
      {back.length > 0 && <rect x={66} y={70} width={150} height={3} fill="#3a2a14" />}
      {back.map((v, i) => (
        <Trophy key={`b-${i}`} variant={v} cx={backSlots[i]} base={70} s={0.5} />
      ))}
      {/* Front plinths with glass cases */}
      {front.map((v, i) => {
        const sx = frontSlots[i];
        return (
          <g key={`f-${i}`}>
            <rect x={sx - 1} y={104} width={20} height={3} fill="#020617" opacity={0.45} />
            <rect x={sx} y={90} width={18} height={14} fill="#2b2113" />
            <rect x={sx} y={90} width={4} height={14} fill="#3d2f19" />
            <rect x={sx - 1} y={88} width={20} height={2} fill="#d97706" />
            <rect x={sx} y={88} width={18} height={1} fill="#fde68a" />
            <rect x={sx + 1} y={68} width={16} height={20} fill="#e2e8f0" opacity={0.06} />
            <rect x={sx + 1} y={68} width={1} height={20} fill="#e2e8f0" opacity={0.25} />
            <rect x={sx + 1} y={68} width={16} height={1} fill="#e2e8f0" opacity={0.25} />
            <Trophy variant={v} cx={sx + 9} base={88} s={0.5} />
            <rect x={sx + 6} y={73} width={1} height={1} fill="#ffffff" className={`dynEpi-tw${(i % 3) + 1}`} />
            <rect x={sx + 5} y={96} width={8} height={2} fill="#fbbf24" opacity={0.7} />
          </g>
        );
      })}
      {front.length === 0 && (
        <g>
          <rect x={130} y={90} width={20} height={14} fill="#2b2113" />
          <rect x={129} y={88} width={22} height={2} fill="#d97706" />
        </g>
      )}
      {/* beside the middle case, so the cup in it stays in view */}
      <Shadow x={159} y={112} w={14} opacity={0.5} />
      <ManagerFigure {...mgr} x={166} footY={112} scale={0.5} shadow={false} />
      <Embers seed={`th-dust-${uid}`} n={14} x0={10} x1={270} y0={20} y1={80} colors={['#fde68a', '#fbbf24', '#fef3c7']} />
    </g>
  );
}

function SceneBittersweet({ primary, secondary, mgr }: SceneCtx) {
  const sun: { y: number; w: number }[] = [
    { y: 22, w: 10 }, { y: 23, w: 16 }, { y: 24, w: 20 }, { y: 25, w: 22 }, { y: 26, w: 24 },
    { y: 27, w: 26 }, { y: 28, w: 26 }, { y: 29, w: 28 }, { y: 30, w: 28 }, { y: 31, w: 28 },
    { y: 32, w: 28 }, { y: 33, w: 28 }, { y: 34, w: 26 }, { y: 35, w: 26 },
  ];
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 9, c: '#2a1838' },
          { y: 9, h: 8, c: '#4c1d3d' },
          { y: 17, h: 7, c: '#7f2f3c' },
          { y: 24, h: 6, c: '#b9502f' },
          { y: 30, h: 6, c: '#e3803a' },
          { y: 36, h: 6, c: '#f3ad4c' },
        ]}
      />
      {sun.map((r) => (
        <rect key={r.y} x={168 - r.w / 2} y={r.y} width={r.w} height={1} fill={r.y < 26 ? '#fef3c7' : '#fcd34d'} />
      ))}
      {[28, 31, 34].map((sy) => (
        <rect key={sy} x={152} y={sy} width={32} height={1} fill="#e3803a" opacity={0.8} />
      ))}
      {[[44, 14], [52, 18], [230, 10]].map(([bx, by]) => (
        <g key={bx} fill="#2a1424">
          <rect x={bx} y={by} width={2} height={1} />
          <rect x={bx + 2} y={by + 1} width={1} height={1} />
          <rect x={bx + 3} y={by} width={2} height={1} />
        </g>
      ))}
      {/* Empty stand in silhouette */}
      <rect x={0} y={36} width={280} height={42} fill="#1a1020" />
      <rect x={0} y={34} width={280} height={2} fill="#2a1a2c" />
      <rect x={0} y={33} width={280} height={1} fill="#f3ad4c" opacity={0.5} />
      {Array.from({ length: 12 }, (_, r) => (
        <g key={r}>
          <rect x={0} y={39 + r * 3} width={280} height={1} fill="#24172a" />
          {Array.from({ length: 70 }, (_, c) => (
            <rect key={c} x={c * 4 + (r % 2) * 2} y={40 + r * 3} width={2} height={1} fill={primary} opacity={0.18 + (r / 12) * 0.12} />
          ))}
        </g>
      ))}
      {/* Rim light on stand edge */}
      <rect x={0} y={36} width={280} height={1} fill="#f59e0b" opacity={0.35} />
      {/* Lonely scarf left on a seat */}
      <rect x={94} y={66} width={10} height={2} fill={primary} />
      <rect x={96} y={66} width={2} height={2} fill={secondary} />
      <rect x={100} y={66} width={2} height={2} fill={secondary} />
      <rect x={103} y={68} width={2} height={4} fill={primary} />
      <rect x={0} y={76} width={280} height={2} fill="#0f0a14" />
      <Floodlight x={16} y={8} h={26} on={false} />
      <Floodlight x={254} y={8} h={26} on={false} />
      <Pitch y={78} a="#11301f" b="#143825" line={false} />
      <rect x={0} y={80} width={280} height={1} fill="#fde68a" opacity={0.25} />
      <rect x={0} y={78} width={280} height={40} fill="#2a1020" opacity={0.25} />
      {/* Long shadow toward the camera */}
      <polygon points="134,100 150,100 162,118 122,118" fill="#020617" opacity={0.5} />
      {/* Manager, back to camera, facing the empty stand */}
      <g opacity={0.55}>
        {[140, 141].map((rx) => (
          <ManagerFigure key={rx} {...mgr} x={rx} footY={99.5} facing="back" scale={0.5} shadow={false} tint={() => '#f59e0b'} />
        ))}
      </g>
      <ManagerFigure {...mgr} x={140.5} footY={100} facing="back" scale={0.5} shadow={false} />
    </g>
  );
}

function SceneMonument({ uid, primary, secondary, mgr, seasonCounts }: SceneCtx) {
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 12, c: '#0f1a2e' },
          { y: 12, h: 10, c: '#1b2a46' },
          { y: 22, h: 8, c: '#2f3f60' },
          { y: 30, h: 8, c: '#544f6e' },
        ]}
      />
      {[[20, 8, 36], [190, 5, 44]].map(([cx, cy, cw]) => (
        <g key={cx}>
          <rect x={cx} y={cy} width={cw} height={3} fill="#3b4a6b" opacity={0.7} />
          <rect x={cx + 6} y={cy - 1} width={cw - 14} height={1} fill="#64748b" opacity={0.5} />
        </g>
      ))}
      {/* Stadium facade */}
      <rect x={0} y={24} width={280} height={52} fill="#1a2232" />
      <rect x={0} y={22} width={280} height={2} fill="#334155" />
      <rect x={0} y={24} width={280} height={2} fill={primary} opacity={0.7} />
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i}>
          <rect x={6 + i * 28} y={32} width={18} height={40} fill="#121927" />
          <rect x={8 + i * 28} y={30} width={14} height={2} fill="#121927" />
          <rect x={10 + i * 28} y={36} width={10} height={6} fill="#fcd34d" opacity={0.22} />
          <rect x={24 + i * 28} y={28} width={4} height={48} fill="#243047" />
        </g>
      ))}
      {[34, 90, 174, 230].map((bx, i) => (
        <g key={bx}>
          <rect x={bx} y={28} width={8} height={22} fill={i % 2 ? secondary : primary} />
          <rect x={bx} y={48} width={8} height={2} fill={i % 2 ? primary : secondary} />
          <rect x={bx + 2} y={50} width={4} height={2} fill={i % 2 ? secondary : primary} />
        </g>
      ))}
      <Floodlight x={12} y={6} h={16} />
      <Floodlight x={258} y={6} h={16} />
      {/* Plaza paving */}
      <rect x={0} y={76} width={280} height={42} fill="#2a2f3a" />
      {Array.from({ length: 5 }, (_, r) => (
        <rect key={`r-${r}`} x={0} y={78 + r * 8} width={280} height={1} fill="#353b48" />
      ))}
      {Array.from({ length: 15 }, (_, c) => (
        <rect key={`c-${c}`} x={c * 20 + ((c % 2) * 6)} y={76} width={1} height={42} fill="#232833" />
      ))}
      {/* Lamp posts */}
      {[40, 236].map((lx) => (
        <g key={lx}>
          <rect x={lx} y={70} width={2} height={34} fill="#1e293b" />
          <rect x={lx - 2} y={66} width={6} height={4} fill="#334155" />
          <rect x={lx - 1} y={67} width={4} height={2} fill="#fde68a" className="dynEpi-tw3" />
          <rect x={lx - 6} y={62} width={14} height={10} fill="#fde68a" opacity={0.06} />
        </g>
      ))}
      {/* Monument pedestal */}
      <rect x={100} y={104} width={80} height={6} fill="#3f4652" />
      <rect x={100} y={104} width={80} height={1} fill="#6b7280" />
      <rect x={108} y={98} width={64} height={6} fill="#4b5563" />
      <rect x={108} y={98} width={64} height={1} fill="#9ca3af" />
      <rect x={118} y={66} width={44} height={32} fill="#5b6370" />
      <rect x={118} y={66} width={8} height={32} fill="#6b7380" />
      <rect x={116} y={64} width={48} height={3} fill="#9ca3af" />
      <Crest x={134} y={69} primary={primary} secondary={secondary} s={1} />
      {/* 3-season plaques with gold trophy pips */}
      {[0, 1, 2].map((i) => {
        const px = 122 + i * 13;
        const n = Math.min(3, seasonCounts[i] ?? 0);
        return (
          <g key={i}>
            <rect x={px} y={84} width={11} height={10} fill="#374151" />
            <rect x={px} y={84} width={11} height={1} fill="#d97706" />
            <rect x={px + 4} y={86} width={3} height={2} fill="#9ca3af" opacity={0.7} />
            {Array.from({ length: 3 }, (_, k) => (
              <rect key={k} x={px + 2 + k * 3} y={90} width={2} height={2} fill={k < n ? '#fbbf24' : '#1f2937'} />
            ))}
          </g>
        );
      })}
      {/* Bronze statue of the manager */}
      <ManagerFigure {...mgr} x={140} footY={65} tint={toBronze} shadow={false} />
      <rect x={130} y={14} width={1} height={1} fill="#fde68a" className="dynEpi-tw2" />
      {/* Flowers & wreaths */}
      {[104, 112, 166, 174].map((fx, i) => (
        <g key={fx}>
          <rect x={fx} y={102} width={3} height={2} fill={i % 2 ? '#fbbf24' : '#ef4444'} />
          <rect x={fx + 1} y={101} width={1} height={1} fill="#22c55e" />
        </g>
      ))}
      {/* Visiting fans with scarves */}
      {[62, 76, 200, 214].map((fx, i) => (
        <Footballer key={fx} x={fx + 4.5} footY={109} pose={i % 2 ? 'stand' : 'back'} kit="#334155" trim={primary} shorts="#1e293b" extra={i} flip={fx > 140} />
      ))}
      <Confetti seed={`mn-petal-${uid}`} n={10} x0={96} x1={184} y0={40} y1={100} colors={['#fde68a', '#fca5a5']} />
    </g>
  );
}

/** Ten rows high, six columns wide: the figures of the LED clock */
const LED_DIGITS = {
  0: [[0, 0, 6, 1], [0, 1, 1, 8], [5, 1, 1, 8], [0, 9, 6, 1]],
  1: [[1, 1, 1, 1], [2, 0, 1, 9], [0, 9, 5, 1]],
  2: [[0, 0, 6, 1], [5, 1, 1, 3], [0, 4, 6, 1], [0, 5, 1, 4], [0, 9, 6, 1]],
  5: [[0, 0, 6, 1], [0, 1, 1, 3], [0, 4, 6, 1], [5, 5, 1, 4], [0, 9, 6, 1]],
} as const;

/** 13. 85'+ 극장골 폭발의 밤: 야간 코너 플래그·LED 시계·부푼 골망·무릎 슬라이딩 세리머니 */
function SceneLateMiracle({ uid, primary, secondary, mgr, overtime }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 12, c: '#040711' },
          { y: 12, h: 12, c: '#081024' },
          { y: 24, h: 12, c: '#111d38' },
          { y: 36, h: 8, c: '#1d2744' },
        ]}
      />
      <Stars seed={`lm-stars-${uid}`} n={16} yMax={22} />
      {/* Stadium roof cantilever + giant injury-time LED board (pure pixel digits, no SVG <text>) */}
      <rect x={0} y={32} width={280} height={4} fill="#1e293b" />
      <rect x={0} y={36} width={280} height={2} fill={guarded.primary} opacity={0.8} />
      <rect x={106} y={10} width={68} height={20} fill={O} />
      <rect x={107} y={11} width={66} height={18} fill="#090d16" />
      <rect x={108} y={12} width={64} height={1} fill="#334155" />
      {overtime ? (
        <g fill="#f59e0b">
          {(overtime === 105 ? ([1, 0, 5] as const) : ([1, 2, 0] as const)).flatMap((digit, i) =>
            LED_DIGITS[digit].map(([x, y, w, h]) => <rect key={`${i}-${x}-${y}-${w}`} x={115 + i * 10 + x} y={15 + y} width={w} height={h} />),
          )}
        </g>
      ) : (
        /* Pixel "90+" glowing amber-red LED matrix */
        <g fill="#f59e0b">
          {/* 9 */}
          <rect x={115} y={15} width={6} height={1} />
          <rect x={115} y={16} width={1} height={4} />
          <rect x={120} y={16} width={1} height={9} />
          <rect x={115} y={19} width={6} height={1} />
          <rect x={115} y={24} width={6} height={1} />
          {/* 0 */}
          <rect x={125} y={15} width={6} height={1} />
          <rect x={125} y={16} width={1} height={8} />
          <rect x={130} y={16} width={1} height={8} />
          <rect x={125} y={24} width={6} height={1} />
        </g>
      )}
      {/* Pulsing crimson "+" and extra-time bar */}
      <g fill="#ef4444" className="dynEpi-tw1">
        {!overtime && <rect x={136} y={17} width={2} height={6} />}
        {!overtime && <rect x={134} y={19} width={6} height={2} />}
        <rect x={144} y={16} width={18} height={2} />
        <rect x={144} y={20} width={12} height={2} fill="#fbbf24" />
        <rect x={144} y={23} width={22} height={1} fill="#22c55e" />
      </g>
      {/* Roaring corner terrace stand */}
      <rect x={0} y={38} width={280} height={28} fill="#0e1628" />
      <Crowd
        seed={`lm-crowd-${uid}`}
        x={0}
        y={40}
        w={280}
        h={24}
        colors={[guarded.primary, guarded.secondary, '#fde047', '#ffffff', guarded.primary]}
        density={0.72}
        flashes={22}
      />
      <rect x={0} y={64} width={280} height={2} fill="#070c16" />
      {/* Dramatic floodlights & diagonal beams */}
      <Beam points="14,10 26,10 156,112 88,112" color="#fef08a" opacity={0.1} />
      <Beam points="254,10 266,10 218,112 162,112" color="#fde68a" opacity={0.11} />
      <Floodlight x={14} y={8} h={28} />
      <Floodlight x={256} y={8} h={28} />
      {/* Pitch */}
      <Pitch y={66} a="#0c3c29" b="#104731" />
      {/* Left side goalmouth with bulging net & top-corner strike */}
      <rect x={10} y={58} width={54} height={2} fill="#f8fafc" />
      <rect x={10} y={58} width={2} height={38} fill="#f8fafc" />
      <rect x={62} y={58} width={2} height={38} fill="#f8fafc" />
      <g opacity={0.34}>
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={`lv-${i}`} x={14 + i * 4} y={60} width={1} height={36} fill="#cbd5e1" />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={`lh-${i}`} x={12} y={64 + i * 4} width={50} height={1} fill="#cbd5e1" />
        ))}
      </g>
      {/* Net bulge & impact shockwave in top-right corner */}
      <rect x={48} y={64} width={10} height={9} fill="#e2e8f0" opacity={0.22} />
      <rect x={46} y={66} width={12} height={5} fill="#fde047" opacity={0.18} className="dynEpi-tw2" />
      <Ball x={52} y={66} />
      {/* Speed trail into the top corner */}
      <rect x={62} y={70} width={12} height={1} fill="#fef08a" opacity={0.65} />
      <rect x={76} y={73} width={10} height={1} fill="#fef08a" opacity={0.4} />
      <rect x={88} y={76} width={6} height={1} fill="#fde68a" opacity={0.25} />
      {/* Corner flag bending on right foreground */}
      <rect x={238} y={78} width={2} height={26} fill="#f8fafc" />
      <rect x={240} y={79} width={10} height={6} fill={guarded.primary} />
      <rect x={240} y={81} width={10} height={2} fill={guarded.secondary} />
      {/* Knee-slide turf marks & celebrating scorer */}
      <rect x={130} y={102} width={34} height={1} fill="#062417" opacity={0.7} />
      <rect x={134} y={104} width={30} height={1} fill="#062417" opacity={0.65} />
      <Shadow x={163} y={103} w={22} opacity={0.6} />
      <Footballer x={174} footY={104.5} pose="slide" kit={primary} trim={secondary} extra={0} />
      {/* Turf spray pixels */}
      {[156, 152, 148, 158].map((sx, i) => (
        <rect key={sx} x={sx} y={98 + (i % 2) * 2} width={1} height={1} fill="#4ade80" className="dynEpi-rise" />
      ))}
      {/* Teammates sprinting in to mob the scorer */}
      <Shadow x={112} y={100} w={14} opacity={0.5} />
      <Footballer x={119} footY={101.5} pose="arms_up" kit={primary} trim={secondary} extra={2} />
      <Shadow x={198} y={99} w={12} opacity={0.5} />
      <Footballer x={202.5} footY={100} pose="run" kit={primary} trim={secondary} extra={4} flip />
      {/* Manager erupting on the touchline */}
      <Shadow x={218} y={108} w={16} opacity={0.55} />
      <ManagerFigure {...mgr} x={226} footY={108} scale={0.5} shadow={false} />
      <Confetti seed={`lm-cf-${uid}`} n={26} x0={20} x1={260} y0={28} y1={94} colors={['#fde047', guarded.primary, '#ffffff', guarded.secondary]} />
    </g>
  );
}

/** 14. 무패·철벽 수비의 성벽: 성채 배틀먼트 스타디움·불꽃 화로·다이빙 선방·4백 철벽 라인 */
function SceneIronFortress({ uid, primary, secondary, kits, mgr, cast }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  // the season's own keeper and defenders; without a saved squad, stand-ins behind a flat back four
  const keeper = cast.find((p) => p.isGk);
  const named = cast.filter((p) => !p.isGk).slice(0, 5);
  const wall: readonly (MatchSpritePlayer | undefined)[] =
    named.length >= 3 ? named : [undefined, undefined, undefined, undefined];
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 12, c: '#050812' },
          { y: 12, h: 12, c: '#0b1326' },
          { y: 24, h: 10, c: '#15223d' },
          { y: 34, h: 8, c: '#1e2f4f' },
        ]}
      />
      <Stars seed={`if-stars-${uid}`} n={18} yMax={26} colors={['#cbd5e1', '#93c5fd', '#f8fafc']} />
      {/* Fortress battlement stone rampart crowning the stadium */}
      <rect x={0} y={32} width={280} height={34} fill="#141c2c" />
      <rect x={0} y={32} width={280} height={2} fill="#334155" />
      {Array.from({ length: 20 }, (_, i) => (
        <g key={i}>
          <rect x={i * 14} y={26} width={8} height={6} fill="#1e293b" />
          <rect x={i * 14} y={26} width={8} height={1} fill="#64748b" />
          <rect x={i * 14 + 2} y={36} width={10} height={20} fill="#0c1220" />
          <rect x={i * 14 + 3} y={35} width={8} height={1} fill="#475569" opacity={0.6} />
        </g>
      ))}
      {/* Club banners hanging down stone pillars */}
      {[28, 72, 198, 242].map((bx) => (
        <g key={bx}>
          <rect x={bx} y={34} width={10} height={24} fill={O} />
          <rect x={bx + 1} y={35} width={8} height={22} fill={guarded.primary} />
          <rect x={bx + 1} y={44} width={8} height={3} fill={guarded.secondary} />
        </g>
      ))}
      {/* Central illuminated Fortress Shield Crest */}
      <rect x={122} y={22} width={36} height={36} fill={O} />
      <rect x={123} y={23} width={34} height={34} fill="#1e293b" />
      <rect x={123} y={23} width={34} height={1} fill="#94a3b8" />
      <Crest x={132} y={30} primary={primary} secondary={secondary} s={1.5} />
      {/* Twin bronze beacon braziers with flickering fire */}
      {[104, 168].map((bx) => (
        <g key={bx}>
          <rect x={bx} y={46} width={8} height={16} fill="#273244" />
          <rect x={bx - 1} y={44} width={10} height={2} fill="#94a3b8" />
          <g className="dynEpi-fire">
            <rect x={bx + 1} y={38} width={6} height={6} fill="#ea580c" />
            <rect x={bx + 2} y={35} width={4} height={4} fill="#facc15" />
          </g>
          <rect x={bx - 4} y={32} width={16} height={12} fill="#fb923c" opacity={0.12} />
        </g>
      ))}
      <Beam points="106,36 110,36 122,108 66,108" color="#93c5fd" opacity={0.07} />
      <Beam points="170,36 174,36 214,108 158,108" color="#93c5fd" opacity={0.07} />
      {/* Pitch & steel-crisp penalty area */}
      <Pitch y={66} a="#0c3426" b="#0f3e2e" />
      <rect x={58} y={68} width={164} height={1} fill="#e2e8f0" opacity={0.55} />
      <rect x={58} y={68} width={1} height={38} fill="#e2e8f0" opacity={0.45} />
      <rect x={221} y={68} width={1} height={38} fill="#e2e8f0" opacity={0.45} />
      {/* Goal frame behind the iron wall */}
      <rect x={88} y={56} width={104} height={2} fill="#f8fafc" />
      <rect x={88} y={56} width={2} height={26} fill="#f8fafc" />
      <rect x={190} y={56} width={2} height={26} fill="#f8fafc" />
      <g opacity={0.25}>
        {Array.from({ length: 24 }, (_, i) => (
          <rect key={`iv-${i}`} x={92 + i * 4} y={58} width={1} height={24} fill="#cbd5e1" />
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={`ih-${i}`} x={90} y={62 + i * 4} width={100} height={1} fill="#cbd5e1" />
        ))}
      </g>
      {/* Diving goalkeeper tipping rival shot over the bar */}
      <Footballer x={110.5} footY={80} pose="dive" kit={primary} trim={secondary} isGk flip who={keeper} />
      <Ball x={95} y={63} />
      {/* Impact parry sparks */}
      <g className="dynEpi-tw1">
        <rect x={92} y={60} width={2} height={1} fill="#fef08a" />
        <rect x={94} y={58} width={1} height={2} fill="#ffffff" />
        <rect x={90} y={63} width={2} height={1} fill="#38bdf8" />
      </g>
      {/* Blocked rival striker in background */}
      <Footballer x={226} footY={97} pose="run" {...worn(kits.theirs)} extra={2} flip />
      {/* The back line across the box */}
      {wall.map((who, i) => {
        const cx = 91 + Math.round((102 / (wall.length - 1)) * i);
        return (
          <g key={who?.id ?? i}>
            <Shadow x={cx - 8} y={104} w={16} opacity={0.55} />
            <Footballer x={cx} footY={105.5} pose="stand" {...worn(kits.ours)} extra={i} who={who} />
          </g>
        );
      })}
      {/* Stoic manager on left flank */}
      <Shadow x={32} y={106} w={16} opacity={0.5} />
      <ManagerFigure {...mgr} x={40} footY={106} scale={0.5} shadow={false} />
      <Embers seed={`if-spark-${uid}`} n={12} x0={88} x1={192} y0={28} y1={62} colors={['#facc15', '#fb923c', '#93c5fd']} />
    </g>
  );
}

/** 15. 성골 유스 세대교체 바통 터치: 황혼 터치라인·교체 전광판·베테랑과 유스 초신성의 완장 인계 */
function SceneBatonPass({ uid, primary, secondary, mgr, cast }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  // between the two leading hands
  const band = { x: 137, y: 92.5, w: 6 };
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 10, c: '#171332' },
          { y: 10, h: 10, c: '#301d47' },
          { y: 20, h: 10, c: '#5c2a4d' },
          { y: 30, h: 8, c: '#9e4747' },
          { y: 38, h: 8, c: '#d97b3e' },
        ]}
      />
      <Stars seed={`bp-stars-${uid}`} n={10} yMax={16} colors={['#fde68a', '#e2e8f0']} />
      {/* Warm autumn clouds */}
      {[[22, 16, 42], [184, 12, 54], [116, 22, 34]].map(([cx, cy, cw]) => (
        <g key={cx}>
          <rect x={cx} y={cy} width={cw} height={3} fill="#7c3650" opacity={0.65} />
          <rect x={cx + 6} y={cy + 3} width={cw - 12} height={1} fill="#f59e0b" opacity={0.45} />
        </g>
      ))}
      {/* Standing ovation stand */}
      <rect x={0} y={42} width={280} height={24} fill="#161426" />
      <rect x={0} y={40} width={280} height={2} fill="#312e47" />
      <Crowd
        seed={`bp-crowd-${uid}`}
        x={0}
        y={44}
        w={280}
        h={20}
        colors={[guarded.primary, guarded.secondary, '#fde68a', '#f8fafc']}
        density={0.6}
        flashes={12}
      />
      <rect x={0} y={64} width={280} height={2} fill="#0b0d17" />
      {/* Golden spotlight cone centered on the touchline handoff */}
      <Beam points="122,0 158,0 176,108 104,108" color="#fde68a" opacity={0.13} />
      <Floodlight x={20} y={12} h={28} />
      <Floodlight x={250} y={12} h={28} />
      {/* Pitch & bright touchline */}
      <Pitch y={66} a="#11422c" b="#154d33" />
      <rect x={0} y={98} width={280} height={2} fill="#f8fafc" opacity={0.75} />
      {/* Dugout canopy on left */}
      <rect x={8} y={70} width={66} height={26} fill="#0f172a" />
      <rect x={6} y={68} width={70} height={3} fill="#334155" />
      <rect x={8} y={71} width={66} height={2} fill={guarded.primary} />
      {[19, 38, 57].map((sx, i) => (
        <Footballer key={sx} x={sx} footY={100} pose="arms_up" kit={primary} trim={secondary} extra={i + 1} />
      ))}
      {/* Fourth official holding up the substitution board (green up / red down pixel matrix) */}
      <Shadow x={204} y={103} w={16} opacity={0.5} />
      <Footballer x={212} footY={103.5} pose="lift" kit="#334155" trim="#94a3b8" shorts="#0f172a" extra={4} />
      <rect x={198} y={59} width={28} height={14} fill={O} />
      <rect x={199} y={60} width={26} height={12} fill="#090d16" />
      {/* the two grips he holds it by, down to his hands */}
      {[204, 219].map((gx) => (
        <rect key={gx} x={gx} y={73} width={1} height={11} fill="#94a3b8" />
      ))}
      {/* Red outgoing indicator */}
      <rect x={202} y={63} width={8} height={2} fill="#ef4444" />
      <rect x={204} y={65} width={4} height={4} fill="#ef4444" />
      <rect x={205} y={69} width={2} height={1} fill="#ef4444" />
      {/* Green incoming indicator */}
      <rect x={215} y={63} width={2} height={1} fill="#22c55e" className="dynEpi-tw1" />
      <rect x={214} y={64} width={4} height={4} fill="#22c55e" className="dynEpi-tw1" />
      <rect x={212} y={68} width={8} height={2} fill="#22c55e" className="dynEpi-tw1" />
      {/* The armband is held at both ends: drawn first, so both hands close over it */}
      <g data-armband transform={`translate(${band.x} ${band.y})`}>
        <rect width={band.w} height={4} fill={O} />
        <rect y={1} width={band.w} height={2} fill="#facc15" />
        <rect x={band.w / 2 - 0.5} y={1} width={1} height={2} fill={O} />
      </g>
      {/* Departing silver-haired veteran */}
      <Shadow x={121} y={104} w={16} opacity={0.55} />
      <Footballer x={129.5} footY={105.5} pose="reach" kit={primary} trim={secondary} extra={0} veteran who={cast[0]} />
      {/* Incoming youth prodigy */}
      <Shadow x={143} y={104} w={16} opacity={0.55} />
      <Footballer x={150.5} footY={105.5} pose="reach" kit={primary} trim={secondary} extra={2} flip who={cast[1]} />
      <rect x={band.x + band.w / 2 - 1} y={band.y - 3} width={2} height={1} fill="#fef9c3" className="dynEpi-tw1" />
      {/* Manager applauding near the technical area */}
      <Shadow x={76} y={106} w={16} opacity={0.5} />
      <ManagerFigure {...mgr} x={84} footY={106} scale={0.5} shadow={false} />
      <Embers seed={`bp-glow-${uid}`} n={16} x0={110} x1={170} y0={56} y1={96} colors={['#fde047', '#fb923c', '#ffffff']} />
    </g>
  );
}

/** 16. 우천 속 결승전 석패의 여운: 폭우·원거리 번개·은메달·고개 숙인 주장·위로하러 다가가는 감독 */
function SceneRainyFinalTears({ uid, primary, secondary, rival, kits, dry, mgr }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 14, c: '#03050a' },
          { y: 14, h: 14, c: '#070b14' },
          { y: 28, h: 14, c: '#0d1424' },
        ]}
      />
      {/* Storm clouds & distant pixel lightning bolt */}
      {dry && <Stars seed="rf-stars" n={16} yMax={32} colors={['#94a3b8', '#cbd5e1']} />}
      {!dry && [[12, 4, 78], [108, 6, 94], [202, 3, 72]].map(([cx, cy, cw]) => (
        <g key={cx}>
          <rect x={cx} y={cy} width={cw} height={6} fill="#11192a" />
          <rect x={cx + 8} y={cy - 2} width={cw - 20} height={2} fill="#182238" />
        </g>
      ))}
      {!dry && (
        <g className="dynEpi-tw3" opacity={0.75}>
          <rect x={68} y={8} width={2} height={8} fill="#e0f2fe" />
          <rect x={66} y={16} width={4} height={2} fill="#bae6fd" />
          <rect x={65} y={18} width={2} height={10} fill="#e0f2fe" />
          <rect x={63} y={28} width={3} height={2} fill="#7dd3fc" />
          <rect x={62} y={30} width={1} height={8} fill="#bae6fd" />
        </g>
      )}
      {/* Dimmed emptying stadium bowl */}
      <rect x={0} y={40} width={280} height={26} fill="#090e1a" />
      <Crowd
        seed={`rf-crowd-${uid}`}
        x={0}
        y={42}
        w={280}
        h={22}
        colors={['#1e293b', '#334155', guarded.primary, '#475569']}
        density={0.34}
        flashes={3}
      />
      {/* Far-right distant rival trophy celebration glow (blurred contrast against our quiet foreground) */}
      <rect x={218} y={56} width={46} height={10} fill={rival} opacity={0.28} />
      <rect x={232} y={50} width={18} height={6} fill="#fde68a" opacity={0.18} className="dynEpi-tw2" />
      <Beam points="16,12 24,12 132,112 58,112" color="#93c5fd" opacity={0.07} />
      <Floodlight x={16} y={10} h={30} />
      <Floodlight x={254} y={10} h={30} on={false} />
      {/* Dark pitch; puddles when it rains */}
      <Pitch y={66} a="#082419" b="#0a2d20" />
      {!dry && [[42, 86, 36], [116, 98, 48], [192, 90, 32], [78, 108, 30]].map(([px, py, pw], i) => (
        <g key={px}>
          <rect x={px} y={py} width={pw} height={3} fill="#123042" opacity={0.65} />
          <rect x={px + 6} y={py + 1} width={pw - 14} height={1} fill="#64748b" opacity={0.45} className={`dynEpi-tw${(i % 3) + 1}`} />
        </g>
      ))}
      {/* Abandoned ball & gleaming silver runner-up medal on the wet turf */}
      <Ball x={156} y={103} />
      <rect x={144} y={104} width={4} height={1} fill="#475569" />
      <rect x={147} y={103} width={3} height={3} fill="#e2e8f0" />
      <rect x={148} y={103} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      {/* The captain sat down on the grass */}
      <Shadow x={118} y={105} w={20} opacity={0.6} />
      <Footballer x={126} footY={106} pose="sit" {...worn(kits.ours)} extra={3} />
      {/* Manager stepping over to console the captain */}
      <Shadow x={90} y={104} w={16} opacity={0.55} />
      <ManagerFigure {...mgr} x={98} footY={104} scale={0.5} shadow={false} />
      {/* Heavy double-layer rain */}
      {!dry && <Rain seed={`rf-rain-a-${uid}`} n={95} opacity={0.34} />}
      {!dry && <Rain seed={`rf-rain-b-${uid}`} n={65} opacity={0.24} cls="dynEpi-rain2" />}
    </g>
  );
}

/** 17. 골든 갈라 시상식: 붉은 벨벳 극장·크리스털 샹들리에·골든볼/골든부트 시상대·플래시 세례 */
function SceneGoldenGala({ uid, primary, secondary, mgr, trophies, cast }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  return (
    <g>
      {/* Rich burgundy-noir theater backdrop */}
      <Sky
        bands={[
          { y: 0, h: 16, c: '#16070c' },
          { y: 16, h: 18, c: '#240b13' },
          { y: 34, h: 24, c: '#33101a' },
          { y: 58, h: 20, c: '#210b12' },
        ]}
      />
      {/* Velvet stage curtains left & right with gold tassels */}
      {Array.from({ length: 6 }, (_, i) => (
        <g key={`curt-${i}`}>
          <rect x={i * 7} y={0} width={6} height={78} fill={i % 2 ? '#4c1020' : '#631528'} />
          <rect x={238 + i * 7} y={0} width={6} height={78} fill={i % 2 ? '#631528' : '#4c1020'} />
        </g>
      ))}
      <rect x={42} y={0} width={2} height={78} fill="#d97706" />
      <rect x={236} y={0} width={2} height={78} fill="#d97706" />
      {/* Golden proscenium arch */}
      <rect x={44} y={8} width={192} height={4} fill="#b45309" />
      <rect x={44} y={8} width={192} height={1} fill="#fde68a" />
      <rect x={44} y={12} width={192} height={1} fill="#78350f" />
      {/* Crystal chandelier */}
      <rect x={139} y={0} width={2} height={10} fill="#d97706" />
      <rect x={122} y={10} width={36} height={2} fill="#f59e0b" />
      <rect x={128} y={12} width={24} height={3} fill="#fef3c7" opacity={0.8} />
      <rect x={134} y={15} width={12} height={3} fill="#fde68a" />
      {[124, 132, 140, 148, 156].map((cx, i) => (
        <rect key={cx} x={cx} y={14 + (i % 2)} width={1} height={3} fill="#ffffff" className={`dynEpi-tw${(i % 3) + 1}`} />
      ))}
      {/* Back-wall gala crest medallion */}
      <rect x={118} y={24} width={44} height={36} fill="#1a0910" />
      <rect x={118} y={24} width={44} height={1} fill="#d97706" />
      <rect x={118} y={59} width={44} height={1} fill="#d97706" />
      <Crest x={134} y={32} primary={primary} secondary={secondary} s={1} />
      {/* Crossed golden stage spotlights */}
      <Beam points="58,12 70,12 162,92 118,92" color="#fde68a" opacity={0.11} />
      <Beam points="210,12 222,12 162,92 118,92" color="#fde68a" opacity={0.11} />
      {/* Polished dark oak stage & red carpet walkway */}
      <rect x={0} y={78} width={280} height={40} fill="#180c0d" />
      <rect x={0} y={78} width={280} height={2} fill="#b45309" />
      <polygon points="110,80 170,80 202,118 78,118" fill="#7f1d1d" />
      <polygon points="114,80 166,80 194,118 86,118" fill="#991b1b" />
      <polygon points="112,80 114,80 86,118 82,118" fill="#f59e0b" opacity={0.8} />
      <polygon points="166,80 168,80 198,118 194,118" fill="#f59e0b" opacity={0.8} />
      {/* Brass stanchion posts */}
      {[78, 96, 184, 202].map((px) => (
        <g key={px}>
          <rect x={px} y={88} width={2} height={14} fill="#d97706" />
          <rect x={px - 1} y={87} width={4} height={2} fill="#fde68a" />
          <rect x={px - 2} y={102} width={6} height={2} fill="#78350f" />
        </g>
      ))}
      {/* Audience & press silhouettes with camera flashes */}
      <Crowd
        seed={`gg-aud-${uid}`}
        x={0}
        y={104}
        w={78}
        h={14}
        colors={['#0f172a', '#1e293b', '#334155']}
        density={0.7}
        flashes={6}
      />
      <Crowd
        seed={`gg-aud-r-${uid}`}
        x={202}
        y={104}
        w={78}
        h={14}
        colors={['#0f172a', '#1e293b', '#334155']}
        density={0.7}
        flashes={6}
      />
      {/* Central award pedestal holding golden individual award */}
      <rect x={128} y={82} width={24} height={18} fill="#261317" />
      <rect x={126} y={80} width={28} height={2} fill="#f59e0b" />
      <rect x={128} y={80} width={24} height={1} fill="#fef3c7" />
      <Trophy variant={trophies[0] ?? 'ballon_dor'} cx={140} base={80} s={0.5} />
      <rect x={138} y={68} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      {/* Laureate ace & manager standing beside the podium */}
      <Shadow x={106} y={100} w={16} opacity={0.55} />
      <Footballer
        x={113}
        footY={101.5}
        pose="arms_up"
        kit="#0f172a"
        trim={guarded.primary}
        shorts="#090d16"
        extra={1}
        who={cast[0] && { ...cast[0], isGk: false }}
      />
      <Shadow x={160} y={100} w={16} opacity={0.55} />
      <ManagerFigure {...mgr} x={168} footY={100} scale={0.5} shadow={false} />
      <Embers seed={`gg-glint-${uid}`} n={18} x0={60} x1={220} y0={18} y1={86} colors={['#fde047', '#fef3c7', '#f59e0b']} />
    </g>
  );
}

/** 18. 구장 앞 명예의 벽: 블루아워 콘코스 대리석 연대기 석판 3면·모자이크 엠블럼·영원의 불꽃 */
function SceneWallOfFame({ uid, primary, secondary, mgr, seasonCounts }: SceneCtx) {
  const guarded = guardClubKitContrast(primary, secondary);
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 12, c: '#070d1d' },
          { y: 12, h: 12, c: '#101d3b' },
          { y: 24, h: 10, c: '#1c2f59' },
          { y: 34, h: 8, c: '#2e4170' },
        ]}
      />
      <Stars seed={`wf-stars-${uid}`} n={22} yMax={28} colors={['#e2e8f0', '#fde68a', '#bae6fd']} />
      {/* Grand granite Wall of Fame colonnade */}
      <rect x={14} y={24} width={252} height={58} fill="#141b29" />
      <rect x={10} y={20} width={260} height={4} fill="#263147" />
      <rect x={10} y={20} width={260} height={1} fill="#94a3b8" />
      <rect x={14} y={24} width={252} height={2} fill={guarded.primary} />
      <rect x={14} y={26} width={252} height={1} fill={guarded.secondary} opacity={0.75} />
      {/* Marble columns dividing the wall */}
      {[18, 84, 188, 254].map((cx) => (
        <g key={cx}>
          <rect x={cx} y={24} width={8} height={58} fill="#1f293d" />
          <rect x={cx + 1} y={24} width={2} height={58} fill="#384766" />
          <rect x={cx - 1} y={24} width={10} height={2} fill="#d97706" />
          <rect x={cx - 1} y={80} width={10} height={2} fill="#475569" />
        </g>
      ))}
      {/* Left & Right engraved chronicle tablets + central crest monument */}
      {[
        { x: 32, idx: 0 },
        { x: 202, idx: 2 },
      ].map(({ x, idx }) => {
        const count = Math.min(3, seasonCounts[idx] ?? 0);
        return (
          <g key={x}>
            <rect x={x} y={34} width={44} height={38} fill={O} />
            <rect x={x + 1} y={35} width={42} height={36} fill="#1b2436" />
            <rect x={x + 1} y={35} width={42} height={1} fill="#f59e0b" />
            {/* Engraved gold pixel relief portrait & chronicle bars */}
            <rect x={x + 16} y={40} width={12} height={12} fill="#29354d" />
            <rect x={x + 19} y={42} width={6} height={5} fill="#d97706" />
            <rect x={x + 17} y={48} width={10} height={4} fill="#b45309" />
            <rect x={x + 8} y={56} width={28} height={1} fill="#94a3b8" opacity={0.7} />
            <rect x={x + 12} y={59} width={20} height={1} fill="#64748b" opacity={0.7} />
            {/* Trophy pips for the season */}
            {[0, 1, 2].map((k) => (
              <rect
                key={k}
                x={x + 12 + k * 8}
                y={64}
                width={4}
                height={4}
                fill={k < count ? '#facc15' : '#0f172a'}
              />
            ))}
          </g>
        );
      })}
      {/* Center illuminated sanctuary bay: Mosaic Crest + Season 2 laurel bar */}
      <rect x={100} y={30} width={80} height={48} fill="#0f1726" />
      <rect x={100} y={30} width={80} height={2} fill="#f59e0b" />
      <rect x={100} y={76} width={80} height={2} fill="#b45309" />
      <Beam points="116,28 164,28 176,82 104,82" color="#fde68a" opacity={0.09} />
      <Crest x={132} y={36} primary={primary} secondary={secondary} s={1.5} />
      {/* Season 2 + dynasty star laurels under crest */}
      {[0, 1, 2, 3, 4].map((k) => {
        const lit = k < Math.max(1, Math.min(5, (seasonCounts[0] ?? 0) + (seasonCounts[1] ?? 0) + (seasonCounts[2] ?? 0)));
        return (
          <rect
            key={k}
            x={116 + k * 11}
            y={60}
            width={4}
            height={4}
            fill={lit ? '#fde047' : '#1e293b'}
            className={lit && k % 2 === 0 ? 'dynEpi-tw1' : undefined}
          />
        );
      })}
      {/* Twin eternal-flame stone braziers flanking the center */}
      {[92, 182].map((bx) => (
        <g key={bx}>
          <rect x={bx} y={66} width={6} height={16} fill="#2b3548" />
          <rect x={bx - 1} y={64} width={8} height={2} fill="#d97706" />
          <g className="dynEpi-fire2">
            <rect x={bx + 1} y={59} width={4} height={5} fill="#f97316" />
            <rect x={bx + 2} y={56} width={2} height={4} fill="#fde047" />
          </g>
        </g>
      ))}
      {/* Reflective granite concourse plaza */}
      <rect x={0} y={82} width={280} height={36} fill="#151b26" />
      <rect x={0} y={82} width={280} height={2} fill="#334155" />
      {Array.from({ length: 14 }, (_, c) => (
        <rect key={`wc-${c}`} x={c * 20} y={84} width={1} height={34} fill="#1f2838" />
      ))}
      {/* Warm uplight reflections on the plaza */}
      <rect x={108} y={86} width={64} height={6} fill="#fde68a" opacity={0.08} />
      <rect x={36} y={86} width={36} height={4} fill="#f59e0b" opacity={0.07} />
      <rect x={206} y={86} width={36} height={4} fill="#f59e0b" opacity={0.07} />
      {/* Manager (back view) & fans admiring the Wall of Legends */}
      <Shadow x={133} y={108} w={16} opacity={0.55} />
      <ManagerFigure {...mgr} x={140.5} footY={108} facing="back" scale={0.5} shadow={false} />
      {[64, 208].map((fx, i) => (
        <g key={fx}>
          <Shadow x={fx - 1} y={108} w={12} opacity={0.45} />
          <Footballer x={fx + 4.5} footY={109} pose="back" kit="#243047" trim={primary} shorts="#111827" extra={i + 1} />
        </g>
      ))}
      <Embers seed={`wf-lantern-${uid}`} n={16} x0={24} x1={256} y0={16} y1={76} colors={['#fde047', '#fb923c', '#fef3c7']} />
    </g>
  );
}

const SCENE_POSE: Record<DynastyEpilogueSceneId, ManagerPoseId> = {
  dynasty_genesis: 'default',
  dynasty_breakout: 'arms_crossed_smug',
  dynasty_youth_star: 'default',
  dynasty_title_clash: 'fist_pump',
  dynasty_rival_betrayal: 'arms_crossed_smug',
  dynasty_cup_night: 'arms_up_cheer',
  dynasty_rebuild_winter: 'default',
  dynasty_ucl_summit: 'arms_up_cheer',
  dynasty_threepeat_parade: 'arms_up_cheer',
  dynasty_trophy_hall: 'default',
  dynasty_bittersweet_sunset: 'default',
  dynasty_monument: 'arms_crossed_smug',
  dynasty_late_miracle: 'fist_pump',
  dynasty_iron_fortress: 'arms_crossed_smug',
  dynasty_baton_pass: 'default',
  dynasty_rainy_final_tears: 'default',
  dynasty_golden_gala: 'arms_up_cheer',
  dynasty_wall_of_fame: 'default',
};

/** A lost final and a player gone to the rival: the manager does not smile. */
const SOMBER_SCENES: ReadonlySet<DynastyEpilogueSceneId> = new Set(['dynasty_rainy_final_tears', 'dynasty_rival_betrayal']);

const SCENE_LABEL: Record<DynastyEpilogueSceneId, string> = {
  dynasty_genesis: '개막 전날 밤 텅 빈 경기장과 전술판 앞의 젊은 감독',
  dynasty_breakout: '밤 훈련장 조명 아래 각성한 에이스',
  dynasty_youth_star: '터널을 걸어 나오는 아카데미 출신 신예',
  dynasty_title_clash: '비 내리는 밤 플러드라이트 아래 우승 경쟁 맞대결',
  dynasty_rival_betrayal: '둘로 갈라진 경기장에서 라이벌 유니폼을 입은 옛 제자와의 재회',
  dynasty_cup_night: '연장과 승부차기 끝에 밤하늘 아래 들어 올린 컵',
  dynasty_rebuild_winter: '눈 내리는 노을 속 베테랑의 작별과 새 시대',
  dynasty_ucl_summit: '별이 쏟아지는 결승의 밤 빅이어 세리머니',
  dynasty_threepeat_parade: '불꽃놀이 아래 오픈톱 버스 우승 퍼레이드',
  dynasty_trophy_hall: '3년간 들어 올린 트로피가 진열된 구단 박물관',
  dynasty_bittersweet_sunset: '노을 진 빈 관중석을 바라보는 감독의 뒷모습',
  dynasty_monument: '경기장 앞 광장의 구단 문장과 감독 동상 기념비',
  dynasty_late_miracle: '추가시간 골 직후 코너 플래그 앞으로 미끄러지는 선수',
  dynasty_iron_fortress: '성벽처럼 늘어선 수비수와 몸을 날린 골키퍼',
  dynasty_baton_pass: '해 질 녘 터치라인에서 유스 출신 신예에게 주장 완장을 건네는 베테랑',
  dynasty_rainy_final_tears: '폭우 속 결승전 석패 후 고개 숙인 주장을 위로하는 감독',
  dynasty_golden_gala: '시상식 무대에서 개인상을 받는 선수와 감독',
  dynasty_wall_of_fame: '구장 앞 명예의 벽에 새겨진 3시즌의 기록',
};

/** the same pictures on a clear night */
const DRY_LABEL: Partial<Record<DynastyEpilogueSceneId, string>> = {
  dynasty_title_clash: '밤 조명탑 아래 맞붙은 두 팀과 터치라인의 감독',
  dynasty_rainy_final_tears: '결승전 석패 후 그라운드에 주저앉은 주장에게 다가가는 감독',
};

const OVERTIME_LABEL = '연장까지 간 경기에서 코너 플래그 앞으로 미끄러지는 선수';

/** poses that do not go with a caption about defeats */
const HAPPY_POSES: ReadonlySet<ManagerPoseId> = new Set<ManagerPoseId>(['fist_pump', 'arms_up_cheer', 'arms_crossed_smug']);

/** nobody named the opponent: a side in dark red */
const UNNAMED_RIVAL = { primary: '#b91c1c', secondary: '#e2e8f0' } as const;

export function PixelDynastyEpilogueSvg({
  sceneId,
  managerAvatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  trophyVariants = [],
  trophyCount = 0,
  rivalColor,
  rivalSecondary,
  away = false,
  mood,
  dry = false,
  overtime,
  seasonTrophyCounts = [],
  cast,
  className = '',
}: PixelDynastyEpilogueSvgProps) {
  const uid = useId().replace(/:/g, '');
  const safeSceneId: DynastyEpilogueSceneId =
    sceneId in SCENE_POSE ? sceneId : 'dynasty_monument';
  const castFigures = useMemo(() => (cast ?? []).map(toMatchSpritePlayer), [cast]);

  const rival = rivalColor ? { primary: rivalColor, secondary: rivalSecondary ?? UNNAMED_RIVAL.secondary } : UNNAMED_RIVAL;
  const somber = mood === 'somber';
  const pose = SCENE_POSE[safeSceneId];

  const ctx: SceneCtx = {
    uid,
    primary: clubPrimaryColor,
    secondary: clubSecondaryColor,
    rival: rival.primary,
    rivalTrim: rival.secondary,
    kits: resolveMeetingKits({ primary: clubPrimaryColor, secondary: clubSecondaryColor }, rival, away),
    dry,
    overtime,
    mgr: {
      avatar: managerAvatar,
      clubPrimaryColor,
      clubSecondaryColor,
      expression: somber || SOMBER_SCENES.has(safeSceneId) ? 'grim' : undefined,
      pose: somber && HAPPY_POSES.has(pose) ? 'default' : pose,
    },
    cast: castFigures,
    trophies: trophyVariants,
    trophyCount,
    seasonCounts: seasonTrophyCounts,
  };

  return (
    <svg
      viewBox="0 0 560 236"
      role="img"
      aria-label={
        overtime && safeSceneId === 'dynasty_late_miracle' ? OVERTIME_LABEL : (dry && DRY_LABEL[safeSceneId]) || SCENE_LABEL[safeSceneId]
      }
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid slice"
      className={`pixel-crisp block w-full h-auto select-none ${className}`}
    >
      <style>{STYLE_CSS}</style>
      <g transform="scale(2)">
        {safeSceneId === 'dynasty_genesis' && <SceneGenesis {...ctx} />}
        {safeSceneId === 'dynasty_breakout' && <SceneBreakout {...ctx} />}
        {safeSceneId === 'dynasty_youth_star' && <SceneYouthStar {...ctx} />}
        {safeSceneId === 'dynasty_title_clash' && <SceneTitleClash {...ctx} />}
        {safeSceneId === 'dynasty_rival_betrayal' && <SceneRivalBetrayal {...ctx} />}
        {safeSceneId === 'dynasty_cup_night' && <SceneCupNight {...ctx} />}
        {safeSceneId === 'dynasty_rebuild_winter' && <SceneRebuildWinter {...ctx} />}
        {safeSceneId === 'dynasty_ucl_summit' && <SceneUclSummit {...ctx} />}
        {safeSceneId === 'dynasty_threepeat_parade' && <SceneParade {...ctx} />}
        {safeSceneId === 'dynasty_trophy_hall' && <SceneTrophyHall {...ctx} />}
        {safeSceneId === 'dynasty_bittersweet_sunset' && <SceneBittersweet {...ctx} />}
        {safeSceneId === 'dynasty_monument' && <SceneMonument {...ctx} />}
        {safeSceneId === 'dynasty_late_miracle' && <SceneLateMiracle {...ctx} />}
        {safeSceneId === 'dynasty_iron_fortress' && <SceneIronFortress {...ctx} />}
        {safeSceneId === 'dynasty_baton_pass' && <SceneBatonPass {...ctx} />}
        {safeSceneId === 'dynasty_rainy_final_tears' && <SceneRainyFinalTears {...ctx} />}
        {safeSceneId === 'dynasty_golden_gala' && <SceneGoldenGala {...ctx} />}
        {safeSceneId === 'dynasty_wall_of_fame' && <SceneWallOfFame {...ctx} />}
      </g>
      <rect x={0} y={0} width={560} height={3} fill="#02040a" opacity={0.55} />
      <rect x={0} y={233} width={560} height={3} fill="#02040a" opacity={0.65} />
    </svg>
  );
}
