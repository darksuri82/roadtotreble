import { useId, useMemo } from 'react';
import type { ManagerAvatarConfig } from '../../types/game';
import type { LeagueId } from '../../types/league';
import {
  getManagerAvatarRects,
  guardClubKitContrast,
} from '../common/PixelManagerAvatar';
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  getPixelTrophyRects,
  type PixelTrophyVariant,
} from '../common/PixelTrophySvg';

export type DynastyPixelIconKind =
  | 'golden_boot'
  | 'rating_king'
  | 'playmaker_king'
  | 'golden_glove'
  | 'ballon_dor'
  | 'league_mvp'
  | 'best_defender'
  | 'clutch_flame'
  | 'crown_gold'
  | 'crown_silver'
  | 'crown_bronze'
  | 'franchise_shield';

const SKY_DITHER_X = Array.from({ length: 80 }, (_, i) => i * 4);

const FIREWORK_BURSTS: readonly {
  cx: number;
  cy: number;
  c1: string;
  c2: string;
}[] = [
  { cx: 44, cy: 20, c1: '#fde047', c2: '#fb923c' },
  { cx: 92, cy: 14, c1: '#34d399', c2: '#fef08a' },
  { cx: 228, cy: 15, c1: '#38bdf8', c2: '#fef9c3' },
  { cx: 276, cy: 21, c1: '#fb7185', c2: '#fde047' },
];

const CROWD_FLASHES: readonly { x: number; y: number; fill: string }[] = [
  { x: 16, y: 49, fill: '#fef08a' },
  { x: 34, y: 52, fill: '#ffffff' },
  { x: 52, y: 48, fill: '#34d399' },
  { x: 74, y: 51, fill: '#fbbf24' },
  { x: 98, y: 49, fill: '#38bdf8' },
  { x: 122, y: 52, fill: '#ffffff' },
  { x: 196, y: 51, fill: '#fde047' },
  { x: 218, y: 48, fill: '#fb7185' },
  { x: 242, y: 52, fill: '#ffffff' },
  { x: 266, y: 49, fill: '#34d399' },
  { x: 288, y: 51, fill: '#fef08a' },
  { x: 304, y: 48, fill: '#38bdf8' },
];

const GOLDEN_BOOT_GRID: readonly string[] = [
  '................',
  '........OOOOO...',
  '.......OHHHMMO..',
  '......OHHMMMMO..',
  '......OHMMWWWMO.',
  '......OHMMSSSMO.',
  '.....OHMMSSSDDO.',
  '....OHWMMMSSDO..',
  '..OOHWWMMMMSSDO.',
  '.OHWWMMMMMMSSDO.',
  '.OHMMMMMMMMSSDO.',
  '.ODDDDDDDDDDDDO.',
  '..OWOWOWOWOWOW..',
  '................',
];

const RATING_STAR_GRID: readonly string[] = [
  '.......OO.......',
  '......OHHO......',
  '......OHMO......',
  '.....OHWMMO.....',
  '.OOOOHWWMMOOOO..',
  'OHHHHWWMMMMSSDO.',
  '.OHHWWMMMMSSDO..',
  '..OHWMMMMSSDO...',
  '...OHMMMSSDO....',
  '..OHMMMSMSSDO...',
  '..OHMDO..ODMO...',
  '.OHMDO....ODMO..',
  '.OOOO......OOOO.',
  '................',
];

const PLAYMAKER_BADGE_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '..OOHHHHHHHHOO..',
  '.OHWMMCCCCMMMSO.',
  '.OHMCWWWWWWCMSO.',
  'OHMMCWCCCCWCMSDO',
  'OHMMCWCWWCWCMSDO',
  'OHMMCWCCCCWCMSDO',
  'OHMMCWWWWWWCMSDO',
  '.OHMMCCCCCCMSDO.',
  '.OHMMMMMMMMSSDO.',
  '..OHDDDDDDDDHO..',
  '...OOHMMMMHOO...',
  '.....OOOOOO.....',
  '................',
];

