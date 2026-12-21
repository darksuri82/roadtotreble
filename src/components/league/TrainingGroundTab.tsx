import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  UserMinus,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  buildPremonitionTriggerHint,
  evaluateFocusedDevConditionStatus,
  FOCUSED_DEVELOPMENT_MAX_OVR,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
  getAwakeningExpectedGainRange,
  isAwakeningRecordFromSeason,
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../../engine/awakeningEngine';
import { STAFF_COACH_DEV_FOCUSED_TRAINING_MULT } from '../../engine/staffCoachEngine';
import type {
  AwakeningPremonitionRecord,
  ChemistryResult,
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  StaffCoachId,
  UserClubProfile,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { PlayerSeasonStats } from '../../types/league';
import {
  formatPlayerRecordName,
  type Player,
  type PlayerAwakeningRecord,
} from '../../types/player';
import { getManagerAvatarRects } from '../common/PixelManagerAvatar';

interface TrainingGroundTabProps {
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation: FormationId;
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId | null;
  managerName?: string;
  managerAvatar?: ManagerAvatarConfig;
  userClub?: UserClubProfile;
  staffCoachId: StaffCoachId | null;
  focusedPlayerIds: string[];
  awakeningProgressByPlayerId: Record<string, number>;
  awakeningPremonitions: Record<string, AwakeningPremonitionRecord>;
  awakenedPlayers: Record<string, PlayerAwakeningRecord>;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  /** Current Dynasty season number (1..3) to separate this season's awakenings from prior seasons */
  currentSeasonNumber?: number;
  /** True when rendered inside History Story Mode (hides Dynasty offseason copy & enables Story focus resonance) */
  isStoryMode?: boolean;
  /** True when rendered inside Multiplayer League (hides Dynasty offseason copy) */
  isMultiplayer?: boolean;
  storyFocusPlayerIds?: string[];
  missionKeyPlayerIds?: string[];
  academyYouthCount?: number;
  hasAcademyBreakthrough?: boolean;
  onOpenAcademyTab?: () => void;
  editLocked?: boolean;
  onToggleFocusedPlayer: (playerId: string) => void;
  onInspectPlayer?: (playerId: string) => void;
}

const PACE_STYLE = {
  emerald: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  sky: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  slate: 'border-line text-slate-400',
} as const;

/** Compute perceived luminance (0..255) of a hex color for 1px contrast-outline guards */
function getHexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) || 0;
  const g = Number.parseInt(full.slice(2, 4), 16) || 0;
  const b = Number.parseInt(full.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** 4x4 Bayer ordered dither seam between two horizontal sky bands (native 1px grid) */
function BayerSkySeam({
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

/**
 * High-density 1px native-grid (360x132, crispEdges) Pixel Training Ground Diorama:
 * Bayer-dithered sky, distant cypress/pine treeline, club-colored pavilion & waving pennant,
 * lattice floodlights, perspective mowed pitch, 3D mini-goal, agility ladder, cones,
 * free-kick mannequins, ball basket, tactics board, live touchline Pixel Manager
 * (`getManagerAvatarRects`), and 0..2 dynamic trainees with premonition prism aura.
 */
function PixelTrainingGroundBanner({
  clubName,
  primary,
  secondary,
  managerAvatar,
  trainees,
}: {
  clubName: string;
  primary: string;
  secondary: string;
  managerAvatar: ManagerAvatarConfig;
  trainees: Array<{
    id: string;
    shortName: string;
    isPremonition: boolean;
  }>;
}) {
  const W = 360;
  const isQuietPitch = trainees.length === 0;
  const hasPremonition = trainees.some((t) => t.isPremonition);

  // 1px contrast-guard colors so very dark or very bright club kits never blend into sky/turf
  const primaryLum = getHexLuminance(primary);
  const secondaryLum = getHexLuminance(secondary);
  const kitOutline = '#070c14';
  const kitTrimHighlight =
    primaryLum < 55 && secondaryLum < 55
      ? '#cbd5e1'
      : secondaryLum < 45
        ? '#e2e8f0'
        : secondary;
  const flagTrim = primaryLum < 45 ? '#cbd5e1' : primary;

  const managerSprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: managerAvatar,
        clubPrimaryColor: primary,
        clubSecondaryColor: secondary,
      }),
    [managerAvatar, primary, secondary],
  );

  // Sky palette shifts between serene quiet twilight (0 trainees) and crisp floodlit evening (active)
  const sky = isQuietPitch
    ? {
        band0: '#070e1c',
        band1: '#0c192e',
        band2: '#132743',
        band3: '#1d3756',
        horizon: '#284562',
        beamOpacity: 0.032,
        lampCore: '#fde68a',
      }
    : {
        band0: '#050c19',
        band1: '#09172c',
        band2: '#0f2542',
        band3: '#143658',
        horizon: '#1a4768',
        beamOpacity: 0.068,
        lampCore: '#ffffff',
      };

  const skinTones = ['#f3c9a4', '#d8a378'];
  const skinShades = ['#d29a70', '#b3784f'];
  const hairTones = ['#151d2e', '#4c2612'];

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-[#060c16]">
      <svg
        viewBox="0 0 360 132"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-crisp block h-[120px] sm:h-[144px] w-full select-none"
        aria-hidden="true"
      >
        {/* ── 1. BAYER-DITHERED SKY & ATMOSPHERE ── */}
        <rect x="0" y="0" width={W} height="16" fill={sky.band0} />
        <rect x="0" y="16" width={W} height="16" fill={sky.band1} />
        <rect x="0" y="32" width={W} height="15" fill={sky.band2} />
        <rect x="0" y="47" width={W} height="10" fill={sky.band3} />
        <rect x="0" y="57" width={W} height="6" fill={sky.horizon} />
        <BayerSkySeam y={16} topFill={sky.band0} bottomFill={sky.band1} width={W} keyPrefix="s1" />
        <BayerSkySeam y={32} topFill={sky.band1} bottomFill={sky.band2} width={W} keyPrefix="s2" />
        <BayerSkySeam y={47} topFill={sky.band2} bottomFill={sky.band3} width={W} keyPrefix="s3" />
        <BayerSkySeam y={57} topFill={sky.band3} bottomFill={sky.horizon} width={W} keyPrefix="s4" />

        {/* Subtle warm dusk horizon glow when training ground is quiet (0 trainees) */}
        {isQuietPitch && (
          <g opacity="0.22">
            <rect x="0" y="58" width={W} height="2" fill="#fbbf24" />
            <rect x="0" y="60" width={W} height="2" fill="#f59e0b" opacity="0.65" />
          </g>
        )}

        {/* Crescent Moon (upper right) & crisp 1px starfield */}
        <g opacity={isQuietPitch ? 0.85 : 0.7}>
          <rect x="334" y="8" width="3" height="1" fill="#fef3c7" />
          <rect x="333" y="9" width="2" height="1" fill="#fef9c3" />
          <rect x="332" y="10" width="2" height="3" fill="#fef3c7" />
          <rect x="333" y="13" width="2" height="1" fill="#fde68a" />
          <rect x="334" y="14" width="3" height="1" fill="#fcd34d" />
        </g>
        {[24, 58, 114, 152, 198, 238, 294, 316].map((sx, idx) => (
          <rect
            key={`tgs-${sx}`}
            x={sx}
            y={5 + (idx % 4) * 3}
            width="1"
            height="1"
            fill={idx % 2 === 0 ? '#fef9c3' : '#bae6fd'}
            opacity={idx % 3 === 0 ? 0.8 : 0.55}
          />
        ))}
        {/* Layered wispy dusk pixel clouds */}
        <g opacity="0.14">
          <rect x="122" y="14" width="36" height="3" fill="#bae6fd" />
          <rect x="130" y="12" width="18" height="2" fill="#e0f2fe" />
          <rect x="206" y="18" width="42" height="3" fill="#bae6fd" />
          <rect x="216" y="16" width="20" height="2" fill="#e0f2fe" />
        </g>

        {/* ── 2. DISTANT CYPRESS RIDGE & TWIN LATTICE FLOODLIGHT TOWERS ── */}
        {[90, 108, 126, 144, 162, 180, 198, 216, 234, 252, 270, 292, 312, 332, 348].map((rx, idx) => {
          const h = 15 + (idx % 3) * 3;
          return (
            <g key={`far-tree-${rx}`}>
              <rect x={rx} y={62 - h} width="16" height={h} fill="#06282a" />
              <rect x={rx + 3} y={60 - h} width="10" height="2" fill="#083333" />
            </g>
          );
        })}

        {/* Twin Cross-Braced Floodlight Towers */}
        {[98, 274].map((fx) => (
          <g key={`tg-fl-${fx}`}>
            {/* Lattice mast */}
            <rect x={fx - 1} y="14" width="1" height="48" fill="#334155" />
            <rect x={fx + 2} y="14" width="1" height="48" fill="#1e293b" />
            {[18, 25, 32, 39, 46, 53].map((ry) => (
              <g key={`fl-r-${fx}-${ry}`}>
                <rect x={fx} y={ry} width="2" height="1" fill="#475569" />
                <rect x={fx} y={ry + 3} width="1" height="1" fill="#334155" />
                <rect x={fx + 1} y={ry + 4} width="1" height="1" fill="#334155" />
              </g>
            ))}
            {/* Angled LED floodlight head */}
            <rect x={fx - 8} y="7" width="18" height="7" fill="#0f172a" />
            <rect x={fx - 7} y="8" width="16" height="5" fill="#1e293b" />
            <rect x={fx - 6} y="9" width="14" height="1" fill={sky.lampCore} />
            <rect x={fx - 6} y="11" width="14" height="1" fill="#fef08a" opacity={isQuietPitch ? 0.6 : 0.95} />
            {/* Volumetric light beam */}
            <g shapeRendering="auto">
              <polygon
                points={`${fx - 7},14 ${fx + 9},14 ${fx + 54},92 ${fx - 52},92`}
                fill="#fef9c3"
                opacity={sky.beamOpacity}
              />
            </g>
          </g>
        ))}

        {/* ── 3. MIDGROUND TREELINE & MODERN CLUB TRAINING PAVILION + FLAG ── */}
        {/* Layered Pine Treeline (midground) */}
        {[106, 122, 138, 154, 170, 186, 202, 218, 234, 250, 290, 308, 326, 344].map((tx, idx) => {
          const h = 11 + (idx % 3) * 3;
          return (
            <g key={`pine-${tx}`}>
              <rect x={tx} y={62 - h} width="14" height={h} fill={idx % 2 === 0 ? '#073c2c' : '#094935'} />
              <rect x={tx + 2} y={60 - h} width="10" height="3" fill={idx % 2 === 0 ? '#0a523c' : '#0d6046'} />
              <rect x={tx + 5} y={58 - h} width="4" height="2" fill="#117153" />
            </g>
          );
        })}

        {/* 2-Story Club Training Pavilion (Left, x=8..76, y=28..62) */}
        <rect x="7" y="27" width="70" height="35" fill={kitOutline} />
        <rect x="8" y="28" width="68" height="34" fill="#131d2f" />
        {/* Rooftop cornice & HVAC detail */}
        <rect x="8" y="28" width="68" height="2" fill="#293954" />
        <rect x="14" y="24" width="12" height="4" fill="#1e293b" />
        <rect x="15" y="25" width="10" height="1" fill="#334155" />
        {/* Club Primary/Secondary Fascia Band with 1px dark contrast border */}
        <rect x="8" y="30" width="68" height="1" fill={kitOutline} />
        <rect x="8" y="31" width="68" height="3" fill={primary} />
        <rect x="8" y="34" width="68" height="1" fill={kitTrimHighlight} opacity="0.92" />
        <rect x="8" y="35" width="68" height="1" fill={kitOutline} />
        {/* Upper panoramic glass offices */}
        {[12, 27, 42, 57].map((wx, idx) => (
          <g key={`pav-u-${wx}`}>
            <rect x={wx} y="38" width="12" height="8" fill="#091829" />
            <rect
              x={wx + 1}
              y="39"
              width="10"
              height="6"
              fill={idx === 1 && !isQuietPitch ? '#fbbf24' : '#38bdf8'}
              opacity={idx === 1 && !isQuietPitch ? 0.34 : 0.38}
            />
            <rect x={wx + 1} y="39" width="4" height="1" fill="#e0f2fe" opacity="0.65" />
            <rect x={wx + 2} y="40" width="2" height="1" fill="#e0f2fe" opacity="0.35" />
          </g>
        ))}
        {/* Lower lobby & gym entrance */}
        <rect x="12" y="49" width="26" height="12" fill="#0a1322" />
        <rect x="13" y="50" width="24" height="10" fill="#fbbf24" opacity={isQuietPitch ? 0.14 : 0.28} />
        <rect x="24" y="50" width="1" height="10" fill="#1e293b" />
        <rect x="43" y="49" width="26" height="12" fill="#0a1322" />
        <rect x="44" y="50" width="24" height="10" fill="#38bdf8" opacity={isQuietPitch ? 0.15 : 0.26} />
        <rect x="55" y="50" width="1" height="10" fill="#1e293b" />
        {/* Club Entrance Canopy */}
        <rect x="10" y="48" width="30" height="1" fill={flagTrim} />
        <rect x="8" y="61" width="68" height="1" fill={kitOutline} />

        {/* Club Flagpole & Waving Club Pennant (x=80, y=13..62) */}
        <rect x="80" y="13" width="1" height="49" fill="#94a3b8" />
        <rect x="79" y="12" width="3" height="2" fill="#e2e8f0" />
        {/* Waving pennant with crisp 1px contrast outline */}
        <rect x="81" y="14" width="17" height="10" fill={kitOutline} />
        <rect x="81" y="15" width="9" height="8" fill={primary} />
        <rect x="90" y="16" width="7" height="7" fill={primary} />
        <rect x="81" y="18" width="9" height="2" fill={kitTrimHighlight} />
        <rect x="90" y="19" width="7" height="2" fill={kitTrimHighlight} />
        <rect x="82" y="15" width="2" height="1" fill="#ffffff" opacity="0.3" />

        {/* ── 4. PERIMETER FENCE & CLUB TRAINING BOARDS ── */}
        <rect x="0" y="60" width={W} height="4" fill="#0c1421" />
        <rect x="0" y="60" width={W} height="1" fill="#334155" />
        {[86, 134, 182, 230, 278, 326].map((bx) => (
          <g key={`bd-${bx}`}>
            <rect x={bx} y="61" width="28" height="3" fill={kitOutline} />
            <rect x={bx + 1} y="61" width="26" height="2" fill={primary} opacity="0.88" />
            <rect x={bx + 1} y="63" width="26" height="1" fill={kitTrimHighlight} opacity="0.7" />
          </g>
        ))}

        {/* ── 5. MOWED PERSPECTIVE TRAINING PITCH ── */}
        <rect x="0" y="64" width={W} height="68" fill="#0d4e2a" />
        {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((sx) => (
          <rect key={`grs-${sx}`} x={sx} y="64" width="18" height="68" fill="#126336" opacity="0.72" />
        ))}
        {/* Subtle depth turf shadow near bottom touchline */}
        <rect x="0" y="114" width={W} height="18" fill="#072c18" opacity="0.4" />
        {/* Crisp chalk touchlines & center circle */}
        <rect x="0" y="69" width={W} height="1" fill="#f8fafc" opacity="0.55" />
        <rect x="0" y="113" width={W} height="1" fill="#f8fafc" opacity="0.34" />
        <rect x="180" y="69" width="1" height="44" fill="#f8fafc" opacity="0.3" />
        {/* Pixelated center circle arc */}
        <rect x="173" y="86" width="15" height="1" fill="#f8fafc" opacity="0.28" />
        <rect x="173" y="96" width="15" height="1" fill="#f8fafc" opacity="0.28" />
        <rect x="171" y="87" width="2" height="9" fill="#f8fafc" opacity="0.26" />
        <rect x="188" y="87" width="2" height="9" fill="#f8fafc" opacity="0.26" />
        {/* Subtle 1px turf texture flecks */}
        {[28, 66, 118, 152, 206, 258, 304].map((gx, i) => (
          <rect
            key={`tf-${gx}`}
            x={gx}
            y={74 + (i % 4) * 9}
            width="2"
            height="1"
            fill="#1a7d47"
            opacity="0.45"
          />
        ))}

        {/* ── 6. RICH 1PX TRAINING PROPS ── */}
        {/* 3D Perspective Mini Training Goal (left, x=14..54, y=71..94) */}
        <g>
          {/* Turf shadow */}
          <rect x="14" y="93" width="40" height="3" fill="#052915" opacity="0.62" />
          {/* Rear depth frame & net cavity */}
          <rect x="14" y="75" width="34" height="17" fill="#071e14" opacity="0.28" />
          <rect x="14" y="75" width="1" height="17" fill="#cbd5e1" opacity="0.55" />
          <rect x="14" y="75" width="34" height="1" fill="#cbd5e1" opacity="0.45" />
          {/* Fine 1px net mesh */}
          {[20, 25, 30, 35, 40, 45].map((nx) => (
            <rect key={`gnx-${nx}`} x={nx} y="73" width="1" height="19" fill="#e2e8f0" opacity="0.24" />
          ))}
          {[77, 81, 85, 89].map((ny) => (
            <rect key={`gny-${ny}`} x="15" y={ny} width="35" height="1" fill="#e2e8f0" opacity="0.22" />
          ))}
          {/* Front bright white posts & crossbar */}
          <rect x="18" y="71" width="34" height="2" fill="#f8fafc" />
          <rect x="18" y="73" width="34" height="1" fill="#cbd5e1" />
          <rect x="18" y="71" width="2" height="22" fill="#f8fafc" />
          <rect x="50" y="71" width="2" height="22" fill="#f8fafc" />
          {/* Top-left depth connector */}
          <rect x="15" y="73" width="3" height="1" fill="#cbd5e1" opacity="0.7" />
          <rect x="14" y="74" width="2" height="1" fill="#cbd5e1" opacity="0.7" />
        </g>

        {/* Agility Speed Ladder (foreground-left, x=62..100, y=97..105) */}
        <g>
          <rect x="62" y="105" width="38" height="1" fill="#052915" opacity="0.5" />
          <rect x="62" y="97" width="38" height="1" fill="#facc15" opacity="0.82" />
          <rect x="62" y="103" width="38" height="1" fill="#facc15" opacity="0.82" />
          {[62, 68, 74, 80, 86, 92, 99].map((lx) => (
            <rect key={`ld-${lx}`} x={lx} y="97" width="1" height="7" fill="#eab308" opacity="0.88" />
          ))}
        </g>

        {/* Slalom Drill Cones */}
        {[
          { x: 112, y: 97 },
          { x: 164, y: 103 },
          { x: 214, y: 101 },
          { x: 254, y: 96 },
        ].map((c, idx) => (
          <g key={`cn-${idx}`}>
            <rect x={c.x} y={c.y + 4} width="6" height="1" fill="#052915" opacity="0.55" />
            <rect x={c.x} y={c.y + 3} width="5" height="1" fill="#9a3412" />
            <rect x={c.x + 1} y={c.y + 1} width="3" height="2" fill="#f97316" />
            <rect x={c.x + 2} y={c.y} width="1" height="1" fill="#fed7aa" />
          </g>
        ))}

        {/* Free-Kick Wall Mannequins (mid-right, x=228 & x=242, y=68..89) */}
        {[228, 242].map((mx, idx) => {
          const bodyColor = idx === 0 ? '#facc15' : '#38bdf8';
          const bodyShade = idx === 0 ? '#ca8a04' : '#0284c7';
          return (
            <g key={`man-${mx}`}>
              <rect x={mx + 1} y="88" width="8" height="2" fill="#052915" opacity="0.62" />
              {/* Spring steel prongs */}
              <rect x={mx + 3} y="84" width="1" height="4" fill="#94a3b8" />
              <rect x={mx + 6} y="84" width="1" height="4" fill="#94a3b8" />
              {/* Outlined mannequin silhouette */}
              <rect x={mx + 2} y="68" width="6" height="5" fill={kitOutline} />
              <rect x={mx + 3} y="69" width="4" height="3" fill={bodyColor} />
              <rect x={mx + 1} y="73" width="8" height="11" fill={kitOutline} />
              <rect x={mx + 2} y="74" width="6" height="9" fill={bodyColor} />
              <rect x={mx + 2} y="80" width="6" height="3" fill={bodyShade} />
              <rect x={mx + 3} y="75" width="2" height="1" fill="#ffffff" opacity="0.45" />
            </g>
          );
        })}

        {/* Soccer Ball Basket / Wire Cage (x=264..279, y=85..97) */}
        <g>
          <rect x="264" y="96" width="15" height="2" fill="#052915" opacity="0.6" />
          {/* Balls stacked inside */}
          <rect x="266" y="85" width="4" height="4" fill="#f8fafc" />
          <rect x="267" y="86" width="2" height="2" fill="#0f172a" />
          <rect x="272" y="85" width="4" height="4" fill="#f8fafc" />
          <rect x="273" y="86" width="2" height="2" fill="#0f172a" />
          <rect x="269" y="82" width="4" height="4" fill="#f8fafc" />
          <rect x="270" y="83" width="2" height="2" fill="#0f172a" />
          {/* Wire mesh rim & bars */}
          <rect x="264" y="88" width="15" height="8" fill="#1e293b" opacity="0.72" />
          <rect x="264" y="88" width="15" height="1" fill="#94a3b8" />
          <rect x="264" y="95" width="15" height="1" fill="#64748b" />
          {[264, 268, 272, 275, 278].map((wx) => (
            <rect key={`bw-${wx}`} x={wx} y="88" width="1" height="8" fill="#94a3b8" opacity="0.85" />
          ))}
        </g>

        {/* Tactical Whiteboard Easel (right touchline, x=285..309, y=73..99) */}
        <g>
          <rect x="287" y="98" width="20" height="2" fill="#052915" opacity="0.58" />
          {/* Easel tripod legs */}
          <rect x="290" y="90" width="2" height="8" fill="#64748b" />
          <rect x="302" y="90" width="2" height="8" fill="#64748b" />
          <rect x="296" y="90" width="2" height="7" fill="#475569" />
          {/* Board frame & pitch graphic */}
          <rect x="285" y="73" width="24" height="17" fill="#0f172a" />
          <rect x="286" y="74" width="22" height="15" fill="#14532d" />
          <rect x="287" y="75" width="20" height="13" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.4" />
          <rect x="297" y="75" width="1" height="13" fill="#86efac" opacity="0.32" />
          {/* Formation magnets & tactical arrow */}
          <rect x="289" y="78" width="2" height="2" fill="#fde047" />
          <rect x="294" y="83" width="2" height="2" fill="#38bdf8" />
          <rect x="300" y="78" width="2" height="2" fill="#fb7185" />
          <rect x="303" y="83" width="2" height="2" fill="#fb7185" />
          <rect x="291" y="79" width="7" height="1" fill="#ffffff" opacity="0.7" />
        </g>

        {/* ── 7. DYNAMIC PIXEL TRAINEES (0, 1, or 2) ── */}
        {trainees.map((t, idx) => {
          const isShootingPose = idx === 0;
          const baseX = trainees.length === 1 ? 156 : idx === 0 ? 124 : 188;
          const baseY = idx === 0 ? 73 : 76;
          const skin = skinTones[idx % skinTones.length];
          const skinSh = skinShades[idx % skinShades.length];
          const hair = hairTones[idx % hairTones.length];

          return (
            <g key={t.id}>
              {/* ⚡ Premonition Violet-Cyan Pixel Energy Aura & Sparks */}
              {t.isPremonition && (
                <g>
                  {/* Concentric pixel ground aura ring under boots */}
                  <rect x={baseX - 4} y={baseY + 21} width="22" height="4" fill="#7c3aed" opacity="0.36" />
                  <rect x={baseX - 2} y={baseY + 22} width="18" height="2" fill="#22d3ee" opacity="0.58" />
                  <rect x={baseX + 1} y={baseY + 22} width="12" height="1" fill="#a5f3fc" opacity="0.85" />
                  {/* Vertical pixel energy pillars & crackling lightning arcs */}
                  <rect x={baseX - 5} y={baseY + 4} width="1" height="5" fill="#22d3ee" opacity="0.9" />
                  <rect x={baseX - 4} y={baseY + 8} width="1" height="4" fill="#c084fc" opacity="0.85" />
                  <rect x={baseX + 17} y={baseY + 3} width="1" height="5" fill="#c084fc" opacity="0.9" />
                  <rect x={baseX + 16} y={baseY + 7} width="1" height="4" fill="#67e8f9" opacity="0.85" />
                  {/* Overhead prism spark crown */}
                  <rect x={baseX + 5} y={baseY - 6} width="2" height="2" fill="#67e8f9" />
                  <rect x={baseX + 6} y={baseY - 8} width="1" height="2" fill="#ffffff" />
                  <rect x={baseX - 1} y={baseY - 3} width="2" height="1" fill="#c084fc" opacity="0.85" />
                  <rect x={baseX + 12} y={baseY - 4} width="2" height="1" fill="#67e8f9" opacity="0.85" />
                </g>
              )}

              {/* Ground Shadow */}
              <rect x={baseX} y={baseY + 22} width="14" height="2" fill="#042412" opacity="0.72" />

              {isShootingPose ? (
                /* POSE A: Dynamic Ball Control / Curling Strike toward Mini-Goal */
                <g>
                  {/* Head & Hair with 1px dark contrast outline */}
                  <rect x={baseX + 3} y={baseY} width="7" height="8" fill={kitOutline} />
                  <rect x={baseX + 3} y={baseY + 1} width="7" height="2" fill={hair} />
                  <rect x={baseX + 4} y={baseY + 3} width="5" height="4" fill={skin} />
                  <rect x={baseX + 4} y={baseY + 6} width="5" height="1" fill={skinSh} />
                  <rect x={baseX + 4} y={baseY + 4} width="1" height="1" fill={kitOutline} />
                  <rect x={baseX + 6} y={baseY + 4} width="1" height="1" fill={kitOutline} />

                  {/* Torso leaning forward in strike motion */}
                  <rect x={baseX + 1} y={baseY + 7} width="10" height="9" fill={kitOutline} />
                  <rect x={baseX + 2} y={baseY + 8} width="8" height="7" fill={primary} />
                  {/* Contrast collar & chest stripe */}
                  <rect x={baseX + 4} y={baseY + 8} width="4" height="1" fill={kitTrimHighlight} />
                  <rect x={baseX + 2} y={baseY + 10} width="8" height="2" fill={kitTrimHighlight} opacity="0.92" />
                  {/* Raised balance arms */}
                  <rect x={baseX - 1} y={baseY + 8} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX} y={baseY + 9} width="2" height="2" fill={skin} />
                  <rect x={baseX + 10} y={baseY + 9} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 10} y={baseY + 10} width="2" height="2" fill={skin} />

                  {/* Shorts + Planted Leg + Striking Leg */}
                  <rect x={baseX + 1} y={baseY + 15} width="10" height="4" fill={kitOutline} />
                  <rect x={baseX + 2} y={baseY + 15} width="8" height="3" fill={kitTrimHighlight} />
                  {/* Striking left leg forward toward ball */}
                  <rect x={baseX} y={baseY + 18} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 1} y={baseY + 18} width="2" height="2" fill={skin} />
                  <rect x={baseX + 1} y={baseY + 20} width="2" height="1" fill={primary} />
                  <rect x={baseX - 1} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  {/* Planted trailing leg */}
                  <rect x={baseX + 7} y={baseY + 18} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 8} y={baseY + 18} width="2" height="2" fill={skin} />
                  <rect x={baseX + 8} y={baseY + 20} width="2" height="1" fill={primary} />
                  <rect x={baseX + 8} y={baseY + 21} width="3" height="2" fill="#0f172a" />

                  {/* Struck Football + Crisp 1px Motion Arc toward Mini-Goal */}
                  <rect x={baseX - 8} y={baseY + 17} width="5" height="5" fill={kitOutline} />
                  <rect x={baseX - 7} y={baseY + 18} width="3" height="3" fill="#f8fafc" />
                  <rect x={baseX - 6} y={baseY + 19} width="1" height="1" fill="#0f172a" />
                  <rect x={baseX - 12} y={baseY + 16} width="3" height="1" fill="#f8fafc" opacity="0.6" />
                  <rect x={baseX - 15} y={baseY + 15} width="2" height="1" fill="#cbd5e1" opacity="0.38" />
                </g>
              ) : (
                /* POSE B: High-Speed Sprint & Agility Dribble Drill */
                <g>
                  {/* Head & Hair */}
                  <rect x={baseX + 4} y={baseY} width="7" height="8" fill={kitOutline} />
                  <rect x={baseX + 4} y={baseY + 1} width="7" height="2" fill={hair} />
                  <rect x={baseX + 5} y={baseY + 3} width="5" height="4" fill={skin} />
                  <rect x={baseX + 5} y={baseY + 6} width="5" height="1" fill={skinSh} />
                  <rect x={baseX + 6} y={baseY + 4} width="1" height="1" fill={kitOutline} />
                  <rect x={baseX + 8} y={baseY + 4} width="1" height="1" fill={kitOutline} />

                  {/* Forward Sprint Torso */}
                  <rect x={baseX + 2} y={baseY + 7} width="10" height="9" fill={kitOutline} />
                  <rect x={baseX + 3} y={baseY + 8} width="8" height="7" fill={primary} />
                  <rect x={baseX + 5} y={baseY + 8} width="4" height="1" fill={kitTrimHighlight} />
                  <rect x={baseX + 3} y={baseY + 10} width="8" height="2" fill={kitTrimHighlight} opacity="0.92" />
                  {/* Pumping sprint arms */}
                  <rect x={baseX} y={baseY + 9} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 1} y={baseY + 10} width="2" height="2" fill={skin} />
                  <rect x={baseX + 11} y={baseY + 8} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 11} y={baseY + 9} width="2" height="2" fill={skin} />

                  {/* Shorts & Wide Striding Sprint Legs */}
                  <rect x={baseX + 2} y={baseY + 15} width="10" height="4" fill={kitOutline} />
                  <rect x={baseX + 3} y={baseY + 15} width="8" height="3" fill={kitTrimHighlight} />
                  {/* Trailing push-off leg */}
                  <rect x={baseX + 1} y={baseY + 18} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 2} y={baseY + 18} width="2" height="2" fill={skin} />
                  <rect x={baseX + 1} y={baseY + 20} width="2" height="1" fill={primary} />
                  <rect x={baseX} y={baseY + 21} width="3" height="2" fill="#0f172a" />
                  {/* Leading stride leg */}
                  <rect x={baseX + 9} y={baseY + 18} width="3" height="4" fill={kitOutline} />
                  <rect x={baseX + 9} y={baseY + 18} width="2" height="2" fill={skin} />
                  <rect x={baseX + 10} y={baseY + 20} width="2" height="1" fill={primary} />
                  <rect x={baseX + 10} y={baseY + 21} width="3" height="2" fill="#0f172a" />

                  {/* Turf sprint kick-up dust flecks + ball ahead */}
                  <rect x={baseX - 3} y={baseY + 20} width="2" height="1" fill="#86efac" opacity="0.55" />
                  <rect x={baseX - 6} y={baseY + 21} width="2" height="1" fill="#cbd5e1" opacity="0.4" />
                  <rect x={baseX + 15} y={baseY + 18} width="5" height="5" fill={kitOutline} />
                  <rect x={baseX + 16} y={baseY + 19} width="3" height="3" fill="#f8fafc" />
                  <rect x={baseX + 17} y={baseY + 20} width="1" height="1" fill="#0f172a" />
                </g>
              )}
            </g>
          );
        })}

        {/* Quiet Empty Pitch Match Balls when 0 trainees assigned */}
        {isQuietPitch && (
          <g>
            <rect x="171" y="93" width="6" height="2" fill="#042412" opacity="0.6" />
            <rect x="171" y="88" width="6" height="6" fill={kitOutline} />
            <rect x="172" y="89" width="4" height="4" fill="#f8fafc" />
            <rect x="173" y="90" width="2" height="2" fill="#0f172a" />

            <rect x="186" y="96" width="5" height="2" fill="#042412" opacity="0.55" />
            <rect x="186" y="92" width="5" height="5" fill={kitOutline} />
            <rect x="187" y="93" width="3" height="3" fill="#f8fafc" />
            <rect x="188" y="94" width="1" height="1" fill="#0f172a" />
          </g>
        )}

        {/* ── 8. LIVE TOUCHLINE PIXEL MANAGER (`getManagerAvatarRects`) ── */}
        <g>
          {/* Touchline turf shadow */}
          <rect x="323" y="108" width="18" height="3" fill="#042412" opacity="0.72" />
          <g transform="translate(318 76)">
            {managerSprite.rects.map((r, idx) => (
              <rect
                key={`tg-mgr-${idx}`}
                x={r.x}
                y={r.y}
                width={r.w}
                height={1}
                fill={r.fill}
              />
            ))}
          </g>
        </g>
      </svg>

      {/* Clean HTML Footer Caption Bar (never overlaps pixel diorama) */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas px-2.5 sm:px-3 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="h-2.5 w-1 rounded-xs bg-emerald-400 shrink-0" aria-hidden="true" />
          <span className="text-[10px] sm:text-[10.5px] font-extrabold text-emerald-200 whitespace-nowrap shrink-0">
            {clubName} 훈련장
          </span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <span className="hidden sm:inline truncate text-[10px] font-semibold text-slate-400">
            {trainees.length === 0
              ? '선수를 투입하면 훈련 시작'
              : hasPremonition
                ? '잠재력 꿈틀 · 실전 활약 시 각성'
                : '포지션·시너지가 효율에 반영'}
          </span>
        </div>
        {trainees.length > 0 && (
          <span
            className={`inline-flex items-center gap-1 rounded border bg-raised px-1.5 py-0.5 text-[9.5px] font-bold whitespace-nowrap shrink-0 ${
              hasPremonition
                ? 'border-cyan-400/45 text-cyan-200'
                : 'border-line text-slate-200'
            }`}
          >
            {trainees
              .map((t) => (t.isPremonition ? `⚡${t.shortName}` : t.shortName))
              .join(' · ')}
          </span>
        )}
      </div>
    </div>
  );
}

