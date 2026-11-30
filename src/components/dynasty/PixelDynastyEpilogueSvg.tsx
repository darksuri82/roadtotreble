import { useId, useMemo } from 'react';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  getManagerAvatarRects,
  resolveManagerPalette,
  type ManagerPoseId,
} from '../common/PixelManagerAvatar';
import {
  getPixelTrophyRects,
  type PixelTrophyVariant,
} from '../common/PixelTrophySvg';

/**
 * v11.3.0 Cinematic 3-Season Dynasty Pixel Epilogue scenes (280x118, crispEdges).
 * 12 dedicated epilogue-grade scenes: dithered skies, layered depth, spotlight beams,
 * restrained pixel twinkle / fire / rain / snow, the user's custom manager sprite,
 * club colors and the trophies actually won.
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
  | 'dynasty_monument';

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
  /** Club trophies per season [S1, S2, S3] for monument plaques */
  seasonTrophyCounts?: readonly number[];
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

function rampMap(rects: readonly PxRect[], ramp: readonly string[]): PxRect[] {
  return rects.map((r) => {
    const idx = Math.min(ramp.length - 1, Math.floor(hexLum(r.fill) * ramp.length));
    return { ...r, fill: ramp[idx] };
  });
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
  s?: number;
  flip?: boolean;
  width?: number;
  opacity?: number;
}) {
  const t = flip
    ? `translate(${x + width * s} ${y}) scale(${-s} ${s})`
    : `translate(${x} ${y}) scale(${s})`;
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

function Trophy({ variant, x, y, s = 1 }: { variant: PixelTrophyVariant; x: number; y: number; s?: number }) {
  return <Px rects={trophyData(variant).rects} x={x} y={y} s={s} />;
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

// ── Footballer sprites (9x17) ──
const FB_STAND = [
  '...OOO...',
  '..OHHHO..',
  '..OHSSO..',
  '..OSSSO..',
  '...OSO...',
  '.OOKKKOO.',
  'OSKKkKKSO',
  'OSKKkKKSO',
  'OSKKKKKSO',
  '.OOKKKOO.',
  '..OWWWO..',
  '..OWOWO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OBOBO..',
  '.OBBOBBO.',
];
const FB_ARMS_UP = [
  'OSO...OSO',
  'OSOOOOOSO',
  'OKOHHHOKO',
  'OKOHSSOKO',
  '.OKSSSKO.',
  '..OOSOO..',
  '..OKKKO..',
  '..OKkKO..',
  '..OKkKO..',
  '..OKKKO..',
  '..OWWWO..',
  '..OWOWO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OBOBO..',
  '.OBBOBBO.',
];
const FB_BACK = [
  '...OOO...',
  '..OHHHO..',
  '..OHHHO..',
  '..OHHHO..',
  '...OSO...',
  '.OOKKKOO.',
  'OSKkkkKSO',
  'OSKKkKKSO',
  'OSKKkKKSO',
  '.OOKKKOO.',
  '..OWWWO..',
  '..OWOWO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OLOLO..',
  '..OBOBO..',
  '.OBBOBBO.',
];
const FB_RUN = [
  '....OOO..',
  '...OHHHO.',
  '...OHSSO.',
  '...OSSSO.',
  '....OSO..',
  '..OOKKKO.',
  '.OSKKkKKO',
  'OSOKKkKSO',
  'OO.KKKKOS',
  '..OOKKKOO',
  '..OWWWWO.',
  '.OWWOOWWO',
  '.OLO..OLO',
  'OLO....OL',
  'OLO....OL',
  'OBO....OB',
  'OBBO...OB',
];

type FbPose = 'stand' | 'arms_up' | 'back' | 'run';
const FB_BITMAPS: Record<FbPose, readonly string[]> = {
  stand: FB_STAND,
  arms_up: FB_ARMS_UP,
  back: FB_BACK,
  run: FB_RUN,
};
const SKIN_TONES = ['#f1c7a0', '#d9a273', '#a8693f', '#7a4a2a', '#e8b48a'] as const;
const HAIR_TONES = ['#2b1d14', '#1a1414', '#6b4423', '#c9a45c', '#3a2a20'] as const;

function Footballer({
  x,
  y,
  pose = 'stand',
  kit,
  trim,
  shorts,
  tone = 0,
  hair,
  s = 1,
  flip = false,
  opacity,
}: {
  x: number;
  y: number;
  pose?: FbPose;
  kit: string;
  trim: string;
  shorts?: string;
  tone?: number;
  hair?: string;
  s?: number;
  flip?: boolean;
  opacity?: number;
}) {
  const rects = bitmapToRects(FB_BITMAPS[pose], {
    O,
    H: hair ?? HAIR_TONES[tone % HAIR_TONES.length],
    S: SKIN_TONES[tone % SKIN_TONES.length],
    K: kit,
    k: trim,
    W: shorts ?? trim,
    L: kit,
    B: '#1b1d24',
  });
  return <Px rects={rects} x={x} y={y} s={s} flip={flip} width={9} opacity={opacity} />;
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
function Crest({ x, y, primary, secondary, s = 1 }: { x: number; y: number; primary: string; secondary: string; s?: number }) {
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
    { G: '#f59e0b', P: primary, S: secondary },
  );
  return <Px rects={rects} x={x} y={y} s={s} />;
}

/** Back-view manager sprite (14x22) built from the user's avatar palette. */
function buildManagerBackRects(
  avatar: Partial<ManagerAvatarConfig> | null | undefined,
  primary: string,
  secondary: string,
): PxRect[] {
  const pal = resolveManagerPalette(avatar, primary, secondary);
  const style = pal.cfg.hairStyle;
  const bald = style === 'bald';
  const long = ['long_wave', 'half_up', 'long_tied', 'ponytail', 'braid', 'twintail', 'bob'].includes(style);
  const rows = [
    '....OOOOOO....',
    '...OHHHHHHO...',
    '..OHHHHHHHHO..',
    '..OHHhHHhHHO..',
    '..OHHHHHHHHO..',
    '..OhHHHHHHhO..',
    long ? '...OhHHHHhO...' : '...OhhhhhhO...',
    long ? '....OHHHHO....' : '....OSSSSO....',
    long ? '..OOTHHHHTOO..' : '..OOTTTTTTOO..',
    long ? '.OTTTHHHHTTTO.' : '.OTTTTTTTTTTO.',
    'OTTTtTTTTtTTTO',
    'OTTTtTTTTtTTTO',
    'OTTTtTTTTtTTTO',
    'OStTtTTTTtTtSO',
    '.OOTTTTTTTTOO.',
    '..OBBBBBBBBO..',
    '..OBBBOOBBBO..',
    '..OBBBOOBBBO..',
    '..OBBBOOBBBO..',
    '..OBBBOOBBBO..',
    '..OFFFOOFFFO..',
    '.OFFFFOOFFFFO.',
  ];
  return bitmapToRects(rows, {
    O,
    H: bald ? pal.skin.base : pal.hair.base,
    h: bald ? pal.skin.shadow : pal.hair.shadow,
    S: pal.skin.shadow,
    T: pal.topMain,
    t: pal.topShade,
    B: pal.bottomMain,
    F: pal.shoeMain,
  });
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

interface SceneCtx {
  uid: string;
  primary: string;
  secondary: string;
  rival: string;
  mgr: PxRect[];
  mgrBack: PxRect[];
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
      <Stars seed="gen-stars" n={12} yMax={18} colors={['#94a3b8', '#cbd5e1']} />
      {/* Dawn sun glow rising behind the stand */}
      <g shapeRendering="auto" opacity={0.5}>
        <polygon points="140,46 120,0 128,0" fill="#fde68a" opacity={0.08} />
        <polygon points="140,46 152,0 162,0" fill="#fde68a" opacity={0.07} />
        <polygon points="140,46 92,4 100,0" fill="#fbcfe8" opacity={0.05} />
      </g>
      <rect x={128} y={44} width={24} height={2} fill="#f6c177" />
      <rect x={132} y={42} width={16} height={2} fill="#fbd38d" />
      <rect x={136} y={41} width={8} height={1} fill="#fde68a" />
      {/* Birds */}
      {[[58, 20], [65, 23], [214, 15]].map(([bx, by]) => (
        <g key={`${bx}`} fill="#1e1b2e">
          <rect x={bx} y={by} width={2} height={1} />
          <rect x={bx + 2} y={by + 1} width={1} height={1} />
          <rect x={bx + 3} y={by} width={2} height={1} />
        </g>
      ))}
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
      <Shadow x={150} y={95} w={20} />
      <Px rects={mgr} x={146} y={70} s={0.76} />
    </g>
  );
}

function SceneBreakout({ uid, primary, secondary, mgr }: SceneCtx) {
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
      <Footballer x={133} y={81} pose="stand" kit={primary} trim={secondary} tone={1} s={1.35} />
      <rect x={136} y={82} width={1} height={1} fill="#fef08a" className="dynEpi-tw1" />
      <Ball x={154} y={102} />
      {/* Manager watching, arms crossed */}
      <Shadow x={70} y={102} w={18} />
      <Px rects={mgr} x={66} y={80} s={0.66} />
    </g>
  );
}

function SceneYouthStar({ uid, primary, secondary }: SceneCtx) {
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
      <Crest x={136} y={30} primary={primary} secondary={secondary} s={0.7} />
      {/* Stewards silhouettes */}
      <rect x={88} y={74} width={5} height={18} fill="#0a0f18" />
      <rect x={89} y={71} width={3} height={3} fill="#0a0f18" />
      <rect x={187} y={74} width={5} height={18} fill="#0a0f18" />
      <rect x={188} y={71} width={3} height={3} fill="#0a0f18" />
      {/* Long shadow toward camera */}
      <polygon points="134,104 146,104 158,118 122,118" fill="#020617" opacity={0.55} />
      {/* Academy graduate walking out (back view, rim-lit) */}
      <Footballer x={133} y={78} pose="back" kit={primary} trim={secondary} tone={2} s={1.5} />
      <rect x={133} y={86} width={1} height={10} fill="#fef9c3" opacity={0.55} />
      <rect x={146} y={86} width={1} height={10} fill="#fef9c3" opacity={0.55} />
      {/* Floor sheen */}
      <rect x={60} y={108} width={20} height={1} fill="#334155" opacity={0.6} />
      <rect x={200} y={108} width={20} height={1} fill="#334155" opacity={0.6} />
    </g>
  );
}