const GOLDEN_GLOVE_GRID: readonly string[] = [
  '....OO.OO.OO....',
  '...OHMOOHMOHO...',
  '..OOHMOOHMOHOO..',
  '..OHWMMMMMMMHO..',
  '.OOHWMMMMMMSSDO.',
  'OHWOHWMMMMMSSDO.',
  'OHMOOHWMMMMSSDO.',
  '.OHMOHWMMMMSSDO.',
  '..OHOHWMMMMSSDO.',
  '...OOHWMMMMSSDO.',
  '...OHWWWWWWSSDO.',
  '...OCCCCCCCCCCO.',
  '...OHDDDDDDDDHO.',
  '....OOOOOOOOOO..',
];

const BALLON_DOR_GRID: readonly string[] = [
  '....W.OOOO.W....',
  '.....OHWWHO.....',
  '...OOHWMMHHOO...',
  '..OHWWMDMMHHSO..',
  '..OHWMMMMMMSDO..',
  '..OHMDMMMMDSDO..',
  '..OHMMMMMMSSDO..',
  '...OHMMMSSSDDO..',
  '....OOHMMHHOO...',
  '....OOBBBBOO....',
  '...OBPBBBBPBO...',
  '..OBBBBBBBBBBO..',
  '..OBDDDDDDDDBO..',
  '...OOOOOOOOOO...',
];

const LEAGUE_MVP_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '..OOHWWWWWWHOO..',
  '.OHMHHMMMMHHMHO.',
  '.OHM.OHWWHO.MHO.',
  '.OHM.OHRRHO.MHO.',
  '..OO.OHMMHO.OO..',
  '.....OHMSDO.....',
  '......OHDO......',
  '......OHDO......',
  '.....OHMMDO.....',
  '....OHWMMMDO....',
  '...OHDDDDDDDO...',
  '...OOOOOOOOOO...',
  '................',
];

const BEST_DEFENDER_GRID: readonly string[] = [
  '..OOOOOOOOOOOO..',
  '.OHWWWWWWWWWWHO.',
  '.OHCCWWWWWWCCDO.',
  '.OHCCWCCCCWCCDO.',
  '.OHCWCWWWWCWCSO.',
  '.OHCWCWCCWCWCSO.',
  '..OHCWCCCCWCSO..',
  '..OHCCWWWWCCSO..',
  '...OHCCCCCCSO...',
  '....OHCCCCSO....',
  '.....OHCCDO.....',
  '......OHDO......',
  '.......OO.......',
  '................',
];

const CLUTCH_FLAME_GRID: readonly string[] = [
  '.......OO.......',
  '......ORRO......',
  '.....ORRRO......',
  '....ORRHRRO.....',
  '...ORRHWHRRO....',
  '..ORRHHWWHRRO...',
  '..ORHHWWWWYRO...',
  '..ORHWWYYWWRO...',
  '..ORRWYYYYWRO...',
  '...ORRYMMYRO....',
  '....OOMMMMOO....',
  '.....OODDDO.....',
  '......OOOO......',
  '................',
];

const CROWN_GRID: readonly string[] = [
  '......OOOO......',
  '.OO...OHWO...OO.',
  'OHWO.OHMMO..OHWO',
  'OHMG.HMGMH..GMHO',
  'OHMGHWMGMWH.GMHO',
  'OHMMMRMWRMRMMMHO',
  'OHSSSMMMMMMSSSHO',
  '.OHDDDDDDDDDDHO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const SHIELD_GRID: readonly string[] = [
  '..OOOOOOOOOOOO..',
  '.OHWWWWWWWWWWHO.',
  '.OHMMMMMMMMMMDO.',
  '.OHMMEEEEEEMMSO.',
  '.OHMEWWWWWWEMSO.',
  '.OHMEWEEEEWEMSO.',
  '.OHMEWWWWWWEMSO.',
  '..OHMEEEEEEMSO..',
  '..OHMMMMMMMMDO..',
  '...OHMMMMMSDO...',
  '....OHMMMSDO....',
  '.....OHMSDO.....',
  '......OOOO......',
  '................',
];

