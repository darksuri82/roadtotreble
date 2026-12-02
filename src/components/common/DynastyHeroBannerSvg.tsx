import { useId, useMemo } from 'react';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  getManagerAvatarRects,
  guardClubKitContrast,
} from './PixelManagerAvatar';
import {
  getPixelTrophyRects,
  type PixelTrophyVariant,
} from './PixelTrophySvg';

interface DynastyHeroBannerSvgProps {
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  className?: string;
}

const LEAGUE_TROPHY = getPixelTrophyRects('epl_league');
const CUP_TROPHY = getPixelTrophyRects('fa_cup');
const UCL_TROPHY = getPixelTrophyRects('ucl');

// Ordered pixel-dither sky bands
const SKY_DITHER_1 = Array.from({ length: 70 }, (_, i) => i * 4);
const SKY_DITHER_2 = Array.from({ length: 70 }, (_, i) => i * 4 + 2);

// Stadium crowd cheers & camera flashes
const CROWD_LIGHTS: readonly { x: number; y: number; fill: string; o: number }[] = [
  { x: 18, y: 49, fill: '#fef08a', o: 0.7 },
  { x: 29, y: 52, fill: '#f97316', o: 0.55 },
  { x: 42, y: 48, fill: '#ffffff', o: 0.75 },
  { x: 55, y: 51, fill: '#38bdf8', o: 0.55 },
  { x: 67, y: 49, fill: '#fde047', o: 0.65 },
  { x: 81, y: 53, fill: '#fb7185', o: 0.5 },
  { x: 96, y: 48, fill: '#fef9c3', o: 0.7 },
  { x: 112, y: 51, fill: '#34d399', o: 0.55 },
  { x: 168, y: 51, fill: '#34d399', o: 0.55 },
  { x: 183, y: 48, fill: '#fef9c3', o: 0.7 },
  { x: 198, y: 53, fill: '#fb7185', o: 0.5 },
  { x: 212, y: 49, fill: '#fde047', o: 0.65 },
  { x: 225, y: 51, fill: '#38bdf8', o: 0.55 },
  { x: 238, y: 48, fill: '#ffffff', o: 0.75 },
  { x: 251, y: 52, fill: '#f97316', o: 0.55 },
  { x: 262, y: 49, fill: '#fef08a', o: 0.7 },
];

// Rising golden embers & sparkles around the 3-Season Dynasty Throne
const EMBERS: readonly { x: number; y: number; size: number; fill: string; o: number }[] = [
  { x: 95, y: 24, size: 1, fill: '#fde047', o: 0.9 },
  { x: 103, y: 36, size: 1, fill: '#fb923c', o: 0.85 },
  { x: 114, y: 15, size: 1, fill: '#fef9c3', o: 0.95 },
  { x: 122, y: 28, size: 2, fill: '#f59e0b', o: 0.8 },
  { x: 156, y: 27, size: 2, fill: '#f59e0b', o: 0.8 },
  { x: 165, y: 16, size: 1, fill: '#fef9c3', o: 0.95 },
  { x: 176, y: 35, size: 1, fill: '#fb923c', o: 0.85 },
  { x: 184, y: 23, size: 1, fill: '#fde047', o: 0.9 },
  { x: 58, y: 32, size: 1, fill: '#34d399', o: 0.85 },
  { x: 221, y: 32, size: 1, fill: '#38bdf8', o: 0.85 },
  { x: 74, y: 19, size: 1, fill: '#fef08a', o: 0.75 },
  { x: 206, y: 19, size: 1, fill: '#fef08a', o: 0.75 },
  { x: 139, y: 5, size: 1, fill: '#ffffff', o: 0.95 },
];

// 15x11 Outlined Pixel Golden Dynasty Crown (1:1 native integer grid)
const CROWN_BITMAP: readonly string[] = [
  '.....OOOOO.....',
  '.OO..OHWHO..OO.',
  'OHWO.OHMGO.OHWO',
  'OHMG.HMGMH.GMHO',
  'OHMGHWMGMWHGMHO',
  'OHMMMRMWRMRMMHO',
  'OHSSSMMMMMSSSHO',
  '.OHDDDDDDDDDHO.',
  '..OHHHHHHHHHHO.',
  '...OOOOOOOOOO..',
];