function SceneTitleClash({ uid, primary, secondary, rival, mgr }: SceneCtx) {
  return (
    <g>
      <Sky
        bands={[
          { y: 0, h: 14, c: '#04070d' },
          { y: 14, h: 14, c: '#070c16' },
          { y: 28, h: 14, c: '#0b1220' },
        ]}
      />
      {/* Heavy clouds */}
      {[[10, 6, 60], [96, 3, 70], [190, 8, 80]].map(([cx, cy, cw]) => (
        <g key={cx}>
          <rect x={cx} y={cy} width={cw} height={5} fill="#111a2a" />
          <rect x={cx + 6} y={cy - 2} width={cw - 16} height={2} fill="#152033" />
        </g>
      ))}
      {/* Scoreboard (text-free) */}
      <rect x={120} y={18} width={40} height={14} fill={O} />
      <rect x={121} y={19} width={38} height={12} fill="#0b1220" />
      <rect x={124} y={22} width={10} height={6} fill={primary} />
      <rect x={146} y={22} width={10} height={6} fill={rival} />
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
      {/* Floodlights with rain-lit beams */}
      <Beam points="20,14 30,14 92,112 0,112" color="#cbd5e1" opacity={0.09} />
      <Beam points="250,14 260,14 280,112 188,112" color="#cbd5e1" opacity={0.09} />
      <Floodlight x={18} y={10} h={30} />
      <Floodlight x={250} y={10} h={30} />
      <Floodlight x={84} y={22} h={18} />
      <Floodlight x={186} y={22} h={18} />
      {/* Wet pitch */}
      <Pitch y={64} a="#0c3626" b="#0f402d" />
      <g opacity={0.5}>
        {[[30, 84, 26], [200, 92, 30], [110, 106, 22], [236, 108, 18]].map(([px, py, pw]) => (
          <g key={px}>
            <rect x={px} y={py} width={pw} height={2} fill="#1c3f52" />
            <rect x={px + 4} y={py} width={pw - 10} height={1} fill="#64748b" />
          </g>
        ))}
      </g>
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
      <Footballer x={146} y={80} pose="run" kit={primary} trim={secondary} tone={0} s={1.4} flip />
      <Footballer x={165} y={80} pose="run" kit={rival} trim="#e2e8f0" tone={3} s={1.4} />
      <Ball x={160} y={101} />
      {/* Manager on the touchline */}
      <Shadow x={38} y={110} w={18} opacity={0.5} />
      <Px rects={mgr} x={36} y={88} s={0.66} />
      {/* Rain */}
      <Rain seed={`tc-rain-a-${uid}`} n={70} />
      <Rain seed={`tc-rain-b-${uid}`} n={50} opacity={0.22} cls="dynEpi-rain2" />
      {[[60, 112], [130, 114], [210, 113], [176, 110]].map(([sx, sy], i) => (
        <g key={i} className={`dynEpi-tw${(i % 3) + 1}`}>
          <rect x={sx} y={sy} width={1} height={1} fill="#bfdbfe" />
          <rect x={sx - 2} y={sy + 1} width={1} height={1} fill="#bfdbfe" />
          <rect x={sx + 2} y={sy + 1} width={1} height={1} fill="#bfdbfe" />
        </g>
      ))}
    </g>
  );
}