const ICON_PALETTES: Record<DynastyPixelIconKind, Record<string, string>> = {
  golden_boot: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#92400e',
    W: '#ffffff',
  },
  rating_king: {
    O: '#141016',
    H: '#fef9c3',
    M: '#facc15',
    S: '#d97706',
    D: '#92400e',
    W: '#ffffff',
  },
  playmaker_king: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#b45309',
    D: '#78350f',
    C: '#22d3ee',
    W: '#ffffff',
  },
  golden_glove: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#78350f',
    W: '#f8fafc',
    C: '#38bdf8',
  },
  ballon_dor: {
    O: '#141016',
    W: '#fffbeb',
    H: '#fef08a',
    M: '#facc15',
    S: '#d97706',
    D: '#92400e',
    B: '#334155',
    P: '#64748b',
  },
  league_mvp: {
    O: '#141016',
    W: '#ffffff',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#78350f',
    R: '#f43f5e',
  },
  best_defender: {
    O: '#141016',
    W: '#f8fafc',
    H: '#bae6fd',
    C: '#38bdf8',
    S: '#0284c7',
    D: '#0369a1',
  },
  clutch_flame: {
    O: '#141016',
    W: '#ffffff',
    H: '#fef08a',
    Y: '#facc15',
    M: '#f97316',
    R: '#f43f5e',
    D: '#9f1239',
  },
  crown_gold: {
    O: '#141016',
    H: '#fef08a',
    W: '#ffffff',
    M: '#f59e0b',
    G: '#fbbf24',
    S: '#d97706',
    D: '#92400e',
    R: '#ef4444',
  },
  crown_silver: {
    O: '#141016',
    H: '#f8fafc',
    W: '#ffffff',
    M: '#cbd5e1',
    G: '#e2e8f0',
    S: '#94a3b8',
    D: '#475569',
    R: '#38bdf8',
  },
  crown_bronze: {
    O: '#141016',
    H: '#fed7aa',
    W: '#fff7ed',
    M: '#ea580c',
    G: '#fb923c',
    S: '#c2410c',
    D: '#7c2d12',
    R: '#facc15',
  },
  franchise_shield: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#92400e',
    E: '#10b981',
    W: '#ffffff',
  },
};

function getIconGrid(kind: DynastyPixelIconKind): readonly string[] {
  switch (kind) {
    case 'golden_boot':
      return GOLDEN_BOOT_GRID;
    case 'rating_king':
      return RATING_STAR_GRID;
    case 'playmaker_king':
      return PLAYMAKER_BADGE_GRID;
    case 'golden_glove':
      return GOLDEN_GLOVE_GRID;
    case 'ballon_dor':
      return BALLON_DOR_GRID;
    case 'league_mvp':
      return LEAGUE_MVP_GRID;
    case 'best_defender':
      return BEST_DEFENDER_GRID;
    case 'clutch_flame':
      return CLUTCH_FLAME_GRID;
    case 'crown_gold':
    case 'crown_silver':
    case 'crown_bronze':
      return CROWN_GRID;
    case 'franchise_shield':
      return SHIELD_GRID;
  }
}

export function PixelDynastyAwardIcon({
  kind,
  size = 24,
  className = '',
  title,
}: {
  kind: DynastyPixelIconKind;
  size?: number;
  className?: string;
  title?: string;
}) {
  const grid = getIconGrid(kind);
  const palette = ICON_PALETTES[kind];
  const height = grid.length;
  const width = grid[0]?.length ?? 16;

  return (
    <svg
      width={size}
      height={Math.round((size * height) / width)}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title ?? kind}
      className={`pixel-crisp inline-block shrink-0 select-none ${className}`}
    >
      {title ? <title>{title}</title> : null}
      {grid.map((row, ry) =>
        Array.from(row).map((ch, cx) => {
          const fill = palette[ch];
          if (!fill) return null;
          return (
            <rect
              key={`${ry}-${cx}`}
              x={cx}
              y={ry}
              width={1}
              height={1}
              fill={fill}
            />
          );
        }),
      )}
    </svg>
  );
}