export function TrainingGroundTab({
  starters,
  bench,
  formation,
  chemistry,
  managerTraitId,
  managerAvatar = DEFAULT_MANAGER_AVATAR,
  userClub,
  staffCoachId,
  focusedPlayerIds,
  awakeningProgressByPlayerId,
  awakeningPremonitions,
  awakenedPlayers,
  allPlayerStats,
  currentSeasonNumber = 1,
  isStoryMode = false,
  isMultiplayer = false,
  storyFocusPlayerIds,
  missionKeyPlayerIds,
  academyYouthCount,
  hasAcademyBreakthrough = false,
  onOpenAcademyTab,
  editLocked = false,
  onToggleFocusedPlayer,
  onInspectPlayer,
}: TrainingGroundTabProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  const storyFocusSet = useMemo(
    () => new Set(storyFocusPlayerIds ?? []),
    [storyFocusPlayerIds],
  );
  const missionKeySet = useMemo(
    () => new Set(missionKeyPlayerIds ?? []),
    [missionKeyPlayerIds],
  );

  const squadEntries = useMemo(() => {
    const list: Array<{
      player: Player;
      slotIndex: number | null;
      isStarter: boolean;
    }> = [];
    starters.forEach((p, idx) => {
      if (p) list.push({ player: p, slotIndex: idx, isStarter: true });
    });
    bench.forEach((p) => {
      if (p) list.push({ player: p, slotIndex: null, isStarter: false });
    });

    return list.map((item) => {
      const st =
        allPlayerStats[item.player.id] ??
        allPlayerStats[`user::${item.player.id}`];
      const slotSyn =
        item.slotIndex !== null
          ? (chemistry.slotSynergies[item.slotIndex] ?? null)
          : null;
      const isStoryFocus = storyFocusSet.has(item.player.id);
      const isMissionKey = missionKeySet.has(item.player.id);
      const cond = evaluateFocusedDevConditionStatus({
        player: item.player,
        slotIndex: item.slotIndex,
        formation,
        slotSynergy: slotSyn,
        managerTraitId,
        staffCoachId,
        seasonAvgRating: st?.avgRating ?? 0,
        isStoryFocus,
      });
      const eligible = isEligibleForFocusedDevelopment(
        item.player,
        awakenedPlayers,
      );
      const isFocused = focusedPlayerIds.includes(item.player.id);
      const premonition = awakeningPremonitions[item.player.id] ?? null;
      const seasonAwakeningRec = awakenedPlayers[item.player.id] ?? null;
      const awakeningRec =
        item.player.awakening ?? seasonAwakeningRec ?? null;
      // v11.3.0: the season stamp decides, never mere presence in the (reload-sensitive) season map
      const isAwakenedThisSeason = isAwakeningRecordFromSeason(
        awakeningRec,
        currentSeasonNumber,
      );
      const isAwakenedPriorSeason = Boolean(
        awakeningRec && !isAwakenedThisSeason,
      );
      const progress = Math.min(
        PREMONITION_PROGRESS_THRESHOLD,
        Math.max(0, awakeningProgressByPlayerId[item.player.id] ?? 0),
      );
      const gainRange = getAwakeningExpectedGainRange(item.player.ovr);
      const gainText =
        gainRange.max > 0
          ? gainRange.min === gainRange.max
            ? `+${gainRange.min}`
            : `+${gainRange.min}~+${gainRange.max}`
          : '';
      return {
        ...item,
        stats: st,
        cond,
        eligible,
        isFocused,
        isStoryFocus,
        isMissionKey,
        premonition,
        awakeningRec,
        isAwakenedThisSeason,
        isAwakenedPriorSeason,
        progress,
        gainText,
      };
    });
  }, [
    starters,
    bench,
    formation,
    chemistry.slotSynergies,
    managerTraitId,
    staffCoachId,
    focusedPlayerIds,
    awakeningProgressByPlayerId,
    awakeningPremonitions,
    awakenedPlayers,
    allPlayerStats,
    currentSeasonNumber,
    storyFocusSet,
    missionKeySet,
  ]);

  const activeTrainees = useMemo(
    () =>
      focusedPlayerIds
        .map((id) => squadEntries.find((e) => e.player.id === id))
        .filter((e): e is NonNullable<typeof e> => Boolean(e)),
    [focusedPlayerIds, squadEntries],
  );

  const eligibleCandidates = useMemo(
    () =>
      squadEntries
        .filter((e) => e.eligible && !e.isFocused)
        .sort((a, b) => {
          // Story Mode mission/focus protagonists appear first
          if (a.isMissionKey !== b.isMissionKey) return a.isMissionKey ? -1 : 1;
          if (a.isStoryFocus !== b.isStoryFocus) return a.isStoryFocus ? -1 : 1;
          // Recommended gems (<= 84) appear ahead of late-80s hard-mode (85~89)
          if (a.cond.isHighOvrHardMode !== b.cond.isHighOvrHardMode) {
            return a.cond.isHighOvrHardMode ? 1 : -1;
          }
          if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
          if (a.cond.metCoreCount !== b.cond.metCoreCount) {
            return b.cond.metCoreCount - a.cond.metCoreCount;
          }
          if (a.progress !== b.progress) return b.progress - a.progress;
          return b.player.ovr - a.player.ovr;
        }),
    [squadEntries],
  );

  const awakenedList = useMemo(
    () => squadEntries.filter((e) => e.isAwakenedThisSeason),
    [squadEntries],
  );

  const priorAwakenedList = useMemo(
    () => squadEntries.filter((e) => e.isAwakenedPriorSeason),
    [squadEntries],
  );

  const isSlotsFull = activeTrainees.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS;
  const clubPrimary = userClub?.primaryColor ?? '#10b981';
  const clubSecondary = userClub?.secondaryColor ?? '#0f172a';
  const clubName = userClub?.name ?? '구단';

  return (
    <div className="space-y-3 break-keep">
      {/* Pixel Training Ground Visual Scene */}
      <PixelTrainingGroundBanner
        clubName={clubName}
        primary={clubPrimary}
        secondary={clubSecondary}
        managerAvatar={managerAvatar}
        trainees={activeTrainees.map((t) => ({
          id: t.player.id,
          shortName: t.player.name.split(' ').slice(-1)[0] || t.player.name,
          isPremonition: Boolean(t.premonition),
        }))}
      />

      {/* Sleek Slot Status + Always-Clear 3-Step Micro Summary + Guide Toggle */}
      <div className="rounded-lg bg-canvas px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="hud-title hud-title--mono whitespace-nowrap">
              집중 훈련 슬롯
            </span>
            <span className="hud-chip border-teal-400/35 bg-teal-500/15 text-teal-200 whitespace-nowrap">
              {activeTrainees.length} / {MAX_FOCUSED_DEVELOPMENT_PLAYERS}
            </span>
            {staffCoachId === 'sys_potential_dev' && (
              <span className="rounded border border-orange-400/40 bg-orange-500/15 px-1.5 py-px text-[10px] font-extrabold text-orange-200 tabular-nums whitespace-nowrap">
                코치 가속 ×{STAFF_COACH_DEV_FOCUSED_TRAINING_MULT}
              </span>
            )}
            {onOpenAcademyTab && typeof academyYouthCount === 'number' && (
              <button
                type="button"
                onClick={onOpenAcademyTab}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-extrabold tabular-nums whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  hasAcademyBreakthrough
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20'
                }`}
              >
                {hasAcademyBreakthrough ? '★ 아카데미 급부상' : '유스 아카데미'} ({academyYouthCount}/3)
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            className="btn-ghost whitespace-nowrap min-h-8 gap-1 rounded-md px-2.5 py-1 text-[10.5px] hover:border-sky-400/50 hover:text-sky-200"
          >
            <Info className="w-3 h-3 text-sky-300" />
            <span>육성·각성 시스템 안내</span>
            {guideOpen ? (
              <ChevronUp className="w-3 h-3 text-slate-400" />
            ) : (
              <ChevronDown className="w-3 h-3 text-slate-400" />
            )}
          </button>
        </div>

        {/* Ultra-clean 1-line 3-step arc always scannable without clutter */}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-2 text-[10px] text-slate-400">
          <span className="font-bold text-teal-300 whitespace-nowrap">
            ① 훈련 투입(≤{FOCUSED_DEVELOPMENT_MAX_OVR})
          </span>
          <ArrowRight className="w-2.5 h-2.5 text-slate-600 shrink-0" />
          <span className="font-bold text-violet-300 whitespace-nowrap">
            ② ⚡잠재력 꿈틀
          </span>
          <ArrowRight className="w-2.5 h-2.5 text-slate-600 shrink-0" />
          <span className="font-bold text-rose-300 whitespace-nowrap">
            ③ 🔥영구 각성
          </span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-300">
            핵심: <strong className="text-white">주포지션 · 감독궁합 · 시너지 연결 {AWAKENING_FULL_SYNERGY_MIN_LINES}+</strong>
          </span>
        </div>
      </div>

      {/* Expandable Clean System Guide (Zero Clutter, High Scannability) */}
      {guideOpen && (
        <div className="rounded-lg bg-canvas p-3 space-y-3">
          {/* 3-Stage Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10.5px]">
            <div className="rounded-md border border-teal-500/25 bg-teal-500/6 p-2.5 space-y-1">
              <div className="font-extrabold text-teal-300">
                1. 훈련 투입 · 숙련도 축적
              </div>
              <p className="text-slate-300 leading-relaxed">
                OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 최대 2명을 투입해 출전시키면 숙련도(0→100%)가 쌓입니다.
              </p>
            </div>
            <div className="rounded-md border border-violet-400/35 bg-violet-500/8 p-2.5 space-y-1">
              <div className="font-extrabold text-violet-200">
                2. ⚡ 잠재력 꿈틀 (전조)
              </div>
              <p className="text-slate-300 leading-relaxed">
                숙련도 100% + 조건 충족 시 전조가 개방됩니다. 조건이 부족하면 <strong className="text-white">95%에서 대기</strong>합니다.
              </p>
            </div>
            <div className="rounded-md border border-rose-500/30 bg-rose-500/8 p-2.5 space-y-1">
              <div className="font-extrabold text-rose-300">
                3. 🔥 결정적 활약 → 영구 각성
              </div>
              <p className="text-slate-300 leading-relaxed">
                강팀전 고평점 · MOM · 연속 공격포인트(수비/GK 무실점) 시 기본 OVR과 세부 스탯이 <strong className="text-white">영구 상승</strong>합니다.
              </p>
            </div>
          </div>

          {/* Balanced 3-Condition Awakening Callout */}
          <div className="rounded-md border border-sky-500/25 bg-sky-500/8 px-3 py-2 text-[10.5px] text-slate-200 leading-relaxed">
            <span className="font-extrabold text-sky-300">각성 3박자 계단식 속도 기준 (시너지 4선+ · OVR 84↓ · 감독 궁합):</span>{' '}
            주포지션 선발 기준으로 <strong className="text-white">3박자 풀충족 시 일반 약 30~38경기 · 성골 유스 약 24~31경기</strong>,{' '}
            <strong className="text-sky-200">2박자 충족 시 일반 약 66~89경기 · 성골 유스 약 47~65경기</strong>(3박자 대비 2배+ 느림) 소요됩니다.{' '}
            <span className="text-slate-400">1박자 이하는 120~150경기+ 극미량 축적(95% 대기)으로 사실상 각성이 불가합니다.</span>
          </div>

          {/* Compact OVR Tier Reference Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] tabular-nums">
            <div className="rounded-md border border-emerald-500/25 bg-panel px-2.5 py-2 space-y-0.5">
              <div className="font-black text-emerald-300">OVR ~79 원석</div>
              <div className="font-bold text-emerald-300">+5~+8 <span className="text-amber-300">(드물게 +10)</span></div>
              <div className="text-slate-400">4선+ 시 가장 높은 확률</div>
            </div>
            <div className="rounded-md border border-sky-500/25 bg-panel px-2.5 py-2 space-y-0.5">
              <div className="font-black text-sky-300">OVR 80~84 유망</div>
              <div className="font-bold text-emerald-300">+3~+9 <span className="text-sky-300">(80~81 최대+9)</span></div>
              <div className="text-slate-400">82~83 최대+7 · 표준 추천</div>
            </div>
            <div className="rounded-md border border-amber-500/25 bg-panel px-2.5 py-2 space-y-0.5">
              <div className="font-black text-amber-300">OVR 85~87 주전</div>
              <div className="font-bold text-emerald-300">+2~+4</div>
              <div className="text-slate-400">고난도 · 느린 축적</div>
            </div>
            <div className="rounded-md border border-rose-500/25 bg-panel px-2.5 py-2 space-y-0.5">
              <div className="font-black text-rose-300">OVR 88~89 스타</div>
              <div className="font-bold text-emerald-300">+2 고정 <span className="text-slate-400">(상한 94)</span></div>
              <div className="text-slate-400">초고난도 · 극희박</div>
            </div>
          </div>

          {/* Concise Rule Notes */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
            {isStoryMode ? (
              <>
                <span>• 시즌 평균 0~3명 각성 (평생 1회 · 슬롯 교체 시 숙련도 보존)</span>
                <span className="text-amber-200/90">
                  • 📖 스토리 공명 선수는 주포지션·시너지 2선+만 맞춰도 OVR 85~89 포함 정상 속도로 ⚡꿈틀·각성
                </span>
                <span>• 미지정 선수도 리그 MVP급 활약 시 자력 각성 가능</span>
              </>
            ) : isMultiplayer ? (
              <>
                <span>• 시즌 평균 0~3명 각성 (시대별 클래식 0% · 선수당 1회)</span>
                <span>• 슬롯 교체 시 숙련도(%) 보존 · 훈련 지정은 즉시 호스트에 반영</span>
                <span>• 미지정 선수도 리그 MVP급 활약 시 자력 각성 가능</span>
              </>
            ) : (
              <>
                <span>• 시즌 평균 0~3명 각성 (시대별 클래식 0% · 평생 1회)</span>
                <span>• 미지정 선수도 리그 MVP급 활약 시 자력 각성 가능</span>
                <span>• 슬롯 교체 시 숙련도(%) 보존 · ⚡꿈틀 미각성 시 왕조 오프시즌 OVR +2~+3 보장(새 시즌 나이 30세+는 확률 · 늦게 핀 꽃 · 노화 방어)</span>
                <span>• 성골 유스 콜업 선수는 훈련 숙련도 +30% 가속 및 유지비·재계약 우대(OVR 84↓ 무료 · 85+ 50% 할인)</span>
                <span className="text-rose-200/90">
                  • 🔥 각성 상승분은 잠재력 한계치에서 제외(한계 돌파) — 각성 후에도 본래 잠재력만큼 실전·오프시즌 추가 성장
                </span>
                <span>• 각성으로 오른 OVR은 오프시즌 스쿼드 유지비 50% 감면</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2 Dedicated Training Slots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {[0, 1].map((slotIdx) => {
          const trainee = activeTrainees[slotIdx] ?? null;
          if (!trainee) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                className="empty-state px-3 py-5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-line-strong text-slate-500">
                  <Plus className="w-3.5 h-3.5" />
                </div>
                <div className="text-[11.5px] font-bold text-slate-300">
                  훈련 슬롯 {slotIdx + 1} 비어 있음
                </div>
                <p className="text-[10px] text-slate-500">
                  아래에서 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 선수를 투입하세요 (≤{FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 권장)
                </p>
              </div>
            );
          }

          const {
            player,
            cond,
            premonition,
            progress,
            gainText,
            stats,
            isStoryFocus,
            isMissionKey,
          } = trainee;
          const isPrem = Boolean(premonition);
          const waitingSupport = !isPrem && progress >= 95 && !cond.canReachPremonition;
          const synergyMet = cond.hasStrongSynergy || (isStoryFocus && cond.hasAnySynergy);

          return (
            <div
              key={player.id}
              className={`relative rounded-lg p-3 ${
                isPrem
                  ? 'card-premonition-aura'
                  : cond.isHighOvrHardMode
                    ? 'border border-amber-500/35 bg-panel'
                    : 'border border-teal-500/35 bg-panel'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectPlayer?.(player.id)}
                  className="min-w-0 text-left cursor-pointer group"
                >
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="hud-chip whitespace-nowrap">
                      {player.mainPositions[0] ?? player.position}
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-white underline-offset-2 group-hover:underline truncate">
                      {formatPlayerRecordName(player)}
                    </span>
                    {isMissionKey && (
                      <span className="hud-chip whitespace-nowrap text-[8.5px] border-amber-400/50 bg-amber-500/15 text-amber-200">
                        ★ 미션
                      </span>
                    )}
                    {isStoryFocus && !isPrem && (
                      <span className="hud-chip whitespace-nowrap text-[8.5px] border-sky-400/40 bg-sky-500/15 text-sky-200">
                        📖 공명
                      </span>
                    )}
                    {(player.isHomegrownYouth || player.isYouthAcademy) && (
                      <span className="rounded border border-emerald-400/45 bg-emerald-500/15 px-1 py-px text-[8.5px] font-black text-emerald-200 whitespace-nowrap">
                        성골 +30%
                      </span>
                    )}
                    {cond.isHighOvrHardMode && !isPrem && (
                      <span
                        title={`OVR 85~${FOCUSED_DEVELOPMENT_MAX_OVR}: 성장 속도가 매우 느립니다`}
                        className="rounded border border-amber-400/40 bg-amber-500/15 px-1 py-px text-[8.5px] font-black text-amber-200 whitespace-nowrap"
                      >
                        느린 성장
                      </span>
                    )}
                    {isPrem && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 px-1.5 py-0.5 text-[9px] font-black text-white shadow-[0_0_8px_rgba(167,139,250,0.65)] whitespace-nowrap">
                        <Zap className="w-2.5 h-2.5" />
                        꿈틀
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] tabular-nums">
                    <span className="font-bold text-slate-300">
                      OVR {player.ovr}
                    </span>
                    {gainText && (
                      <>
                        <ArrowRight className="w-2.5 h-2.5 text-slate-500" />
                        <span className="font-extrabold text-emerald-300 whitespace-nowrap">
                          예상 {gainText}
                        </span>
                      </>
                    )}
                    {stats && stats.appearances > 0 && (
                      <span className="text-slate-400">
                        · {stats.appearances}G {stats.avgRating.toFixed(1)}
                      </span>
                    )}
                  </div>
                </button>

                {!editLocked && (
                  <button
                    type="button"
                    onClick={() => onToggleFocusedPlayer(player.id)}
                    className="btn-ghost whitespace-nowrap min-h-7 shrink-0 gap-1 rounded-md px-2 py-1 text-[10px] text-slate-300 hover:border-rose-400/50 hover:text-rose-200"
                  >
                    <UserMinus className="w-3 h-3" />
                    해제
                  </button>
                )}
              </div>

              {/* Progress Bar */}
              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className={`font-bold ${
                      isPrem
                        ? 'text-cyan-200'
                        : waitingSupport
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {isPrem
                      ? '⚡ 전조 활성 · 결정적 활약 대기'
                      : waitingSupport
                        ? isStoryFocus
                          ? '95% 대기 · 주포지션·시너지 2선+/궁합 필요'
                          : `95% 대기 · 시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선+/궁합 필요`
                        : '훈련 숙련도'}
                  </span>
                  <span className="font-display font-black text-white tabular-nums">
                    {isPrem ? '100%' : `${Math.floor(progress)}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-400/14">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      isPrem
                        ? 'bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400'
                        : waitingSupport || cond.isHighOvrHardMode
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${isPrem ? 100 : Math.min(100, Math.floor(progress))}%` }}
                  />
                </div>
              </div>

              {/* Live Condition Checklist */}
              <div className="mt-2 flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
                <span
                  className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                    cond.isNaturalPos
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-line text-slate-500'
                  }`}
                >
                  {cond.isNaturalPos ? '✓주포지션' : cond.isStarter ? '✕비주포' : '·벤치'}
                </span>
                {managerTraitId && (
                  <span
                    className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                      cond.hasManagerFit
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-line text-slate-500'
                    }`}
                  >
                    {cond.hasManagerFit ? '✓감독궁합' : '·궁합 없음'}
                  </span>
                )}
                <span
                  className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                    synergyMet
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : cond.hasAnySynergy
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-line text-slate-500'
                  }`}
                  title={
                    synergyMet
                      ? isStoryFocus && !cond.hasStrongSynergy
                        ? '스토리 공명 시너지 2선+ 충족'
                        : '시너지 4선 이상 충족 (완전 공명)'
                      : isStoryFocus
                        ? '스토리 공명 선수는 시너지 2선 이상 연결을 권장합니다'
                        : '시너지 4선 이상 시 완전 공명 (2~3선은 감독 궁합과 함께 맞추면 정상 육성 가능)'
                  }
                >
                  {synergyMet
                    ? `✓시너지 연결 ${cond.lineCount}(+${cond.neighborBonus})`
                    : isStoryFocus
                      ? `시너지 연결 ${cond.lineCount}/2`
                      : `시너지 연결 ${cond.lineCount}/${AWAKENING_FULL_SYNERGY_MIN_LINES}`}
                </span>
                <span
                  className={`ml-auto rounded border px-1.5 py-0.5 whitespace-nowrap ${PACE_STYLE[cond.paceTone]}`}
                >
                  {cond.paceLabel}
                </span>
              </div>

              {isPrem && (
                <div className="mt-2 rounded-md border border-cyan-400/25 bg-[#091220]/80 px-2 py-1 text-[10px] font-semibold text-cyan-100">
                  {premonition?.hintText ?? buildPremonitionTriggerHint(player.position)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Candidate Roster List (OVR <= 89 Active Players; <= 84 recommended, 85~89 hard mode) */}
      <div className="rounded-lg bg-canvas p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="hud-title hud-title--mono text-xs tabular-nums whitespace-nowrap">
              훈련장 투입 가능 선수 ({eligibleCandidates.length}명)
            </span>
            <span className="text-[10px] text-slate-500 tabular-nums">
              ≤{FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 권장 · 85~{FOCUSED_DEVELOPMENT_MAX_OVR} 느린 성장
              {isStoryMode ? ' (📖 공명 예외)' : ''}
            </span>
          </div>
          {isSlotsFull && (
            <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
              슬롯 만석 · 기존 선수 해제 후 교체
            </span>
          )}
        </div>

        {eligibleCandidates.length === 0 ? (
          <div className="empty-state text-[11px]">
            추가 투입 가능한 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 선수가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {eligibleCandidates.map((entry) => {
              const {
                player,
                cond,
                progress,
                gainText,
                isStarter,
                isStoryFocus,
                isMissionKey,
              } = entry;
              const candSynergyMet =
                cond.hasStrongSynergy || (isStoryFocus && cond.hasAnySynergy);
              return (
                <div
                  key={player.id}
                  className={`flex items-center justify-between gap-2 rounded-md border bg-panel px-2.5 py-2 transition-colors duration-150 ${
                    cond.isHighOvrHardMode
                      ? 'border-amber-500/25 hover:border-amber-500/45'
                      : 'border-line hover:border-line-strong'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onInspectPlayer?.(player.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`rounded border px-1 py-px text-[9px] font-black whitespace-nowrap ${
                          isStarter
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                            : 'border-line text-slate-500'
                        }`}
                      >
                        {isStarter ? '선발' : '벤치'}
                      </span>
                      <span className="hud-chip whitespace-nowrap px-1 text-[9px]">
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-[11.5px] font-extrabold text-white underline-offset-2 group-hover:underline truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                      {isMissionKey && (
                        <span className="hud-chip whitespace-nowrap text-[8.5px] border-amber-400/50 bg-amber-500/15 text-amber-200">
                          ★ 미션
                        </span>
                      )}
                      {isStoryFocus && (
                        <span className="hud-chip whitespace-nowrap text-[8.5px] border-sky-400/40 bg-sky-500/15 text-sky-200">
                          📖 공명
                        </span>
                      )}
                      {(player.isHomegrownYouth || player.isYouthAcademy) && (
                        <span className="rounded border border-emerald-400/45 bg-emerald-500/15 px-1 py-px text-[8.5px] font-black text-emerald-200 whitespace-nowrap">
                          성골 +30%
                        </span>
                      )}
                      <span className="text-[10.5px] font-black text-slate-300 tabular-nums whitespace-nowrap">
                        {player.ovr}
                      </span>
                      {gainText && (
                        <span className="text-[9.5px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                          ({gainText})
                        </span>
                      )}
                      {cond.isHighOvrHardMode && (
                        <span
                          title={`OVR 85~${FOCUSED_DEVELOPMENT_MAX_OVR}: 성장 속도가 매우 느립니다`}
                          className="rounded border border-amber-500/35 bg-amber-500/10 px-1 py-px text-[8.5px] font-bold text-amber-300 whitespace-nowrap"
                        >
                          느린 성장
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[9px] font-bold">
                      <span
                        className={
                          cond.isNaturalPos ? 'text-emerald-300' : 'text-slate-500'
                        }
                      >
                        {cond.isNaturalPos ? '✓주포' : '·비주포'}
                      </span>
                      {managerTraitId && (
                        <>
                          <span className="text-slate-700">|</span>
                          <span
                            className={
                              cond.hasManagerFit ? 'text-emerald-300' : 'text-slate-500'
                            }
                          >
                            {cond.hasManagerFit ? '✓궁합' : '·궁합 없음'}
                          </span>
                        </>
                      )}
                      <span className="text-slate-700">|</span>
                      <span
                        className={
                          candSynergyMet
                            ? 'text-emerald-300'
                            : cond.hasAnySynergy
                              ? 'text-amber-300'
                              : 'text-slate-500'
                        }
                      >
                        {candSynergyMet
                          ? `✓연결 ${cond.lineCount}`
                          : isStoryFocus
                            ? `연결 ${cond.lineCount}/2`
                            : `연결 ${cond.lineCount}/${AWAKENING_FULL_SYNERGY_MIN_LINES}`}
                      </span>
                      {progress > 0 && (
                        <>
                          <span className="text-slate-700">|</span>
                          <span className="text-teal-300 tabular-nums">
                            {progress}%
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {!editLocked && (
                    <button
                      type="button"
                      disabled={isSlotsFull}
                      onClick={() => onToggleFocusedPlayer(player.id)}
                      className={`btn-ghost whitespace-nowrap min-h-8 shrink-0 gap-1 rounded-md px-2.5 py-1 text-[10px] ${
                        isSlotsFull
                          ? 'border-line text-slate-500'
                          : cond.isHighOvrHardMode
                            ? 'border-amber-400/40 text-amber-200 hover:bg-amber-500/10'
                            : 'border-teal-400/45 text-teal-200 hover:bg-teal-500/15'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      투입
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Awakened Hall — strictly THIS season's newly awakened players */}
      {awakenedList.length > 0 && (
        <div className="rounded-lg bg-canvas p-3 space-y-2">
          <div className="hud-title hud-title--crimson text-[11.5px] tabular-nums">
            이번 시즌 포텐 각성 완료 ({awakenedList.length}명)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {awakenedList.map(({ player, awakeningRec }) => {
              const afterOvr = awakeningRec
                ? awakeningRec.originalOvr + awakeningRec.ovrGain
                : player.ovr;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer?.(player.id)}
                  className="card-awakened-ember flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:brightness-110 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-orange-300 shrink-0" />
                      <span className="text-[11.5px] font-black text-white truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-rose-200/80">
                      {player.mainPositions[0] ?? player.position} · 이번 시즌 영구 각성
                    </div>
                  </div>
                  {awakeningRec && (
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-[11px] font-black text-white">
                        {awakeningRec.originalOvr} →{' '}
                        <span className="text-rose-200">{afterOvr}</span>
                      </div>
                      <div className="text-[9.5px] font-black text-orange-300">
                        +{awakeningRec.ovrGain}
                        {player.ovr !== afterOvr && (
                          <span className="ml-1 font-bold text-slate-400">
                            (현재 {player.ovr})
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Prior-Season Awakened Roster (Lifetime 1x cap retained, clearly distinguished from this season) */}
      {priorAwakenedList.length > 0 && (
        <div className="rounded-lg bg-canvas p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="hud-title hud-title--mono text-[11px] tabular-nums whitespace-nowrap">
              이전 시즌 각성 보유 ({priorAwakenedList.length}명)
            </div>
            <span className="text-[9.5px] text-slate-500 whitespace-nowrap">
              평생 1회 각성 완료 · 유지비 50% 감면
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {priorAwakenedList.map(({ player, awakeningRec }) => {
              const afterOvr = awakeningRec
                ? awakeningRec.originalOvr + awakeningRec.ovrGain
                : player.ovr;
              const seasonNum = awakeningRec?.awakenedSeasonNumber;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer?.(player.id)}
                  className="flex items-center justify-between gap-2 rounded-md border border-rose-500/20 bg-panel px-2.5 py-1.5 text-left cursor-pointer transition-colors duration-150 hover:border-rose-400/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="rounded border border-rose-400/30 bg-rose-500/15 px-1 py-px text-[8.5px] font-black text-rose-200 tabular-nums whitespace-nowrap">
                        {seasonNum ? `S${seasonNum} 각성` : '이전 각성'}
                      </span>
                      <span className="text-[11px] font-bold text-slate-100 truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-slate-400 tabular-nums">
                      현재 OVR <strong className="text-slate-200">{player.ovr}</strong>
                      {awakeningRec && (
                        <span>
                          {' '}· 각성 당시 {awakeningRec.originalOvr}→{afterOvr} (+{awakeningRec.ovrGain})
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