function SceneRivalBetrayal({ uid, primary, secondary, rival, mgr }: SceneCtx) {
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
      <Crowd seed={`rb-r-${uid}`} x={144} y={38} w={136} h={24} colors={[rival, '#e2e8f0', rival, '#64748b']} density={0.58} flashes={4} />
      <rect x={136} y={34} width={8} height={32} fill="#05070c" />
      <rect x={139} y={34} width={2} height={32} fill="#ef4444" opacity={0.55} />
      <Banner x={30} y={36} w={40} h={5} primary={primary} secondary={secondary} />
      <Banner x={210} y={36} w={40} h={5} primary={rival} secondary="#e2e8f0" />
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
      <Shadow x={95} y={104} w={20} opacity={0.55} />
      <Px rects={mgr} x={92} y={79} s={0.74} />
      <Shadow x={168} y={104} w={16} opacity={0.55} />
      <Footballer x={170} y={81} pose="stand" kit={rival} trim="#e2e8f0" tone={1} s={1.35} flip />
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
      {/* Captain lifting the cup amid teammates */}
      <Shadow x={102} y={104} w={22} opacity={0.55} />
      <Footballer x={80} y={84} pose="arms_up" kit={primary} trim={secondary} tone={3} s={1.15} />
      <Footballer x={142} y={84} pose="arms_up" kit={primary} trim={secondary} tone={4} s={1.15} />
      <Footballer x={106} y={80} pose="arms_up" kit={primary} trim={secondary} tone={0} s={1.4} />
      <Trophy variant={cupVariant} x={102} y={52} s={0.82} />
      <rect x={105} y={55} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      {/* Manager celebrating */}
      <Shadow x={40} y={108} w={18} opacity={0.5} />
      <Px rects={mgr} x={36} y={86} s={0.66} />
      <Confetti seed={`cn-cf-${uid}`} n={34} x0={20} x1={200} y0={26} y1={96} colors={['#fde047', primary, '#ffffff', secondary]} />
    </g>
  );
}