const LAUREL_LEFT: readonly [number, number][] = [
  [18, 40], [15, 39], [12, 37], [10, 34], [8, 31], [7, 27], [7, 23],
  [8, 19], [9, 15], [12, 12], [15, 9], [19, 7],
];

export function PixelLaurelWatermarkSvg({
  size = 88,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pixel-crisp pointer-events-none select-none ${className}`}
    >
      {LAUREL_LEFT.map(([lx, ly], idx) => {
        const rx = 46 - lx;
        return (
          <g key={`laurel-${idx}`}>
            <rect x={lx} y={ly} width={2} height={2} fill="#f59e0b" />
            <rect x={lx + 1} y={ly - 1} width={1} height={1} fill="#fde047" />
            <rect x={rx} y={ly} width={2} height={2} fill="#f59e0b" />
            <rect x={rx} y={ly - 1} width={1} height={1} fill="#fde047" />
          </g>
        );
      })}
      <rect x={21} y={40} width={6} height={2} fill="#fbbf24" />
      <rect x={22} y={42} width={4} height={1} fill="#d97706" />
      <rect x={23} y={6} width={2} height={2} fill="#fef08a" />
    </svg>
  );
}

export interface DynastyHallOfFameBannerSvgProps {
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  leagueId: LeagueId;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  className?: string;
}

export function DynastyHallOfFameBannerSvg({
  managerAvatar,
  clubPrimaryColor = '#f59e0b',
  clubSecondaryColor = '#fef3c7',
  leagueId,
  leagueTitles,
  cupTitles,
  uclTitles,
  className = '',
}: DynastyHallOfFameBannerSvgProps) {
  const uid = useId().replace(/:/g, '');
  const haloId = `hof-halo-${uid}`;
  const beamId = `hof-beam-${uid}`;

  const guardedKit = guardClubKitContrast(clubPrimaryColor, clubSecondaryColor);
  const managerSprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: managerAvatar,
        clubPrimaryColor,
        clubSecondaryColor,
      }),
    [managerAvatar, clubPrimaryColor, clubSecondaryColor],
  );

  const trophyVariants = useMemo<PixelTrophyVariant[]>(() => {
    const out: PixelTrophyVariant[] = [];
    const lgVar = getLeagueTrophyVariant(leagueId);
    const cupVar = getDomesticCupTrophyVariant(leagueId);
    const safeUcl = Math.min(3, Math.max(0, Math.round(uclTitles)));
    const safeLg = Math.min(3, Math.max(0, Math.round(leagueTitles)));
    const safeCup = Math.min(3, Math.max(0, Math.round(cupTitles)));
    for (let i = 0; i < safeUcl; i += 1) out.push('ucl');
    for (let i = 0; i < safeLg; i += 1) out.push(lgVar);
    for (let i = 0; i < safeCup; i += 1) out.push(cupVar);
    return out.slice(0, 7);
  }, [leagueId, leagueTitles, cupTitles, uclTitles]);

  return (
    <svg
      viewBox="0 0 320 116"
      role="img"
      aria-label="왕조 명예의 전당 피날레 도트 배너 — 야간 스타디움, 커스텀 감독, 우승 트로피 진열대, 금빛 월계수 및 축포"
      shapeRendering="crispEdges"
      className={`pixel-crisp block w-full h-auto select-none ${className}`}
    >
      <defs>
        <radialGradient id={haloId} cx="58%" cy="46%" r="44%">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.28" />
          <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#070b14" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={beamId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.18" />
          <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#090d13" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Night sky with ordered pixel dither */}
      <rect x={0} y={0} width={320} height={116} fill="#070b14" />
      <rect x={0} y={14} width={320} height={16} fill="#0b1120" />
      <rect x={0} y={30} width={320} height={16} fill="#10182b" />
      <rect x={0} y={46} width={320} height={14} fill="#161f33" />

      {SKY_DITHER_X.map((dx) => (
        <g key={`d-${dx}`}>
          <rect x={dx} y={13} width={2} height={1} fill="#0b1120" />
          <rect x={dx + 2} y={14} width={2} height={1} fill="#070b14" />
          <rect x={dx + 2} y={29} width={2} height={1} fill="#10182b" />
          <rect x={dx} y={45} width={2} height={1} fill="#161f33" />
        </g>
      ))}

      <g shapeRendering="auto">
        <ellipse cx={185} cy={52} rx={110} ry={46} fill={`url(#${haloId})`} />
      </g>

      {/* Pixel Fireworks */}
      {FIREWORK_BURSTS.map((fw, idx) => (
        <g key={`fw-${idx}`}>
          <rect x={fw.cx} y={fw.cy} width={2} height={2} fill="#ffffff" />
          <rect x={fw.cx - 4} y={fw.cy} width={2} height={1} fill={fw.c1} />
          <rect x={fw.cx + 4} y={fw.cy} width={2} height={1} fill={fw.c1} />
          <rect x={fw.cx} y={fw.cy - 4} width={1} height={2} fill={fw.c1} />
          <rect x={fw.cx} y={fw.cy + 4} width={1} height={2} fill={fw.c1} />
          <rect x={fw.cx - 3} y={fw.cy - 3} width={1} height={1} fill={fw.c2} />
          <rect x={fw.cx + 3} y={fw.cy - 3} width={1} height={1} fill={fw.c2} />
          <rect x={fw.cx - 3} y={fw.cy + 3} width={1} height={1} fill={fw.c2} />
          <rect x={fw.cx + 3} y={fw.cy + 3} width={1} height={1} fill={fw.c2} />
          <rect x={fw.cx - 6} y={fw.cy - 1} width={1} height={1} fill={fw.c2} opacity={0.8} />
          <rect x={fw.cx + 7} y={fw.cy + 1} width={1} height={1} fill={fw.c2} opacity={0.8} />
        </g>
      ))}

      {/* Stadium Floodlight Towers */}
      <rect x={14} y={10} width={3} height={36} fill="#1e293b" />
      <rect x={10} y={7} width={11} height={5} fill="#334155" />
      <rect x={11} y={8} width={9} height={3} fill="#fef08a" />
      <rect x={303} y={10} width={3} height={36} fill="#1e293b" />
      <rect x={299} y={7} width={11} height={5} fill="#334155" />
      <rect x={300} y={8} width={9} height={3} fill="#fef08a" />

      <g shapeRendering="auto">
        <polygon points="15,12 104,88 144,88 20,12" fill={`url(#${beamId})`} />
        <polygon points="305,12 172,88 214,88 300,12" fill={`url(#${beamId})`} />
      </g>

      {/* Stands & Golden LED Ticker */}
      <rect x={0} y={44} width={320} height={22} fill="#0e1422" />
      <rect x={0} y={44} width={320} height={2} fill="#1e293b" />
      <rect x={0} y={55} width={320} height={1} fill="#334155" />
      <rect x={0} y={64} width={320} height={3} fill="#1f1612" />
      <rect x={12} y={65} width={64} height={1} fill="#f59e0b" />
      <rect x={86} y={65} width={44} height={1} fill="#34d399" />
      <rect x={140} y={65} width={96} height={1} fill="#fde047" />
      <rect x={246} y={65} width={62} height={1} fill="#f59e0b" />

      {CROWD_FLASHES.map((c, idx) => (
        <rect
          key={`cf-${idx}`}
          x={c.x}
          y={c.y}
          width={2}
          height={1}
          fill={c.fill}
          opacity={0.75}
        />
      ))}

      {/* Mowed Dark Emerald Night Pitch */}
      <rect x={0} y={67} width={320} height={49} fill="#0b241c" />
      {[0, 40, 80, 120, 160, 200, 240, 280].map((sx, idx) => (
        <rect
          key={`t-${sx}`}
          x={sx}
          y={67}
          width={20}
          height={49}
          fill={idx % 2 === 0 ? '#0f2e24' : '#091f18'}
        />
      ))}
      <rect x={0} y={68} width={320} height={1} fill="#fbbf24" opacity={0.35} />

      {/* Royal Red & Gold Carpet */}
      <rect x={38} y={95} width={254} height={17} fill="#450a0a" />
      <rect x={40} y={96} width={250} height={15} fill="#7f1d1d" />
      <rect x={38} y={95} width={254} height={1} fill="#fbbf24" />
      <rect x={38} y={111} width={254} height={1} fill="#fbbf24" />

      {/* Club Pennant Flag + Custom Pixel Manager on Left Stage */}
      <rect x={30} y={40} width={2} height={58} fill="#cbd5e1" />
      <rect x={29} y={38} width={4} height={2} fill="#fbbf24" />
      <rect x={32} y={41} width={22} height={12} fill={guardedKit.outline} />
      <rect x={33} y={42} width={20} height={10} fill={clubPrimaryColor} />
      <rect x={33} y={45} width={20} height={4} fill={guardedKit.secondary} />

      <g transform="translate(56 42) scale(1.6)">
        {managerSprite.rects.map((r, idx) => (
          <rect
            key={`mgr-${idx}`}
            x={r.x}
            y={r.y}
            width={r.w}
            height={1}
            fill={r.fill}
          />
        ))}
      </g>

      {/* Golden Laurel Arch & Trophy Display Shelf */}
      <rect x={118} y={84} width={178} height={12} fill="#0f172a" />
      <rect x={116} y={82} width={182} height={3} fill="#b45309" />
      <rect x={117} y={82} width={180} height={1} fill="#fef08a" />
      <rect x={122} y={86} width={170} height={8} fill="#1e293b" />
      <rect x={122} y={86} width={170} height={1} fill="#f59e0b" />

      {/* Subtle Golden Laurel Framing Left & Right of Shelf */}
      {Array.from({ length: 7 }, (_, i) => (
        <g key={`arch-${i}`}>
          <rect x={114 + (i % 2)} y={52 + i * 4} width={2} height={2} fill="#f59e0b" />
          <rect x={298 - (i % 2)} y={52 + i * 4} width={2} height={2} fill="#f59e0b" />
        </g>
      ))}

      {trophyVariants.length > 0 ? (
        trophyVariants.map((variant, idx) => {
          const data = getPixelTrophyRects(variant);
          const count = trophyVariants.length;
          const spacing = Math.min(25, Math.floor(156 / Math.max(1, count)));
          const startX = Math.round(207 - ((count - 1) * spacing) / 2 - 12);
          const tx = startX + idx * spacing;
          const ty = 55;
          return (
            <g key={`tr-${variant}-${idx}`} transform={`translate(${tx} ${ty})`}>
              {data.rects.map((r, rIdx) => (
                <rect
                  key={`r-${rIdx}`}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={1}
                  fill={r.fill}
                />
              ))}
            </g>
          );
        })
      ) : (
        <g transform="translate(194 56) scale(1.8)">
          {SHIELD_GRID.map((row, ry) =>
            Array.from(row).map((ch, cx) => {
              const fill = ICON_PALETTES.franchise_shield[ch];
              if (!fill) return null;
              return (
                <rect
                  key={`sh-${ry}-${cx}`}
                  x={cx}
                  y={ry}
                  width={1}
                  height={1}
                  fill={fill}
                />
              );
            }),
          )}
        </g>
      )}
    </svg>
  );
}
