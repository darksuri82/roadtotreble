import { Check, Sparkles, TrendingUp } from 'lucide-react';
import { useMemo } from 'react';
import { ACADEMY_MAX_SLOTS } from '../../engine/youthAcademyEngine';
import type { ManagerAvatarConfig } from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { Player } from '../../types/player';
import {
  getManagerAvatarRects,
  guardClubKitContrast,
} from './PixelManagerAvatar';
import { resolveYouthPortraitTraits } from './PixelYouthPortraitSvg';

/** 4x4 Bayer ordered dither seam between two horizontal sky bands (native 1px grid) */
function BayerDawnSeam({
  y,
  topFill,
  bottomFill,
  width,
  keyPrefix,
}: {
  y: number;
  topFill: string;
  bottomFill: string;
  width: number;
  keyPrefix: string;
}) {
  const cols = Math.floor(width / 4);
  return (
    <g>
      {Array.from({ length: cols }, (_, i) => {
        const x = i * 4;
        return (
          <g key={`${keyPrefix}-${i}`}>
            <rect x={x} y={y - 2} width={1} height={1} fill={bottomFill} />
            <rect x={x + 2} y={y - 1} width={1} height={1} fill={bottomFill} />
            <rect x={x} y={y - 1} width={2} height={1} fill={bottomFill} />
            <rect x={x + 2} y={y} width={2} height={1} fill={topFill} />
            <rect x={x + 1} y={y + 1} width={1} height={1} fill={topFill} />
            <rect x={x + 3} y={y + 1} width={1} height={1} fill={topFill} />
          </g>
        );
      })}
    </g>
  );
}

export interface PixelAcademyBannerSvgProps {
  clubName: string;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  managerAvatar?: ManagerAvatarConfig;
  academyYouth: readonly Player[];
  totalSquadCount: number;
  needsRelease: boolean;
}

/**
 * High-density 1px native-grid (360x132, crispEdges) Youth Academy Campus Diorama:
 * Bayer-dithered dawn/twilight sky, distant treeline & ball-stop netting, modern 2-story
 * club-colored Academy Clubhouse & twin pennants, lattice campus floodlights, striped
 * small-sided youth pitch, 3D mini-goal, agility ladder, slalom cones, ball basket,
 * touchline Pixel Manager (`getManagerAvatarRects`) with scouting clipboard, and
 * 0..3 dynamic youth sprites (dribble / juggling / sprint) with gold-emerald
 * supernova breakthrough aura when `academyBreakthroughTag` is present.
 */