function SceneRebuildWinter({ uid, primary, secondary, mgr }: SceneCtx) {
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
      {[100, 112, 124, 150, 162, 174].map((gx) => (
        <rect key={gx} x={gx - 18} y={101} width={18} height={1} fill="#020617" opacity={0.28} />
      ))}
      {/* Guard of honor */}
      {[98, 110, 122].map((gx, i) => (
        <Footballer key={gx} x={gx} y={84} pose="stand" kit={primary} trim={secondary} tone={i + 1} s={1} />
      ))}
      {[152, 164, 176].map((gx, i) => (
        <Footballer key={gx} x={gx} y={84} pose="stand" kit={primary} trim={secondary} tone={i + 2} s={1} flip />
      ))}
      {/* Departing veteran waving farewell */}
      <Shadow x={134} y={103} w={14} opacity={0.5} />
      <Footballer x={135} y={80} pose="arms_up" kit={primary} trim={secondary} tone={0} hair="#cbd5e1" s={1.25} />
      {/* Footprints */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={142 + i * 4} y={108 + (i % 2)} width={2} height={1} fill="#cbd5e1" opacity={0.5} />
      ))}
      <Shadow x={62} y={104} w={18} opacity={0.5} />
      <Px rects={mgr} x={58} y={82} s={0.66} />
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
      <Footballer x={98} y={80} pose="arms_up" kit={primary} trim={secondary} tone={1} s={1.1} />
      <Footballer x={162} y={80} pose="arms_up" kit={primary} trim={secondary} tone={3} s={1.1} />
      <Footballer x={114} y={78} pose="arms_up" kit={primary} trim={secondary} tone={4} s={1.2} />
      <Footballer x={150} y={78} pose="arms_up" kit={primary} trim={secondary} tone={2} s={1.2} />
      <Footballer x={133} y={75} pose="arms_up" kit={primary} trim={secondary} tone={0} s={1.5} />
      <Trophy variant="ucl" x={125} y={38} s={1.25} />
      <rect x={129} y={44} width={1} height={1} fill="#ffffff" className="dynEpi-tw1" />
      <rect x={154} y={42} width={1} height={1} fill="#ffffff" className="dynEpi-tw2" />
      <Px rects={mgr} x={60} y={86} s={0.62} />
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
      {[80, 108, 136, 164, 192].map((px, i) => (
        <Footballer key={px} x={px} y={52} pose="arms_up" kit={primary} trim={secondary} tone={i} s={1} />
      ))}
      {deckTrophies.map((v, i) => (
        <Trophy key={`${v}-${i}`} variant={v} x={[78, 106, 134, 162, 190][i] - 1} y={36} s={0.46} />
      ))}
      <Px rects={mgr} x={200} y={50} s={0.5} />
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
        <Trophy key={`b-${i}`} variant={v} x={backSlots[i] - 5} y={56} s={0.4} />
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
            <Trophy variant={v} x={sx + 2} y={71} s={0.58} />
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
      <Shadow x={134} y={112} w={14} opacity={0.5} />
      <Px rects={mgr} x={131} y={95} s={0.5} />
      <Embers seed={`th-dust-${uid}`} n={14} x0={10} x1={270} y0={20} y1={80} colors={['#fde68a', '#fbbf24', '#fef3c7']} />
    </g>
  );
}