const CROWN_PALETTE: Record<string, string> = {
  O: '#141016',
  H: '#fef08a',
  W: '#ffffff',
  M: '#f59e0b',
  G: '#fbbf24',
  S: '#d97706',
  D: '#92400e',
  R: '#ef4444',
};

function PixelCrown({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${Math.round(x)} ${Math.round(y)})`}>
      {CROWN_BITMAP.map((row, ry) =>
        Array.from(row).map((ch, cx) => {
          const fill = CROWN_PALETTE[ch];
          if (!fill) return null;
          return (
            <rect
              key={`cr-${ry}-${cx}`}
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
  );
}

// 4-point pixel diamond sparkle
function PixelSparkle({ x, y, fill = '#fef9c3' }: { x: number; y: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={2} y={0} width={1} height={5} fill={fill} opacity={0.9} />
      <rect x={0} y={2} width={5} height={1} fill={fill} opacity={0.9} />
      <rect x={2} y={2} width={1} height={1} fill="#ffffff" />
    </g>
  );
}

function EmbeddedPixelTrophy({
  data,
  x,
  y,
  scale = 1,
  variantKey,
}: {
  data: ReturnType<typeof getPixelTrophyRects>;
  x: number;
  y: number;
  scale?: 1 | 2;
  variantKey: PixelTrophyVariant | string;
}) {
  const tx = Math.round(x);
  const ty = Math.round(y);
  return (
    <g transform={scale === 1 ? `translate(${tx} ${ty})` : `translate(${tx} ${ty}) scale(${scale})`}>
      {data.rects.map((r, idx) => (
        <rect
          key={`${variantKey}-${idx}`}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.fill}
        />
      ))}
    </g>
  );
}

// Crisp 3x5 pixel digits/letters for S1, S2, S3 podium emblems
const PIXEL_GLYPHS: Record<string, readonly string[]> = {
  S: ['111', '100', '111', '001', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
};

function PixelTag({
  text,
  x,
  y,
  fill,
}: {
  text: string;
  x: number;
  y: number;
  fill: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from(text).map((ch, ci) => {
        const glyph = PIXEL_GLYPHS[ch];
        if (!glyph) return null;
        return (
          <g key={`${text}-${ci}`} transform={`translate(${ci * 4} 0)`}>
            {glyph.map((row, ry) =>
              Array.from(row).map((bit, rx) =>
                bit === '1' ? (
                  <rect
                    key={`${ry}-${rx}`}
                    x={rx}
                    y={ry}
                    width={1}
                    height={1}
                    fill={fill}
                  />
                ) : null,
              ),
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * High-density pixel-art promotional banner for the 3-Season Dynasty (280x116 native 1px grid):
 * Night floodlit arena, 3-step Golden Dynasty Throne (S1 -> S2 -> S3 Three-Peat Big Ears + Crown),
 * golden rising embers, and the user's customized pixel manager & club banner standing ready.
 */
export function DynastyHeroBannerSvg({
  managerAvatar,
  clubPrimaryColor = '#f59e0b',
  clubSecondaryColor = '#fef3c7',
  className = '',
}: DynastyHeroBannerSvgProps) {
  const uid = useId().replace(/:/g, '');
  const throneHaloId = `dyn-halo-${uid}`;
  const beamGoldId = `dyn-beam-gold-${uid}`;
  const beamEmberId = `dyn-beam-ember-${uid}`;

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

  return (
    <svg
      viewBox="0 0 280 116"
      role="img"
      aria-label="3시즌 왕조(Dynasty) 쓰리핏 도전 도트 일러스트 — S1, S2, S3 계단식 황금 대좌와 3개의 빅이어, 황금 왕관, 구단 깃발 앞 감독"
      shapeRendering="crispEdges"
      className={`pixel-crisp block w-full h-auto select-none ${className}`}
    >
      <defs>
        <radialGradient id={throneHaloId} cx="50%" cy="42%" r="48%">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.32" />
          <stop offset="38%" stopColor="#f97316" stopOpacity="0.15" />
          <stop offset="72%" stopColor="#dc2626" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#090d13" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={beamGoldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.2" />
          <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={beamEmberId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fb7185" stopOpacity="0.14" />
          <stop offset="70%" stopColor="#f97316" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#090d13" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 1. Deep Champion Night Sky + 4x4 Ordered Bayer Dither */}
      <rect x={0} y={0} width={280} height={116} fill="#070b14" />
      <rect x={0} y={14} width={280} height={16} fill="#0b1120" />
      <rect x={0} y={30} width={280} height={16} fill="#10182b" />
      <rect x={0} y={46} width={280} height={14} fill="#161f33" />

      {SKY_DITHER_1.map((dx) => (
        <g key={`sd1-${dx}`}>
          <rect x={dx} y={13} width={2} height={1} fill="#0b1120" />
          <rect x={dx + 2} y={14} width={2} height={1} fill="#070b14" />
          <rect x={dx} y={45} width={2} height={1} fill="#161f33" />
          <rect x={dx + 2} y={46} width={2} height={1} fill="#10182b" />
        </g>
      ))}
      {SKY_DITHER_2.map((dx) => (
        <g key={`sd2-${dx}`}>
          <rect x={dx} y={29} width={2} height={1} fill="#10182b" />
          <rect x={dx - 2} y={30} width={2} height={1} fill="#0b1120" />
        </g>
      ))}

      {/* Central Royal Golden-Ember Halo behind the S3 Throne */}
      <g shapeRendering="auto">
        <ellipse cx={140} cy={46} rx={96} ry={44} fill={`url(#${throneHaloId})`} />
      </g>

      {/* 2. Stadium Floodlight Towers & Converging Spotlights */}
      {/* Left outer tower */}
      <rect x={14} y={10} width={3} height={36} fill="#1e293b" />
      <rect x={15} y={10} width={1} height={36} fill="#334155" />
      <rect x={10} y={7} width={11} height={5} fill="#334155" />
      <rect x={11} y={8} width={9} height={3} fill="#fef08a" />
      {/* Left inner tower */}
      <rect x={68} y={16} width={2} height={30} fill="#1e293b" />
      <rect x={65} y={13} width={8} height={4} fill="#334155" />
      <rect x={66} y={14} width={6} height={2} fill="#fde68a" />
      {/* Right inner tower */}
      <rect x={210} y={16} width={2} height={30} fill="#1e293b" />
      <rect x={207} y={13} width={8} height={4} fill="#334155" />
      <rect x={208} y={14} width={6} height={2} fill="#fde68a" />
      {/* Right outer tower */}
      <rect x={263} y={10} width={3} height={36} fill="#1e293b" />
      <rect x={264} y={10} width={1} height={36} fill="#334155" />
      <rect x={259} y={7} width={11} height={5} fill="#334155" />
      <rect x={260} y={8} width={9} height={3} fill="#fef08a" />

      {/* Converging Light Beams onto the 3 Dynasty Pedestals */}
      <g shapeRendering="auto">
        <polygon points="15,12 118,86 150,86 20,12" fill={`url(#${beamGoldId})`} />
        <polygon points="265,12 130,86 162,86 260,12" fill={`url(#${beamGoldId})`} />
        <polygon points="69,17 44,86 78,86 71,17" fill={`url(#${beamEmberId})`} />
        <polygon points="211,17 202,86 236,86 209,17" fill={`url(#${beamEmberId})`} />
      </g>

      {/* 3. Stadium Upper & Lower Stands with Cheering Crowd Lights */}
      <rect x={0} y={44} width={280} height={22} fill="#0e1422" />
      <rect x={0} y={44} width={280} height={2} fill="#1e293b" />
      <rect x={0} y={55} width={280} height={1} fill="#334155" />
      {/* LED Advertising Ribbon */}
      <rect x={0} y={64} width={280} height={3} fill="#1f1612" />
      <rect x={8} y={65} width={44} height={1} fill="#f59e0b" opacity={0.75} />
      <rect x={60} y={65} width={36} height={1} fill="#ef4444" opacity={0.7} />
      <rect x={106} y={65} width={68} height={1} fill="#fde047" opacity={0.9} />
      <rect x={184} y={65} width={36} height={1} fill="#ef4444" opacity={0.7} />
      <rect x={228} y={65} width={44} height={1} fill="#f59e0b" opacity={0.75} />

      {CROWD_LIGHTS.map((c, idx) => (
        <rect
          key={`crowd-${idx}`}
          x={c.x}
          y={c.y}
          width={2}
          height={1}
          fill={c.fill}
          opacity={c.o}
        />
      ))}

      {/* 4. Mowed Championship Night Pitch */}
      <rect x={0} y={67} width={280} height={49} fill="#0d261d" />
      {[0, 40, 80, 120, 160, 200, 240].map((sx, idx) => (
        <rect
          key={`turf-${sx}`}
          x={sx}
          y={67}
          width={20}
          height={49}
          fill={idx % 2 === 0 ? '#103125' : '#0b221a'}
        />
      ))}
      {/* Crisp white touchline & stepped 1px golden-trimmed royal dynasty carpet */}
      <rect x={0} y={69} width={280} height={1} fill="#34d399" opacity={0.25} />
      {Array.from({ length: 16 }, (_, step) => {
        const y = 84 + step * 2;
        const inset = Math.round((15 - step) * 1.1);
        const x0 = 104 + inset;
        const w = 72 - inset * 2;
        return (
          <g key={`carp-${step}`}>
            <rect x={x0} y={y} width={w} height={2} fill="#7f1d1d" />
            <rect x={x0 + 2} y={y} width={Math.max(2, w - 4)} height={2} fill="#991b1b" />
            <rect x={x0} y={y} width={1} height={2} fill="#fbbf24" />
            <rect x={x0 + w - 1} y={y} width={1} height={2} fill="#fbbf24" />
          </g>
        );
      })}

      {/* 5. Stepped Dynasty Pedestals: S1 (Left) -> S2 (Right) -> S3 GRAND THRONE (Center) */}

      {/* --- LEFT PEDESTAL: SEASON 1 (CONQUER) --- */}
      <g>
        <rect x={38} y={76} width={38} height={10} fill="#111827" />
        <rect x={39} y={76} width={36} height={2} fill="#10b981" />
        <rect x={38} y={78} width={38} height={1} fill="#34d399" opacity={0.5} />
        <rect x={41} y={79} width={32} height={7} fill="#1e293b" />
        <rect x={35} y={85} width={44} height={4} fill="#0f172a" />
        <rect x={36} y={85} width={42} height={1} fill="#475569" />
        <PixelTag text="S1" x={53} y={80} fill="#6ee7b7" />
        {/* S1 League Trophy (exact 1:1 native integer grid) */}
        <EmbeddedPixelTrophy
          data={LEAGUE_TROPHY}
          x={45}
          y={49}
          scale={1}
          variantKey="s1_league"
        />
      </g>

      {/* --- RIGHT PEDESTAL: SEASON 2 (DEFEND & REBUILD) --- */}
      <g>
        <rect x={204} y={74} width={38} height={12} fill="#111827" />
        <rect x={205} y={74} width={36} height={2} fill="#38bdf8" />
        <rect x={204} y={76} width={38} height={1} fill="#7dd3fc" opacity={0.5} />
        <rect x={207} y={77} width={32} height={9} fill="#1e293b" />
        <rect x={201} y={85} width={44} height={4} fill="#0f172a" />
        <rect x={202} y={85} width={42} height={1} fill="#475569" />
        <PixelTag text="S2" x={219} y={79} fill="#7dd3fc" />
        {/* S2 Cup Trophy (exact 1:1 native integer grid) */}
        <EmbeddedPixelTrophy
          data={CUP_TROPHY}
          x={211}
          y={47}
          scale={1}
          variantKey="s2_cup"
        />
      </g>

      {/* Golden connecting energy lines from S1 & S2 into the Center S3 Dynasty Throne */}
      <rect x={78} y={81} width={16} height={1} fill="#f59e0b" opacity={0.75} />
      <rect x={82} y={80} width={8} height={1} fill="#fef08a" opacity={0.6} />
      <rect x={186} y={81} width={14} height={1} fill="#f59e0b" opacity={0.75} />
      <rect x={189} y={80} width={8} height={1} fill="#fef08a" opacity={0.6} />

      {/* --- CENTER GRAND THRONE: SEASON 3 (THREE-PEAT DYNASTY) --- */}
      <g>
        {/* 3-tier golden marble altar */}
        <rect x={96} y={82} width={88} height={7} fill="#29170a" />
        <rect x={97} y={82} width={86} height={1} fill="#f59e0b" />
        <rect x={102} y={75} width={76} height={7} fill="#3b1d0c" />
        <rect x={103} y={75} width={74} height={1} fill="#fbbf24" />
        <rect x={110} y={67} width={60} height={8} fill="#451a03" />
        <rect x={110} y={67} width={60} height={2} fill="#fde047" />
        <rect x={112} y={69} width={56} height={5} fill="#78350f" />
        {/* Raised Center Plinth for Central Big Ears */}
        <rect x={126} y={62} width={28} height={5} fill="#5c2808" />
        <rect x={126} y={62} width={28} height={1} fill="#fef08a" />
        {/* Golden Pillar Flanks */}
        <rect x={105} y={68} width={3} height={14} fill="#d97706" />
        <rect x={106} y={68} width={1} height={14} fill="#fef08a" />
        <rect x={172} y={68} width={3} height={14} fill="#d97706" />
        <rect x={173} y={68} width={1} height={14} fill="#fef08a" />
        {/* Center S3 Emblem Plaque */}
        <rect x={131} y={76} width={18} height={7} fill="#140c06" />
        <rect x={132} y={76} width={16} height={1} fill="#fde047" />
        <PixelTag text="S3" x={136} y={77} fill="#fef08a" />

        {/* THREE-PEAT BIG EARS TRIO (Native 1:1 Integer Grid!) */}
        <EmbeddedPixelTrophy
          data={UCL_TROPHY}
          x={104}
          y={40}
          scale={1}
          variantKey="ucl_left"
        />
        <EmbeddedPixelTrophy
          data={UCL_TROPHY}
          x={152}
          y={40}
          scale={1}
          variantKey="ucl_right"
        />
        <EmbeddedPixelTrophy
          data={UCL_TROPHY}
          x={128}
          y={35}
          scale={1}
          variantKey="ucl_center"
        />

        {/* Floating Outlined Golden Dynasty Crown above the Three-Peat Summit */}
        <PixelCrown x={133} y={19} />
      </g>

      {/* 6. Foreground Left: Club Flag & User's Customized Pixel Manager (1:1 Native Integer Grid) */}
      <g>
        {/* Ground shadow */}
        <rect x={14} y={109} width={32} height={2} fill="#04110b" opacity={0.7} />
        {/* Club Banner Pole & Flag with 1px Dark Outline + Contrast Guard */}
        <rect x={13} y={77} width={3} height={33} fill="#141016" />
        <rect x={14} y={78} width={1} height={31} fill="#cbd5e1" />
        <rect x={14} y={77} width={2} height={2} fill="#fde047" />
        <rect x={15} y={79} width={18} height={12} fill="#141016" />
        <rect x={16} y={80} width={16} height={10} fill={guardedKit.primary} />
        <rect x={16} y={84} width={16} height={3} fill={guardedKit.trim} />
        <rect x={16} y={80} width={16} height={1} fill="#ffffff" opacity={0.25} />
        {/* User's Pixel Manager (native 1:1 integer pixel grid!) */}
        <g transform="translate(22 77)">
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
      </g>

      {/* Foreground Right: Dynasty Flame Torch */}
      <g>
        <rect x={244} y={108} width={7} height={2} fill="#04110b" opacity={0.6} />
        <rect x={245} y={83} width={5} height={25} fill="#141016" />
        <rect x={246} y={84} width={3} height={24} fill="#475569" />
        <rect x={246} y={84} width={1} height={24} fill="#94a3b8" />
        <rect x={244} y={82} width={7} height={3} fill="#d97706" />
        <rect x={245} y={81} width={5} height={2} fill="#f59e0b" />
        {/* Pixel Flame */}
        <rect x={246} y={77} width={3} height={4} fill="#ef4444" />
        <rect x={246} y={75} width={3} height={3} fill="#f97316" />
        <rect x={247} y={74} width={1} height={4} fill="#fef08a" />
        <rect x={247} y={72} width={1} height={2} fill="#ffffff" />
      </g>

      {/* 7. Golden Embers & 4-Point Diamond Sparkles */}
      {EMBERS.map((e, idx) => (
        <rect
          key={`emb-${idx}`}
          x={e.x}
          y={e.y}
          width={e.size}
          height={e.size}
          fill={e.fill}
          opacity={e.o}
        />
      ))}
      <PixelSparkle x={115} y={24} fill="#fef08a" />
      <PixelSparkle x={160} y={24} fill="#fef08a" />
      <PixelSparkle x={137} y={6} fill="#ffffff" />
      <PixelSparkle x={52} y={40} fill="#6ee7b7" />
      <PixelSparkle x={221} y={39} fill="#7dd3fc" />

      {/* Bottom subtle golden frame trim */}
      <rect x={0} y={114} width={280} height={2} fill="#b45309" opacity={0.7} />
      <rect x={92} y={114} width={96} height={2} fill="#fde047" opacity={0.85} />
    </svg>
  );
}