export function PixelAcademyBannerSvg({
  clubName,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  managerAvatar = DEFAULT_MANAGER_AVATAR,
  academyYouth,
  totalSquadCount,
  needsRelease,
}: PixelAcademyBannerSvgProps) {
  const W = 360;
  const visibleYouth = academyYouth.slice(0, ACADEMY_MAX_SLOTS);
  const isQuietCampus = visibleYouth.length === 0;
  const hasBreakthrough = visibleYouth.some((y) => Boolean(y.academyBreakthroughTag));

  const safePrimary = clubPrimaryColor || '#10b981';
  const safeSecondary = clubSecondaryColor || '#f8fafc';
  const safeAvatar = managerAvatar ?? DEFAULT_MANAGER_AVATAR;

  const guarded = useMemo(
    () => guardClubKitContrast(safePrimary, safeSecondary),
    [safePrimary, safeSecondary],
  );
  const outline = '#090e17';

  const managerSprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: safeAvatar,
        clubPrimaryColor: safePrimary,
        clubSecondaryColor: safeSecondary,
      }),
    [safeAvatar, safePrimary, safeSecondary],
  );

  // Dawn/twilight campus palette (warmer serene twilight when 0 prospects waiting)
  const sky = isQuietCampus
    ? {
        band0: '#081020',
        band1: '#0f1e36',
        band2: '#172e4c',
        band3: '#224161',
        horizon: '#31546d',
        lampCore: '#fde68a',
        beamAlpha: 0.03,
      }
    : {
        band0: '#060f1f',
        band1: '#0b1b34',
        band2: '#122b4b',
        band3: '#193d5d',
        horizon: '#23526d',
        lampCore: '#ffffff',
        beamAlpha: 0.055,
      };

  // Horizontal anchor positions for 1, 2, or 3 active youth prospects
  const slotCoords: ReadonlyArray<{ x: number; y: number; pose: 0 | 1 | 2 }> =
    visibleYouth.length === 1
      ? [{ x: 170, y: 75, pose: 1 }]
      : visibleYouth.length === 2
        ? [
            { x: 132, y: 77, pose: 0 },
            { x: 212, y: 76, pose: 2 },
          ]
        : [
            { x: 112, y: 78, pose: 0 },
            { x: 172, y: 73, pose: 1 },
            { x: 228, y: 78, pose: 2 },
          ];

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-[#060c16]">
      <svg
        viewBox="0 0 360 132"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-crisp block h-[126px] sm:h-[148px] w-full select-none"
        aria-hidden="true"
      >
        {/* ── 1. BAYER-DITHERED DAWN / TWILIGHT CAMPUS SKY ── */}
        <rect x="0" y="0" width={W} height="15" fill={sky.band0} />
        <rect x="0" y="15" width={W} height="15" fill={sky.band1} />
        <rect x="0" y="30" width={W} height="15" fill={sky.band2} />
        <rect x="0" y="45" width={W} height="11" fill={sky.band3} />
        <rect x="0" y="56" width={W} height="8" fill={sky.horizon} />
        <BayerDawnSeam y={15} topFill={sky.band0} bottomFill={sky.band1} width={W} keyPrefix="ac-s1" />
        <BayerDawnSeam y={30} topFill={sky.band1} bottomFill={sky.band2} width={W} keyPrefix="ac-s2" />
        <BayerDawnSeam y={45} topFill={sky.band2} bottomFill={sky.band3} width={W} keyPrefix="ac-s3" />
        <BayerDawnSeam y={56} topFill={sky.band3} bottomFill={sky.horizon} width={W} keyPrefix="ac-s4" />

        {/* Subtle golden-emerald dawn horizon shimmer */}
        <rect x="0" y="57" width={W} height="2" fill="#fbbf24" opacity={isQuietCampus ? 0.16 : 0.12} />
        <rect x="0" y="59" width={W} height="2" fill="#f59e0b" opacity={isQuietCampus ? 0.22 : 0.14} />
        <rect x="0" y="61" width={W} height="2" fill="#34d399" opacity="0.12" />

        {/* Subtle morning stars & soft dawn clouds */}
        {[22, 64, 146, 194, 242, 312, 344].map((sx, idx) => (
          <rect
            key={`ac-st-${sx}`}
            x={sx}
            y={4 + (idx % 4) * 3}
            width="1"
            height="1"
            fill={idx % 2 === 0 ? '#fef3c7' : '#bae6fd'}
            opacity={idx % 3 === 0 ? 0.72 : 0.45}
          />
        ))}
        {/* Delicate dawn clouds */}
        <g opacity="0.18">
          <rect x="136" y="13" width="38" height="3" fill="#e0f2fe" />
          <rect x="144" y="11" width="20" height="2" fill="#fef3c7" />
          <rect x="218" y="18" width="44" height="3" fill="#bae6fd" />
          <rect x="228" y="16" width="22" height="2" fill="#fde68a" />
          <rect x="296" y="11" width="32" height="2" fill="#e0f2fe" />
        </g>

        {/* ── 2. DISTANT TREELINE, BALL-STOP NETTING & YOUTH FLOODLIGHTS ── */}
        {[106, 124, 142, 160, 178, 196, 214, 232, 250, 268, 286, 304, 322, 340].map((rx, idx) => {
          const h = 14 + (idx % 3) * 3;
          return (
            <g key={`ac-far-${rx}`}>
              <rect x={rx} y={62 - h} width="18" height={h} fill="#072c2a" />
              <rect x={rx + 3} y={60 - h} width="12" height="2" fill="#0a3b36" />
              <rect x={rx + 6} y={59 - h} width="6" height="1" fill="#0f4e45" />
            </g>
          );
        })}

        {/* Youth Pitch Twin Lattice Floodlight Masts */}
        {[124, 284].map((fx) => (
          <g key={`ac-fl-${fx}`}>
            {/* Stepped pixel volumetric light cone (100% crispEdges native grid) */}
            <rect x={fx - 10} y="15" width="22" height="12" fill="#fef9c3" opacity={sky.beamAlpha} />
            <rect x={fx - 18} y="27" width="38" height="16" fill="#fef9c3" opacity={sky.beamAlpha * 0.85} />
            <rect x={fx - 28} y="43" width="58" height="20" fill="#fef9c3" opacity={sky.beamAlpha * 0.65} />
            {/* Lattice mast */}
            <rect x={fx - 1} y="15" width="1" height="47" fill="#334155" />
            <rect x={fx + 2} y="15" width="1" height="47" fill="#1e293b" />
            {[19, 26, 33, 40, 47, 54].map((ry) => (
              <g key={`ac-flr-${fx}-${ry}`}>
                <rect x={fx} y={ry} width="2" height="1" fill="#475569" />
                <rect x={fx} y={ry + 3} width="1" height="1" fill="#334155" />
                <rect x={fx + 1} y={ry + 4} width="1" height="1" fill="#334155" />
              </g>
            ))}
            {/* Floodlight lamp head */}
            <rect x={fx - 7} y="9" width="16" height="6" fill="#0f172a" />
            <rect x={fx - 6} y="10" width="14" height="4" fill="#1e293b" />
            <rect x={fx - 5} y="11" width="12" height="1" fill={sky.lampCore} />
            <rect x={fx - 5} y="12" width="12" height="1" fill="#fde68a" opacity={isQuietCampus ? 0.55 : 0.9} />
          </g>
        ))}

        {/* Midground Campus Pines & Iconic Academy Ball-Stop Mesh Fence */}
        {[114, 134, 154, 174, 194, 214, 234, 254, 294, 314, 334, 350].map((tx, idx) => {
          const h = 10 + (idx % 3) * 2;
          return (
            <g key={`ac-pine-${tx}`}>
              <rect x={tx} y={62 - h} width="14" height={h} fill={idx % 2 === 0 ? '#094330' : '#0b5039'} />
              <rect x={tx + 2} y={60 - h} width="10" height="2" fill="#0f6447" />
              <rect x={tx + 5} y={59 - h} width="4" height="1" fill="#157d59" />
            </g>
          );
        })}

        {/* Tall Ball-Stop Mesh Netting behind youth field (x=114..358, y=46..61) */}
        <g opacity="0.45">
          <rect x="114" y="46" width="244" height="1" fill="#64748b" />
          {[114, 148, 182, 216, 250, 284, 318, 352].map((px) => (
            <rect key={`netp-${px}`} x={px} y="46" width="1" height="15" fill="#475569" />
          ))}
          {[122, 130, 138, 156, 164, 172, 190, 198, 206, 224, 232, 240, 258, 266, 274, 292, 300, 308, 326, 334, 342].map((mx) => (
            <rect key={`netm-${mx}`} x={mx} y="47" width="1" height="13" fill="#94a3b8" opacity="0.24" />
          ))}
          <rect x="114" y="51" width="244" height="1" fill="#94a3b8" opacity="0.22" />
          <rect x="114" y="56" width="244" height="1" fill="#94a3b8" opacity="0.22" />
        </g>

        {/* ── 3. ACADEMY CLUBHOUSE BUILDING & CLUB COLOR FLAGS (Left, x=6..112) ── */}
        {/* 2-Story Modern Youth Academy Clubhouse (x=6..86, y=24..62) */}
        <rect x="5" y="24" width="82" height="38" fill={outline} />
        <rect x="6" y="25" width="80" height="37" fill="#131e30" />
        {/* Architectural Sloped Roof Overhang & Rooftop Skylight */}
        <rect x="4" y="23" width="84" height="2" fill="#273954" />
        <rect x="4" y="22" width="84" height="1" fill="#3a5072" />
        <rect x="14" y="20" width="18" height="2" fill="#1e293b" />
        <rect x="16" y="20" width="14" height="1" fill="#38bdf8" opacity="0.45" />
        {/* Club Primary/Secondary Fascia Stripe with 1px dark contrast border */}
        <rect x="6" y="27" width="80" height="1" fill={outline} />
        <rect x="6" y="28" width="80" height="3" fill={guarded.primary} />
        <rect x="6" y="31" width="80" height="1" fill={guarded.trim} />
        <rect x="6" y="32" width="80" height="1" fill={outline} />
        {/* Center Mini Crest Medallion on Clubhouse Facade */}
        <rect x="42" y="27" width="8" height="6" fill={outline} />
        <rect x="43" y="28" width="6" height="4" fill={guarded.primary} />
        <rect x="44" y="29" width="4" height="2" fill={guarded.trim} />
        <rect x="45" y="29" width="2" height="1" fill="#fbbf24" />
        {/* Upper Academy Dormitory & Classroom Windows */}
        {[10, 25, 53, 68].map((wx, idx) => (
          <g key={`ac-win-${wx}`}>
            <rect x={wx} y="35" width="12" height="9" fill="#091525" />
            <rect
              x={wx + 1}
              y="36"
              width="10"
              height="7"
              fill={idx % 2 === 0 ? '#34d399' : '#fbbf24'}
              opacity={isQuietCampus ? 0.2 : 0.34}
            />
            <rect x={wx + 1} y="36" width="4" height="1" fill="#f8fafc" opacity="0.55" />
            <rect x={wx + 5} y="36" width="1" height="7" fill="#1e293b" />
          </g>
        ))}
        {/* Lower Glass Scouting Lounge & Locker Entrance */}
        <rect x="10" y="48" width="32" height="13" fill="#091321" />
        <rect x="11" y="49" width="30" height="11" fill="#38bdf8" opacity={isQuietCampus ? 0.16 : 0.26} />
        <rect x="21" y="49" width="1" height="11" fill="#1e293b" />
        <rect x="31" y="49" width="1" height="11" fill="#1e293b" />
        <rect x="48" y="48" width="32" height="13" fill="#091321" />
        <rect x="49" y="49" width="30" height="11" fill="#fbbf24" opacity={isQuietCampus ? 0.14 : 0.24} />
        <rect x="63" y="49" width="1" height="11" fill="#1e293b" />
        {/* Warm wooden entrance canopy */}
        <rect x="8" y="47" width="36" height="1" fill={guarded.trim} />
        <rect x="46" y="47" width="36" height="1" fill="#10b981" opacity="0.85" />
        <rect x="6" y="61" width="80" height="1" fill={outline} />

        {/* Twin Campus Flagpoles (Main Club Pennant + Academy Emerald Banner) */}
        <rect x="92" y="13" width="1" height="49" fill="#94a3b8" />
        <rect x="91" y="12" width="3" height="2" fill="#e2e8f0" />
        {/* Waving Club Flag with 1px contrast outline */}
        <rect x="93" y="14" width="16" height="10" fill={outline} />
        <rect x="93" y="15" width="9" height="8" fill={guarded.primary} />
        <rect x="102" y="16" width="6" height="7" fill={guarded.primary} />
        <rect x="93" y="18" width="9" height="2" fill={guarded.trim} />
        <rect x="102" y="19" width="6" height="2" fill={guarded.trim} />
        <rect x="94" y="15" width="2" height="1" fill="#ffffff" opacity="0.32" />

        {/* Secondary Academy Emerald Pennant */}
        <rect x="110" y="21" width="1" height="41" fill="#64748b" />
        <rect x="109" y="20" width="3" height="1" fill="#cbd5e1" />
        <rect x="111" y="22" width="11" height="7" fill={outline} />
        <rect x="111" y="23" width="9" height="5" fill="#059669" />
        <rect x="111" y="25" width="9" height="1" fill="#a7f3d0" />

        {/* ── 4. PERIMETER RAILING & ACADEMY BOARDS ── */}
        <rect x="0" y="60" width={W} height="4" fill="#0c1522" />
        <rect x="0" y="60" width={W} height="1" fill="#334155" />
        {[118, 164, 210, 256, 302].map((bx, idx) => (
          <g key={`ac-bd-${bx}`}>
            <rect x={bx} y="61" width="32" height="3" fill={outline} />
            <rect
              x={bx + 1}
              y="61"
              width="30"
              height="2"
              fill={idx % 2 === 0 ? guarded.primary : '#059669'}
              opacity="0.9"
            />
            <rect
              x={bx + 1}
              y="63"
              width="30"
              height="1"
              fill={idx % 2 === 0 ? guarded.trim : '#6ee7b7'}
              opacity="0.72"
            />
          </g>
        ))}

        {/* ── 5. MOWED STRIPED YOUTH SMALL-SIDED PITCH ── */}
        <rect x="0" y="64" width={W} height="68" fill="#0d522c" />
        {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((sx) => (
          <rect key={`ac-gr-${sx}`} x={sx} y="64" width="18" height="68" fill="#126839" opacity="0.76" />
        ))}
        {/* Foreground depth shade */}
        <rect x="0" y="114" width={W} height="18" fill="#072c18" opacity="0.44" />
        {/* Crisp chalk lines & small-sided center circle + right penalty area */}
        <rect x="0" y="69" width={W} height="1" fill="#f8fafc" opacity="0.56" />
        <rect x="0" y="113" width={W} height="1" fill="#f8fafc" opacity="0.34" />
        <rect x="178" y="69" width="1" height="44" fill="#f8fafc" opacity="0.3" />
        <rect x="171" y="86" width="15" height="1" fill="#f8fafc" opacity="0.28" />
        <rect x="171" y="96" width="15" height="1" fill="#f8fafc" opacity="0.28" />
        <rect x="169" y="87" width="2" height="9" fill="#f8fafc" opacity="0.26" />
        <rect x="186" y="87" width="2" height="9" fill="#f8fafc" opacity="0.26" />
        {/* Penalty box chalk line near right mini-goal */}
        <rect x="286" y="75" width="1" height="28" fill="#f8fafc" opacity="0.3" />
        <rect x="286" y="75" width="60" height="1" fill="#f8fafc" opacity="0.28" />
        <rect x="286" y="102" width="60" height="1" fill="#f8fafc" opacity="0.28" />
        {/* Subtle 1px grass tuft flecks */}
        {[46, 84, 134, 166, 206, 248, 294, 332].map((gx, i) => (
          <rect
            key={`ac-tf-${gx}`}
            x={gx}
            y={73 + (i % 4) * 9}
            width="2"
            height="1"
            fill="#1b834b"
            opacity="0.48"
          />
        ))}

        {/* ── 6. YOUTH TRAINING PROPS (LADDER, CONES, BALL BASKET, 3D MINI-GOAL) ── */}
        {/* Agility Speed Ladder (foreground-left, x=60..96, y=103..110) */}
        <g>
          <rect x="60" y="110" width="36" height="1" fill="#042412" opacity="0.52" />
          <rect x="60" y="103" width="36" height="1" fill="#facc15" opacity="0.86" />
          <rect x="60" y="109" width="36" height="1" fill="#facc15" opacity="0.86" />
          {[60, 66, 72, 78, 84, 90, 95].map((lx) => (
            <rect key={`ac-ld-${lx}`} x={lx} y="103" width="1" height="7" fill="#eab308" opacity="0.9" />
          ))}
        </g>

        {/* Orange Slalom Drill Cones */}
        {[
          { x: 102, y: 97 },
          { x: 146, y: 104 },
          { x: 198, y: 103 },
          { x: 252, y: 98 },
        ].map((c, idx) => (
          <g key={`ac-cn-${idx}`}>
            <rect x={c.x} y={c.y + 4} width="6" height="1" fill="#042412" opacity="0.55" />
            <rect x={c.x} y={c.y + 3} width="5" height="1" fill="#9a3412" />
            <rect x={c.x + 1} y={c.y + 1} width="3" height="2" fill="#f97316" />
            <rect x={c.x + 2} y={c.y} width="1" height="1" fill="#fed7aa" />
          </g>
        ))}

        {/* Wire Football Basket (mid-right, x=268..283, y=85..97) */}
        <g>
          <rect x="268" y="96" width="15" height="2" fill="#042412" opacity="0.6" />
          <rect x="270" y="85" width="4" height="4" fill="#f8fafc" />
          <rect x="271" y="86" width="2" height="2" fill="#0f172a" />
          <rect x="276" y="85" width="4" height="4" fill="#f8fafc" />
          <rect x="277" y="86" width="2" height="2" fill="#0f172a" />
          <rect x="273" y="82" width="4" height="4" fill="#f8fafc" />
          <rect x="274" y="83" width="2" height="2" fill="#0f172a" />
          <rect x="268" y="88" width="15" height="8" fill="#1e293b" opacity="0.74" />
          <rect x="268" y="88" width="15" height="1" fill="#94a3b8" />
          <rect x="268" y="95" width="15" height="1" fill="#64748b" />
          {[268, 272, 276, 279, 282].map((wx) => (
            <rect key={`ac-bw-${wx}`} x={wx} y="88" width="1" height="8" fill="#94a3b8" opacity="0.85" />
          ))}
        </g>

        {/* 3D Perspective Mini Youth Goal (Right, x=298..342, y=73..96) */}
        <g>
          <rect x="300" y="95" width="42" height="3" fill="#042412" opacity="0.62" />
          {/* Rear depth frame */}
          <rect x="306" y="77" width="36" height="17" fill="#071e14" opacity="0.28" />
          <rect x="341" y="77" width="1" height="17" fill="#cbd5e1" opacity="0.58" />
          <rect x="306" y="77" width="36" height="1" fill="#cbd5e1" opacity="0.46" />
          {/* Crisp 1px net mesh */}
          {[305, 310, 315, 320, 325, 330, 335].map((nx) => (
            <rect key={`ac-gnx-${nx}`} x={nx} y="75" width="1" height="19" fill="#e2e8f0" opacity="0.24" />
          ))}
          {[79, 83, 87, 91].map((ny) => (
            <rect key={`ac-gny-${ny}`} x="302" y={ny} width="39" height="1" fill="#e2e8f0" opacity="0.22" />
          ))}
          {/* Front bright white posts & crossbar */}
          <rect x="300" y="73" width="36" height="2" fill="#f8fafc" />
          <rect x="300" y="75" width="36" height="1" fill="#cbd5e1" />
          <rect x="300" y="73" width="2" height="22" fill="#f8fafc" />
          <rect x="334" y="73" width="2" height="22" fill="#f8fafc" />
          {/* Right depth connector */}
          <rect x="336" y="75" width="3" height="1" fill="#cbd5e1" opacity="0.72" />
          <rect x="339" y="76" width="3" height="1" fill="#cbd5e1" opacity="0.72" />
        </g>

        {/* Right Corner Flag */}
        <rect x="350" y="61" width="1" height="12" fill="#e2e8f0" />
        <rect x="351" y="61" width="5" height="4" fill={outline} />
        <rect x="351" y="62" width="4" height="2" fill={guarded.primary} />

        {/* ── 7. DYNAMIC YOUTH PROSPECT PIXEL SPRITES (0..3) ── */}
        {visibleYouth.map((youth, idx) => {
          const slot = slotCoords[idx];
          if (!slot) return null;
          const traits = resolveYouthPortraitTraits(youth.id, youth.nationalityCode);
          const isBreakthrough = Boolean(youth.academyBreakthroughTag);
          const isGk = youth.position === 'GK';
          const kitTop = isGk
            ? traits.gkKitVariant === 'gold'
              ? '#eab308'
              : '#06b6d4'
            : guarded.primary;
          const kitTrim = isGk ? '#0f172a' : guarded.trim;
          const baseX = slot.x;
          const baseY = slot.y;

          return (
            <g key={youth.id}>
              {/* Supernova Breakthrough Subtle Gold-Emerald Pixel Spark Aura */}
              {isBreakthrough && (
                <g>
                  {/* Ground gold-emerald shimmer ring */}
                  <rect x={baseX - 3} y={baseY + 21} width="20" height="3" fill="#059669" opacity="0.4" />
                  <rect x={baseX - 1} y={baseY + 22} width="16" height="2" fill="#fbbf24" opacity="0.58" />
                  <rect x={baseX + 2} y={baseY + 22} width="10" height="1" fill="#fef08a" opacity="0.82" />
                  {/* Crisp 1px twinkling gold & emerald side sparks */}
                  <rect x={baseX - 4} y={baseY + 5} width="1" height="3" fill="#fbbf24" />
                  <rect x={baseX - 5} y={baseY + 6} width="3" height="1" fill="#fde68a" />
                  <rect x={baseX + 16} y={baseY + 3} width="1" height="3" fill="#34d399" />
                  <rect x={baseX + 15} y={baseY + 4} width="3" height="1" fill="#a7f3d0" />
                  {/* Overhead golden star glint */}
                  <rect x={baseX + 6} y={baseY - 6} width="1" height="3" fill="#fef08a" />
                  <rect x={baseX + 5} y={baseY - 5} width="3" height="1" fill="#fbbf24" />
                  <rect x={baseX + 1} y={baseY - 3} width="1" height="1" fill="#34d399" />
                  <rect x={baseX + 12} y={baseY - 2} width="1" height="1" fill="#fbbf24" />
                </g>
              )}

              {/* Turf Ground Shadow */}
              <rect x={baseX} y={baseY + 22} width="14" height="2" fill="#042412" opacity="0.72" />

              {slot.pose === 0 ? (
                /* POSE 0: Close-Control Slalom Dribble */
                <g>
                  {/* Head & Hair */}
                  <rect x={baseX + 4} y={baseY} width="7" height="8" fill={outline} />
                  <rect x={baseX + 4} y={baseY + 1} width="7" height="2" fill={traits.hair.base} />
                  <rect x={baseX + 5} y={baseY + 1} width="3" height="1" fill={traits.hair.highlight} />
                  <rect x={baseX + 5} y={baseY + 3} width="5" height="4" fill={traits.skin.base} />
                  <rect x={baseX + 5} y={baseY + 6} width="5" height="1" fill={traits.skin.shadow} />
                  <rect x={baseX + 6} y={baseY + 4} width="1" height="1" fill={outline} />
                  <rect x={baseX + 8} y={baseY + 4} width="1" height="1" fill={outline} />
                  {/* Club Jersey / Training Bib */}
                  <rect x={baseX + 2} y={baseY + 7} width="10" height="9" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 8} width="8" height="7" fill={kitTop} />
                  <rect x={baseX + 5} y={baseY + 8} width="4" height="1" fill={kitTrim} />
                  <rect x={baseX + 3} y={baseY + 10} width="8" height="2" fill={kitTrim} opacity="0.92" />
                  {/* Balance Arms */}
                  <rect x={baseX} y={baseY + 8} width="3" height="4" fill={outline} />
                  <rect x={baseX + 1} y={baseY + 9} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 11} y={baseY + 9} width="3" height="4" fill={outline} />
                  <rect x={baseX + 11} y={baseY + 10} width="2" height="2" fill={traits.skin.base} />
                  {/* Shorts & Dribbling Stride */}
                  <rect x={baseX + 2} y={baseY + 15} width="10" height="4" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 15} width="8" height="3" fill={kitTrim} />
                  <rect x={baseX + 2} y={baseY + 18} width="3" height="4" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 18} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 3} y={baseY + 20} width="2" height="1" fill={kitTop} />
                  <rect x={baseX + 2} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  <rect x={baseX + 8} y={baseY + 18} width="3" height="4" fill={outline} />
                  <rect x={baseX + 8} y={baseY + 18} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 9} y={baseY + 20} width="2" height="1" fill={kitTop} />
                  <rect x={baseX + 9} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  {/* Ball tucked at feet */}
                  <rect x={baseX + 13} y={baseY + 18} width="5" height="5" fill={outline} />
                  <rect x={baseX + 14} y={baseY + 19} width="3" height="3" fill="#f8fafc" />
                  <rect x={baseX + 15} y={baseY + 20} width="1" height="1" fill="#0f172a" />
                </g>
              ) : slot.pose === 1 ? (
                /* POSE 1: Technical Keepie-Uppie / Juggling (리프팅) */
                <g>
                  {/* Head tilted slightly toward floating ball */}
                  <rect x={baseX + 3} y={baseY} width="7" height="8" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 1} width="7" height="2" fill={traits.hair.base} />
                  <rect x={baseX + 4} y={baseY + 1} width="3" height="1" fill={traits.hair.highlight} />
                  <rect x={baseX + 4} y={baseY + 3} width="5" height="4" fill={traits.skin.base} />
                  <rect x={baseX + 4} y={baseY + 6} width="5" height="1" fill={traits.skin.shadow} />
                  <rect x={baseX + 5} y={baseY + 4} width="1" height="1" fill={outline} />
                  <rect x={baseX + 7} y={baseY + 4} width="1" height="1" fill={outline} />
                  {/* Upright Poised Torso */}
                  <rect x={baseX + 2} y={baseY + 7} width="9" height="9" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 8} width="7" height="7" fill={kitTop} />
                  <rect x={baseX + 5} y={baseY + 8} width="3" height="1" fill={kitTrim} />
                  <rect x={baseX + 3} y={baseY + 11} width="7" height="2" fill={kitTrim} opacity="0.92" />
                  {/* Outstretched Balance Arms */}
                  <rect x={baseX - 1} y={baseY + 8} width="3" height="3" fill={outline} />
                  <rect x={baseX} y={baseY + 9} width="2" height="1" fill={traits.skin.base} />
                  <rect x={baseX + 11} y={baseY + 8} width="3" height="3" fill={outline} />
                  <rect x={baseX + 11} y={baseY + 9} width="2" height="1" fill={traits.skin.base} />
                  {/* Shorts + Standing Left Leg + Raised Juggling Right Knee */}
                  <rect x={baseX + 2} y={baseY + 15} width="9" height="4" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 15} width="7" height="3" fill={kitTrim} />
                  {/* Planted leg */}
                  <rect x={baseX + 3} y={baseY + 18} width="3" height="4" fill={outline} />
                  <rect x={baseX + 4} y={baseY + 18} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 4} y={baseY + 20} width="2" height="1" fill={kitTop} />
                  <rect x={baseX + 3} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  {/* Raised juggling foot */}
                  <rect x={baseX + 9} y={baseY + 16} width="4" height="3" fill={outline} />
                  <rect x={baseX + 10} y={baseY + 17} width="2" height="1" fill={traits.skin.base} />
                  <rect x={baseX + 11} y={baseY + 17} width="2" height="2" fill="#0f172a" />
                  {/* Floating Juggled Ball + Crisp 1px Bounce Arc */}
                  <rect x={baseX + 12} y={baseY + 7} width="5" height="5" fill={outline} />
                  <rect x={baseX + 13} y={baseY + 8} width="3" height="3" fill="#f8fafc" />
                  <rect x={baseX + 14} y={baseY + 9} width="1" height="1" fill="#0f172a" />
                  <rect x={baseX + 14} y={baseY + 13} width="1" height="2" fill="#e2e8f0" opacity="0.55" />
                  <rect x={baseX + 14} y={baseY + 5} width="1" height="1" fill="#fef08a" opacity="0.65" />
                </g>
              ) : (
                /* POSE 2: High-Speed Sprint & Strike Prep toward Mini-Goal */
                <g>
                  {/* Head & Hair */}
                  <rect x={baseX + 4} y={baseY} width="7" height="8" fill={outline} />
                  <rect x={baseX + 4} y={baseY + 1} width="7" height="2" fill={traits.hair.base} />
                  <rect x={baseX + 5} y={baseY + 1} width="3" height="1" fill={traits.hair.highlight} />
                  <rect x={baseX + 5} y={baseY + 3} width="5" height="4" fill={traits.skin.base} />
                  <rect x={baseX + 5} y={baseY + 6} width="5" height="1" fill={traits.skin.shadow} />
                  <rect x={baseX + 6} y={baseY + 4} width="1" height="1" fill={outline} />
                  <rect x={baseX + 8} y={baseY + 4} width="1" height="1" fill={outline} />
                  {/* Forward-Leaning Sprint Torso */}
                  <rect x={baseX + 2} y={baseY + 7} width="10" height="9" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 8} width="8" height="7" fill={kitTop} />
                  <rect x={baseX + 5} y={baseY + 8} width="4" height="1" fill={kitTrim} />
                  <rect x={baseX + 3} y={baseY + 10} width="8" height="2" fill={kitTrim} opacity="0.92" />
                  {/* Pumping Arms */}
                  <rect x={baseX} y={baseY + 9} width="3" height="4" fill={outline} />
                  <rect x={baseX + 1} y={baseY + 10} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 11} y={baseY + 8} width="3" height="4" fill={outline} />
                  <rect x={baseX + 11} y={baseY + 9} width="2" height="2" fill={traits.skin.base} />
                  {/* Shorts & Wide Sprint Legs */}
                  <rect x={baseX + 2} y={baseY + 15} width="10" height="4" fill={outline} />
                  <rect x={baseX + 3} y={baseY + 15} width="8" height="3" fill={kitTrim} />
                  <rect x={baseX + 1} y={baseY + 18} width="3" height="4" fill={outline} />
                  <rect x={baseX + 2} y={baseY + 18} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 1} y={baseY + 20} width="2" height="1" fill={kitTop} />
                  <rect x={baseX} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  <rect x={baseX + 9} y={baseY + 18} width="3" height="4" fill={outline} />
                  <rect x={baseX + 9} y={baseY + 18} width="2" height="2" fill={traits.skin.base} />
                  <rect x={baseX + 10} y={baseY + 20} width="2" height="1" fill={kitTop} />
                  <rect x={baseX + 10} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  {/* Sprint turf kick-up flecks & rolling ball ahead */}
                  <rect x={baseX - 3} y={baseY + 20} width="2" height="1" fill="#86efac" opacity="0.6" />
                  <rect x={baseX - 6} y={baseY + 21} width="2" height="1" fill="#cbd5e1" opacity="0.4" />
                  <rect x={baseX + 16} y={baseY + 18} width="5" height="5" fill={outline} />
                  <rect x={baseX + 17} y={baseY + 19} width="3" height="3" fill="#f8fafc" />
                  <rect x={baseX + 18} y={baseY + 20} width="1" height="1" fill="#0f172a" />
                </g>
              )}
            </g>
          );
        })}

        {/* Quiet Academy Pitch when all prospects have been promoted (0 waiting) */}
        {isQuietCampus && (
          <g>
            <rect x="168" y="93" width="6" height="2" fill="#042412" opacity="0.6" />
            <rect x="168" y="88" width="6" height="6" fill={outline} />
            <rect x="169" y="89" width="4" height="4" fill="#f8fafc" />
            <rect x="170" y="90" width="2" height="2" fill="#0f172a" />

            <rect x="184" y="97" width="5" height="2" fill="#042412" opacity="0.55" />
            <rect x="184" y="93" width="5" height="5" fill={outline} />
            <rect x="185" y="94" width="3" height="3" fill="#f8fafc" />
            <rect x="186" y="95" width="1" height="1" fill="#0f172a" />
          </g>
        )}

        {/* ── 8. LIVE TOUCHLINE PIXEL MANAGER (`getManagerAvatarRects`) + SCOUTING CLIPBOARD ── */}
        <g>
          {/* Sideline shadow */}
          <rect x="21" y="108" width="18" height="3" fill="#042412" opacity="0.72" />
          <g transform="translate(16 76)">
            {managerSprite.rects.map((r, idx) => (
              <rect
                key={`ac-mgr-${idx}`}
                x={r.x}
                y={r.y}
                width={r.w}
                height={1}
                fill={r.fill}
              />
            ))}
          </g>
          {/* Crisp 1px Scouting Clipboard held at manager's side */}
          <rect x="41" y="91" width="8" height="9" fill={outline} />
          <rect x="42" y="92" width="6" height="7" fill="#92400e" />
          <rect x="43" y="91" width="4" height="1" fill="#cbd5e1" />
          <rect x="43" y="93" width="4" height="5" fill="#f8fafc" />
          <rect x="44" y="94" width="2" height="1" fill="#10b981" />
          <rect x="44" y="96" width="3" height="1" fill="#475569" />
        </g>
      </svg>

      {/* Clean Non-Overlapping HTML Bottom Strip: Slot Status + 3 Homegrown Perks */}
      <div className="border-t border-line bg-canvas px-3 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="h-3 w-1 rounded-xs bg-emerald-400 shrink-0" aria-hidden="true" />
            <h3 className="text-[11.5px] sm:text-xs font-extrabold text-slate-100 whitespace-nowrap">
              {clubName} 유스 아카데미
            </h3>
            <span
              className={`rounded border px-1.5 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${
                hasBreakthrough
                  ? 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                  : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
              }`}
            >
              {academyYouth.length} / {ACADEMY_MAX_SLOTS}명 대기
            </span>
          </div>

          <span className="text-[10px] sm:text-[10.5px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
            {isQuietCampus
              ? '다음 오프시즌 신입 3명 입단'
              : needsRelease
                ? '16명 보유 · 콜업 시 1군 1명 교체 방출'
                : `빈자리 ${16 - totalSquadCount}석 · 방출 없이 즉시 합류`}
          </span>
        </div>

        {/* 4 Core Homegrown Perks Strip */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line/70 pt-1.5 text-[10px] sm:text-[10.5px]">
          <span className="font-bold text-slate-500 whitespace-nowrap">성골 특전</span>
          <span className="inline-flex items-center gap-1 font-bold text-emerald-300 whitespace-nowrap">
            <Check className="w-3 h-3 shrink-0" />
            적응기 0
          </span>
          <span className="text-slate-700">·</span>
          <span className="inline-flex items-center gap-1 font-bold text-sky-300 whitespace-nowrap">
            <TrendingUp className="w-3 h-3 shrink-0" />
            훈련 +30% · 빠른 각성
          </span>
          <span className="text-slate-700">·</span>
          <span className="inline-flex items-center gap-1 font-bold text-amber-200 whitespace-nowrap">
            <Sparkles className="w-3 h-3 shrink-0" />
            유지·재계약 우대(84↓무료·85+50%)
          </span>
          <span className="text-slate-700">·</span>
          <span className="inline-flex items-center gap-1 font-bold text-slate-100 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F1F5F9] ring-1 ring-slate-200/70 shrink-0" />
            성골 유대(백금선)
          </span>
        </div>
      </div>
    </div>
  );
}