function SceneBittersweet({ primary, secondary, mgrBack }: SceneCtx) {
  const rim = rampMap(mgrBack, ['#f59e0b']);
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
      <Px rects={rim} x={132} y={77} s={1} opacity={0.55} />
      <Px rects={rim} x={134} y={77} s={1} opacity={0.55} />
      <Px rects={mgrBack} x={133} y={78} s={1} />
    </g>
  );
}

function SceneMonument({ uid, primary, secondary, mgr, seasonCounts }: SceneCtx) {
  const statue = rampMap(mgr, BRONZE_RAMP);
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
      <Px rects={statue} x={126} y={33} s={1} />
      <rect x={132} y={36} width={1} height={1} fill="#fde68a" className="dynEpi-tw2" />
      {/* Flowers & wreaths */}
      {[104, 112, 166, 174].map((fx, i) => (
        <g key={fx}>
          <rect x={fx} y={102} width={3} height={2} fill={i % 2 ? '#fbbf24' : '#ef4444'} />
          <rect x={fx + 1} y={101} width={1} height={1} fill="#22c55e" />
        </g>
      ))}
      {/* Visiting fans with scarves */}
      {[62, 76, 200, 214].map((fx, i) => (
        <Footballer key={fx} x={fx} y={92} pose={i % 2 ? 'stand' : 'back'} kit="#334155" trim={primary} shorts="#1e293b" tone={i} s={0.95} flip={fx > 140} />
      ))}
      <Confetti seed={`mn-petal-${uid}`} n={10} x0={96} x1={184} y0={40} y1={100} colors={['#fde68a', '#fca5a5']} />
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
};

const SCENE_LABEL: Record<DynastyEpilogueSceneId, string> = {
  dynasty_genesis: '개막일 아침 텅 빈 경기장과 전술판 앞의 젊은 감독',
  dynasty_breakout: '조명 아래 훈련장에서 불꽃 오라와 함께 각성한 에이스',
  dynasty_youth_star: '터널을 걸어 나오는 아카데미 출신 신예',
  dynasty_title_clash: '비 내리는 밤 플러드라이트 아래 우승 경쟁 맞대결',
  dynasty_rival_betrayal: '둘로 갈라진 경기장에서 라이벌 유니폼을 입은 옛 제자와의 재회',
  dynasty_cup_night: '연장과 승부차기 끝에 밤하늘 아래 들어 올린 컵',
  dynasty_rebuild_winter: '눈 내리는 노을 속 베테랑의 작별과 새 시대',
  dynasty_ucl_summit: '별이 쏟아지는 결승의 밤 빅이어 세리머니',
  dynasty_threepeat_parade: '불꽃놀이 아래 오픈톱 버스 우승 퍼레이드',
  dynasty_trophy_hall: '3년간 들어 올린 트로피가 진열된 황금빛 구단 박물관',
  dynasty_bittersweet_sunset: '노을 진 빈 관중석을 바라보는 감독의 뒷모습',
  dynasty_monument: '경기장 앞 광장의 구단 문장과 감독 동상 기념비',
};

export function PixelDynastyEpilogueSvg({
  sceneId,
  managerAvatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  trophyVariants = [],
  trophyCount = 0,
  rivalColor,
  seasonTrophyCounts = [],
  className = '',
}: PixelDynastyEpilogueSvgProps) {
  const uid = useId().replace(/:/g, '');
  const pose = SCENE_POSE[sceneId];
  const mgr = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: managerAvatar,
        clubPrimaryColor,
        clubSecondaryColor,
        pose,
      }).rects,
    [managerAvatar, clubPrimaryColor, clubSecondaryColor, pose],
  );
  const mgrBack = useMemo(
    () => buildManagerBackRects(managerAvatar, clubPrimaryColor, clubSecondaryColor),
    [managerAvatar, clubPrimaryColor, clubSecondaryColor],
  );

  const ctx: SceneCtx = {
    uid,
    primary: clubPrimaryColor,
    secondary: clubSecondaryColor,
    rival: rivalColor && rivalColor !== clubPrimaryColor ? rivalColor : '#b91c1c',
    mgr,
    mgrBack,
    trophies: trophyVariants,
    trophyCount,
    seasonCounts: seasonTrophyCounts,
  };

  return (
    <svg
      viewBox="0 0 560 236"
      role="img"
      aria-label={SCENE_LABEL[sceneId]}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid slice"
      className={`pixel-crisp block w-full h-auto select-none ${className}`}
    >
      <style>{STYLE_CSS}</style>
      <g transform="scale(2)">
        {sceneId === 'dynasty_genesis' && <SceneGenesis {...ctx} />}
        {sceneId === 'dynasty_breakout' && <SceneBreakout {...ctx} />}
        {sceneId === 'dynasty_youth_star' && <SceneYouthStar {...ctx} />}
        {sceneId === 'dynasty_title_clash' && <SceneTitleClash {...ctx} />}
        {sceneId === 'dynasty_rival_betrayal' && <SceneRivalBetrayal {...ctx} />}
        {sceneId === 'dynasty_cup_night' && <SceneCupNight {...ctx} />}
        {sceneId === 'dynasty_rebuild_winter' && <SceneRebuildWinter {...ctx} />}
        {sceneId === 'dynasty_ucl_summit' && <SceneUclSummit {...ctx} />}
        {sceneId === 'dynasty_threepeat_parade' && <SceneParade {...ctx} />}
        {sceneId === 'dynasty_trophy_hall' && <SceneTrophyHall {...ctx} />}
        {sceneId === 'dynasty_bittersweet_sunset' && <SceneBittersweet {...ctx} />}
        {sceneId === 'dynasty_monument' && <SceneMonument {...ctx} />}
      </g>
      <rect x={0} y={0} width={560} height={3} fill="#02040a" opacity={0.55} />
      <rect x={0} y={233} width={560} height={3} fill="#02040a" opacity={0.65} />
    </svg>
  );
}
