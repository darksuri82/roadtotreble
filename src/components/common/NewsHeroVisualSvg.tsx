import { useId, useMemo } from 'react';
import type { NewsHeroVisualKind, NewsHeroVisualMeta } from '../../types/dynasty';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  getManagerAvatarRects,
  type ManagerExpressionId,
  type ManagerPoseId,
} from './PixelManagerAvatar';

interface NewsHeroVisualSvgProps {
  meta: NewsHeroVisualMeta;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  className?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function shortLabel(text?: string, max = 10): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const SKIN_TONES = ['#f5cba7', '#f0b27a', '#d99b66', '#b67848', '#8d5524'] as const;
const HAIR_TONES = ['#111827', '#3f2a1d', '#78350f', '#d4a017', '#1f2937', '#6b7280'] as const;

type FootballerPose =
  | 'celebrate'
  | 'kick'
  | 'farewell'
  | 'transfer'
  | 'training'
  | 'dejected';

type CanonicalSceneKind =
  | 'transfer_here_we_go'
  | 'rival_betrayal'
  | 'transfer_war_hijack'
  | 'fa_contract_drama'
  | 'training_awakening'
  | 'tactical_bigmatch'
  | 'title_parade'
  | 'awards_gala'
  | 'crisis_press'
  | 'veteran_farewell'
  | 'wonderkid_rising'
  | 'summer_bosman'
  | 'dramatic_comeback';

function resolveSceneKind(meta: NewsHeroVisualMeta): CanonicalSceneKind {
  const k: NewsHeroVisualKind = meta.kind;
  switch (k) {
    case 'transfer_here_we_go':
    case 'transfer_deal':
      return 'transfer_here_we_go';
    case 'rival_betrayal':
      return 'rival_betrayal';
    case 'transfer_war_hijack':
      return 'transfer_war_hijack';
    case 'fa_contract_drama':
      return 'fa_contract_drama';
    case 'training_awakening':
    case 'training_boom':
      return 'training_awakening';
    case 'tactical_bigmatch':
    case 'tactics_alert':
      return 'tactical_bigmatch';
    case 'title_parade':
      return 'title_parade';
    case 'awards_gala':
    case 'golden_race':
      return 'awards_gala';
    case 'crisis_press':
    case 'shock_defeat':
      return 'crisis_press';
    case 'veteran_farewell':
    case 'last_dance':
      return 'veteran_farewell';
    case 'wonderkid_rising':
    case 'rising_star':
      return 'wonderkid_rising';
    case 'summer_bosman':
      return 'summer_bosman';
    case 'dramatic_comeback':
      return 'dramatic_comeback';
    case 'big_win':
      return 'tactical_bigmatch';
    case 'big_match':
      return meta.isLoss ? 'crisis_press' : 'tactical_bigmatch';
    default:
      return 'tactical_bigmatch';
  }
}

interface PixelFootballerProps {
  x: number;
  y: number;
  scale?: number;
  pose: FootballerPose;
  jerseyColor: string;
  accentColor?: string;
  shortsColor?: string;
  seed: string;
  isVeteran?: boolean;
  isGoalkeeper?: boolean;
  flipX?: boolean;
}

function PixelFootballer({
  x,
  y,
  scale = 1.6,
  pose,
  jerseyColor,
  accentColor = '#f8fafc',
  shortsColor = '#0f172a',
  seed,
  isVeteran = false,
  isGoalkeeper = false,
  flipX = false,
}: PixelFootballerProps) {
  const h = hashSeed(seed);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = isVeteran ? '#cbd5e1' : HAIR_TONES[(h >> 3) % HAIR_TONES.length];
  const hairStyle = (h >> 6) % 3;
  const kit = isGoalkeeper ? '#eab308' : jerseyColor;
  const boot = '#e2e8f0';

  const transform = flipX
    ? `translate(${x + 16 * scale} ${y}) scale(${-scale} ${scale})`
    : `translate(${x} ${y}) scale(${scale})`;

  return (
    <g transform={transform}>
      {/* Ground shadow */}
      <rect x={2} y={22} width={12} height={2} fill="#04080f" opacity={0.55} />
      {/* Head & Hair */}
      <rect x={5} y={pose === 'dejected' ? 4 : 3} width={6} height={5} fill={skin} />
      <rect x={6} y={pose === 'dejected' ? 7 : 5} width={1} height={1} fill="#0f172a" />
      <rect x={9} y={pose === 'dejected' ? 7 : 5} width={1} height={1} fill="#0f172a" />
      <rect x={5} y={pose === 'dejected' ? 3 : 2} width={6} height={2} fill={hair} />
      {hairStyle === 0 && (
        <rect x={4} y={pose === 'dejected' ? 4 : 3} width={1} height={2} fill={hair} />
      )}
      {hairStyle === 1 && (
        <>
          <rect x={4} y={pose === 'dejected' ? 3 : 2} width={8} height={2} fill={hair} />
          <rect x={6} y={pose === 'dejected' ? 2 : 1} width={4} height={1} fill={hair} />
        </>
      )}
      {hairStyle === 2 && (
        <rect x={6} y={pose === 'dejected' ? 2 : 1} width={4} height={2} fill={hair} />
      )}
      {/* Neck */}
      <rect x={7} y={8} width={2} height={1} fill={skin} />
      {/* Torso / Club Jersey */}
      <rect x={4} y={9} width={8} height={7} fill={kit} />
      <rect x={6} y={9} width={4} height={1} fill={accentColor} />
      <rect x={7} y={10} width={2} height={6} fill={accentColor} opacity={0.85} />
      <rect x={4} y={15} width={8} height={1} fill="#0f172a" opacity={0.25} />
      {/* Arms */}
      {pose === 'celebrate' && (
        <>
          <rect x={2} y={5} width={2} height={5} fill={kit} />
          <rect x={2} y={2} width={2} height={3} fill={skin} />
          <rect x={12} y={5} width={2} height={5} fill={kit} />
          <rect x={12} y={2} width={2} height={3} fill={skin} />
        </>
      )}
      {pose === 'farewell' && (
        <>
          <rect x={2} y={9} width={2} height={4} fill={kit} />
          <rect x={3} y={12} width={2} height={2} fill={skin} />
          <rect x={12} y={5} width={2} height={5} fill={kit} />
          <rect x={12} y={2} width={2} height={3} fill={skin} />
        </>
      )}
      {pose === 'kick' && (
        <>
          <rect x={1} y={9} width={3} height={2} fill={kit} />
          <rect x={0} y={10} width={2} height={2} fill={skin} />
          <rect x={12} y={10} width={3} height={2} fill={kit} />
          <rect x={14} y={11} width={2} height={2} fill={skin} />
        </>
      )}
      {pose === 'training' && (
        <>
          <rect x={2} y={8} width={2} height={4} fill={kit} />
          <rect x={1} y={7} width={2} height={2} fill={skin} />
          <rect x={12} y={10} width={2} height={4} fill={kit} />
          <rect x={13} y={13} width={2} height={2} fill={skin} />
        </>
      )}
      {pose === 'transfer' && (
        <>
          <rect x={1} y={9} width={3} height={2} fill={kit} />
          <rect x={0} y={9} width={2} height={2} fill={skin} />
          <rect x={12} y={9} width={3} height={2} fill={kit} />
          <rect x={14} y={9} width={2} height={2} fill={skin} />
        </>
      )}
      {pose === 'dejected' && (
        <>
          <rect x={2} y={10} width={2} height={4} fill={kit} />
          <rect x={3} y={14} width={2} height={2} fill={skin} />
          <rect x={12} y={10} width={2} height={4} fill={kit} />
          <rect x={11} y={14} width={2} height={2} fill={skin} />
        </>
      )}
      {/* Shorts */}
      <rect x={4} y={16} width={8} height={3} fill={shortsColor} />
      <rect x={7} y={18} width={2} height={1} fill="#070b14" opacity={0.4} />
      {/* Legs, Socks & Boots */}
      {pose === 'kick' ? (
        <>
          <rect x={4} y={19} width={2} height={3} fill={skin} />
          <rect x={4} y={20} width={2} height={2} fill={accentColor} />
          <rect x={3} y={22} width={3} height={1} fill={boot} />
          <rect x={10} y={18} width={3} height={2} fill={skin} />
          <rect x={12} y={17} width={2} height={2} fill={accentColor} />
          <rect x={14} y={17} width={2} height={2} fill={boot} />
        </>
      ) : (
        <>
          <rect x={5} y={19} width={2} height={3} fill={skin} />
          <rect x={5} y={20} width={2} height={2} fill={accentColor} />
          <rect x={4} y={22} width={3} height={1} fill={boot} />
          <rect x={9} y={19} width={2} height={3} fill={skin} />
          <rect x={9} y={20} width={2} height={2} fill={accentColor} />
          <rect x={9} y={22} width={3} height={1} fill={boot} />
        </>
      )}
    </g>
  );
}

/** Embedded custom user manager pixel sprite rendered directly inside SVG scene */
function EmbeddedManagerSprite({
  x,
  y,
  scale = 1.35,
  avatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  expression = 'default',
  pose = 'default',
}: {
  x: number;
  y: number;
  scale?: number;
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  expression?: ManagerExpressionId;
  pose?: ManagerPoseId;
}) {
  const sprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar,
        clubPrimaryColor,
        clubSecondaryColor,
        expression,
        pose,
      }),
    [avatar, clubPrimaryColor, clubSecondaryColor, expression, pose],
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {sprite.rects.map((r, idx) => (
        <rect key={idx} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

function PixelFootball({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x={1} y={0} width={4} height={6} fill="#ffffff" />
      <rect x={0} y={1} width={6} height={4} fill="#ffffff" />
      <rect x={2} y={2} width={2} height={2} fill="#0f172a" />
      <rect x={1} y={1} width={1} height={1} fill="#94a3b8" />
      <rect x={4} y={4} width={1} height={1} fill="#0f172a" />
    </g>
  );
}

function PixelShield({
  x,
  y,
  primary,
  accent = '#f8fafc',
  scale = 1,
}: {
  x: number;
  y: number;
  primary: string;
  accent?: string;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x={2} y={0} width={16} height={2} fill="#090d16" />
      <rect x={0} y={2} width={20} height={11} fill="#090d16" />
      <rect x={2} y={13} width={16} height={3} fill="#090d16" />
      <rect x={5} y={16} width={10} height={3} fill="#090d16" />
      <rect x={8} y={19} width={4} height={2} fill="#090d16" />
      <rect x={2} y={2} width={16} height={11} fill={primary} />
      <rect x={4} y={13} width={12} height={3} fill={primary} />
      <rect x={7} y={16} width={6} height={3} fill={primary} />
      <rect x={8} y={2} width={4} height={16} fill={accent} opacity={0.9} />
      <rect x={2} y={2} width={16} height={1} fill="#ffffff" opacity={0.35} />
    </g>
  );
}

function PixelTrophyCup({ x, y, scale = 1.4 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Handles */}
      <rect x={1} y={3} width={2} height={5} fill="#d97706" />
      <rect x={13} y={3} width={2} height={5} fill="#d97706" />
      <rect x={0} y={4} width={1} height={3} fill="#fde047" />
      <rect x={15} y={4} width={1} height={3} fill="#fde047" />
      {/* Cup bowl */}
      <rect x={3} y={1} width={10} height={8} fill="#f59e0b" />
      <rect x={4} y={2} width={8} height={6} fill="#fbbf24" />
      <rect x={5} y={2} width={2} height={5} fill="#fef9c3" />
      <rect x={5} y={9} width={6} height={2} fill="#d97706" />
      {/* Stem & base */}
      <rect x={7} y={11} width={2} height={4} fill="#fbbf24" />
      <rect x={4} y={15} width={8} height={2} fill="#b45309" />
      <rect x={3} y={17} width={10} height={2} fill="#78350f" />
      <rect x={6} y={16} width={4} height={1} fill="#fde047" />
    </g>
  );
}

/**
 * High-Craft 13-Scene Editorial Pixel-Art Hero Banner (280x112, crispEdges):
 * Supports all 13 distinct sports-newspaper scenes with dithered stadium skies,
 * dramatic lighting, club colors, and integrated custom PixelManagerAvatar sprites.
 */
export function NewsHeroVisualSvg({
  meta,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor = '#f8fafc',
  className = '',
}: NewsHeroVisualSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `nh-glow-${uid}`;
  const beamId = `nh-beam-${uid}`;

  const kind = resolveSceneKind(meta);
  const leftColor = meta.leftColor ?? clubPrimaryColor ?? '#38bdf8';
  const rightColor = meta.rightColor ?? '#10b981';
  const userKitColor = clubPrimaryColor ?? leftColor;
  const playerSeed = meta.playerSeed ?? meta.playerName ?? 'player-star';
  const isGk = meta.playerPosition === 'GK';

  const glowColor = (() => {
    switch (kind) {
      case 'rival_betrayal':
        return '#ef4444';
      case 'transfer_war_hijack':
        return '#f97316';
      case 'transfer_here_we_go':
      case 'awards_gala':
      case 'title_parade':
        return '#f59e0b';
      case 'fa_contract_drama':
      case 'summer_bosman':
        return '#14b8a6';
      case 'training_awakening':
        return '#fb923c';
      case 'crisis_press':
        return '#e11d48';
      case 'veteran_farewell':
        return '#fde047';
      case 'wonderkid_rising':
        return '#38bdf8';
      case 'dramatic_comeback':
        return '#facc15';
      case 'tactical_bigmatch':
      default:
        return '#10b981';
    }
  })();

  const isIndoorScene =
    kind === 'awards_gala' ||
    kind === 'fa_contract_drama' ||
    kind === 'transfer_war_hijack';

  return (
    <div className={`relative w-full overflow-hidden bg-[#060911] ${className}`}>
      <svg
        viewBox="0 0 280 112"
        role="img"
        aria-label={meta.badgeText ?? '톱 뉴스 도트 일러스트'}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="44%" r="54%">
            <stop offset="0%" stopColor={glowColor} stopOpacity="0.38" />
            <stop offset="60%" stopColor="#0f172a" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#060911" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={beamId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Base Dithered Arena Sky / Indoor Backdrop */}
        <rect x={0} y={0} width={280} height={112} fill="#060a12" />
        {kind === 'summer_bosman' ? (
          <>
            {/* Warm Summer Sunset Sky */}
            <rect x={0} y={0} width={280} height={22} fill="#1e1b4b" />
            <rect x={0} y={22} width={280} height={18} fill="#4c1d95" opacity={0.55} />
            <rect x={0} y={40} width={280} height={20} fill="#9a3412" opacity={0.4} />
            <rect x={122} y={24} width={36} height={18} fill="#f59e0b" opacity={0.35} />
            <rect x={130} y={28} width={20} height={12} fill="#fde047" opacity={0.55} />
          </>
        ) : isIndoorScene ? (
          <>
            {/* Indoor Pressroom / Gala Hall */}
            <rect x={0} y={0} width={280} height={64} fill="#0d111d" />
            <rect x={0} y={64} width={280} height={28} fill="#171422" />
            {[16, 48, 80, 112, 144, 176, 208, 240, 264].map((px) => (
              <rect key={`wl-${px}`} x={px} y={8} width={2} height={54} fill="#1e293b" opacity={0.45} />
            ))}
          </>
        ) : (
          <>
            {/* Stadium Night Sky + Pixel Dither Band + Stands */}
            <rect x={0} y={10} width={280} height={18} fill="#0b1120" />
            <rect x={0} y={28} width={280} height={18} fill="#10182b" />
            {/* Dither stars/sky */}
            {[12, 44, 88, 132, 174, 212, 248].map((sx, idx) => (
              <rect
                key={`st-${sx}`}
                x={sx}
                y={6 + (idx % 3) * 5}
                width={2}
                height={1}
                fill="#94a3b8"
                opacity={0.45}
              />
            ))}
            {/* Stadium Stands */}
            <rect x={0} y={44} width={280} height={18} fill="#0c1220" />
            <rect x={0} y={44} width={280} height={1} fill="#1e293b" />
            {[14, 30, 48, 66, 86, 108, 130, 152, 174, 196, 218, 238, 256, 270].map((cx, i) => (
              <rect
                key={`cl-${cx}`}
                x={cx}
                y={47 + (i % 3) * 4}
                width={2}
                height={2}
                fill={i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#38bdf8' : '#f8fafc'}
                opacity={0.5}
              />
            ))}
            {/* Pitch Turf */}
            <rect x={0} y={62} width={280} height={30} fill="#0b221a" />
            {[0, 40, 80, 120, 160, 200, 240].map((sx, idx) => (
              <rect
                key={`tf-${sx}`}
                x={sx}
                y={62}
                width={20}
                height={30}
                fill={idx % 2 === 0 ? '#0f2c21' : '#091d16'}
              />
            ))}
            <rect x={0} y={64} width={280} height={1} fill="#34d399" opacity={0.25} />
          </>
        )}

        {/* Floodlights + Radial Atmosphere */}
        {!isIndoorScene && (
          <>
            <rect x={14} y={6} width={12} height={3} fill="#fef08a" opacity={0.9} />
            <rect x={254} y={6} width={12} height={3} fill="#fef08a" opacity={0.9} />
          </>
        )}
        <ellipse cx={140} cy={48} rx={120} ry={46} fill={`url(#${glowId})`} />

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 1) TRANSFER HERE WE GO (Pressroom Flash + Big Arrow + New Kit)     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'transfer_here_we_go' && (
          <g>
            {/* Pressroom flash bursts */}
            <rect x={20} y={16} width={4} height={4} fill="#ffffff" opacity={0.9} />
            <rect x={254} y={18} width={4} height={4} fill="#fef08a" opacity={0.9} />
            <rect x={198} y={12} width={3} height={3} fill="#ffffff" opacity={0.7} />
            <rect x={76} y={14} width={2} height={2} fill="#38bdf8" opacity={0.75} />

            {/* Left Origin Club Crest */}
            <PixelShield x={24} y={30} primary={leftColor} accent="#f8fafc" scale={1.2} />
            <text x={36} y={68} textAnchor="middle" fill="#cbd5e1" fontSize="7.2" fontWeight="800">
              {shortLabel(meta.leftLabel, 8)}
            </text>

            {/* Bold Glowing Gold Pixel Transfer Arrow */}
            <g transform="translate(64 42)">
              <rect x={0} y={4} width={124} height={10} fill="#f59e0b" opacity={0.25} />
              <rect x={2} y={7} width={14} height={4} fill="#fbbf24" opacity={0.55} />
              <rect x={20} y={7} width={18} height={4} fill="#fbbf24" opacity={0.85} />
              <rect x={42} y={6} width={86} height={6} fill="#f59e0b" />
              <rect x={42} y={7} width={86} height={2} fill="#fef08a" />
              <rect x={126} y={2} width={4} height={14} fill="#f59e0b" />
              <rect x={130} y={4} width={4} height={10} fill="#fbbf24" />
              <rect x={134} y={6} width={4} height={6} fill="#fde047" />
              <rect x={138} y={8} width={3} height={2} fill="#ffffff" />
            </g>

            {/* Center Footballer Holding Up Club Kit */}
            <PixelFootballer
              x={124}
              y={28}
              scale={1.95}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Right Destination Club Crest */}
            <PixelShield x={230} y={30} primary={rightColor} accent="#fef08a" scale={1.2} />
            <text x={242} y={68} textAnchor="middle" fill="#ecfdf5" fontSize="7.2" fontWeight="900">
              {shortLabel(meta.rightLabel, 8)}
            </text>

            {/* Top HERE WE GO Stamp */}
            <rect x={98} y={8} width={84} height={14} rx={2} fill="#140c04" stroke="#f59e0b" strokeWidth={1.1} />
            <text x={140} y={17.5} textAnchor="middle" fill="#fde047" fontSize="7" fontWeight="900">
              ★ HERE WE GO ★
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 2) RIVAL BETRAYAL (Split Screen + Jagged Lightning + Ex-Star)      */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'rival_betrayal' && (
          <g>
            {/* Split crimson/club background panels */}
            <rect x={0} y={0} width={140} height={92} fill={leftColor} opacity={0.18} />
            <rect x={140} y={0} width={140} height={92} fill={rightColor} opacity={0.28} />
            <rect x={0} y={0} width={280} height={92} fill="#7f1d1d" opacity={0.22} />

            {/* Jagged Lightning Bolt Splitting the Center */}
            <polygon
              points="146,0 132,32 145,32 128,62 141,62 126,92 152,54 139,54 156,24 143,24 158,0"
              fill="#facc15"
              opacity={0.9}
            />
            <polygon
              points="145,4 135,30 144,30 131,60 140,60 130,86 149,56 140,56 153,26 143,26 153,4"
              fill="#ffffff"
              opacity={0.75}
            />

            {/* Left: Former Club (Our Club) */}
            <PixelShield x={22} y={24} primary={leftColor} accent="#cbd5e1" scale={1.25} />
            <text x={35} y={64} textAnchor="middle" fill="#cbd5e1" fontSize="7.2" fontWeight="800">
              {shortLabel(meta.leftLabel, 9)}
            </text>
            <rect x={14} y={70} width={44} height={11} rx={2} fill="#1f0a10" stroke="#f43f5e" strokeWidth={0.9} />
            <text x={36} y={78} textAnchor="middle" fill="#fda4af" fontSize="6" fontWeight="900">
              친정팀 결별
            </text>

            {/* Right: Rival Club + Former Star in Rival Kit */}
            <PixelShield x={232} y={24} primary={rightColor} accent="#fde047" scale={1.25} />
            <text x={244} y={64} textAnchor="middle" fill="#fef08a" fontSize="7.2" fontWeight="900">
              {shortLabel(meta.rightLabel, 9)}
            </text>

            {/* Former Star Wearing Rival Jersey */}
            <PixelFootballer
              x={152}
              y={26}
              scale={2.05}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Breaking Crimson Banner */}
            <rect x={76} y={7} width={128} height={15} rx={2} fill="#450a0a" stroke="#ef4444" strokeWidth={1.3} />
            <text x={140} y={17} textAnchor="middle" fill="#fef08a" fontSize="7.2" fontWeight="900">
              ⚡ SHOCK RIVAL MOVE · 충격 이적 ⚡
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 3) TRANSFER WAR / HIJACK AUCTION (2 Big Clubs + Gavel + Spotlight) */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'transfer_war_hijack' && (
          <g>
            {/* Two crossing spotlights */}
            <polygon points="36,0 105,86 155,86 68,0" fill={`url(#${beamId})`} />
            <polygon points="244,0 125,86 175,86 212,0" fill={`url(#${beamId})`} />

            {/* Left Bidder Club + Tag */}
            <PixelShield x={24} y={24} primary={leftColor} accent="#f8fafc" scale={1.2} />
            <rect x={14} y={58} width={48} height={14} rx={2} fill="#1e1b0a" stroke="#f59e0b" strokeWidth={1} />
            <text x={38} y={67.5} textAnchor="middle" fill="#fde047" fontSize="6.6" fontWeight="900">
              입찰 맞불!
            </text>

            {/* Right Bidder Club + Tag */}
            <PixelShield x={232} y={24} primary={rightColor} accent="#fde047" scale={1.2} />
            <rect x={218} y={58} width={48} height={14} rx={2} fill="#260c0c" stroke="#f97316" strokeWidth={1} />
            <text x={242} y={67.5} textAnchor="middle" fill="#fdba74" fontSize="6.6" fontWeight="900">
              하이재킹!
            </text>

            {/* Center Auction Podium + Target Player */}
            <rect x={108} y={74} width={64} height={16} fill="#1e293b" stroke="#f59e0b" strokeWidth={1} />
            <PixelFootballer
              x={124}
              y={26}
              scale={1.9}
              pose="transfer"
              jerseyColor="#f59e0b"
              accentColor="#ffffff"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Top Auction War Badge */}
            <rect x={86} y={7} width={108} height={14} rx={2} fill="#240b06" stroke="#f97316" strokeWidth={1.1} />
            <text x={140} y={16.5} textAnchor="middle" fill="#fed7aa" fontSize="6.8" fontWeight="900">
              🔥 BIDDING WAR · 영입 쟁탈전
            </text>

            {/* Floating Euro Coins */}
            {[82, 96, 184, 198].map((cx, i) => (
              <g key={`cn-${cx}`} transform={`translate(${cx} ${28 + (i % 2) * 14})`}>
                <rect x={0} y={0} width={8} height={8} fill="#f59e0b" />
                <rect x={1} y={1} width={6} height={6} fill="#fde047" />
                <rect x={3} y={2} width={2} height={4} fill="#92400e" />
              </g>
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 4) FA CONTRACT DRAMA (Negotiation Desk + Contract Scroll + Exit)   */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'fa_contract_drama' && (
          <g>
            {/* Negotiation Table */}
            <rect x={26} y={62} width={136} height={24} fill="#3f2718" stroke="#78350f" strokeWidth={1.2} />
            <rect x={26} y={62} width={136} height={3} fill="#5c3a21" />

            {/* Contract Parchment Scroll with Wax Seal */}
            <rect x={42} y={22} width={64} height={44} fill="#fef3c7" stroke="#d97706" strokeWidth={1.4} />
            <rect x={48} y={29} width={44} height={3} fill="#92400e" opacity={0.7} />
            <rect x={48} y={36} width={50} height={2} fill="#78350f" opacity={0.5} />
            <rect x={48} y={42} width={40} height={2} fill="#78350f" opacity={0.5} />
            <rect x={48} y={48} width={34} height={2} fill="#78350f" opacity={0.5} />
            {/* Red Wax Seal & Fountain Pen */}
            <rect x={88} y={50} width={10} height={10} fill="#dc2626" />
            <rect x={90} y={52} width={6} height={6} fill="#f87171" />
            <rect x={112} y={46} width={24} height={4} fill="#38bdf8" />
            <rect x={136} y={47} width={6} height={2} fill="#fde047" />

            {/* Euro Stack */}
            <rect x={116} y={54} width={30} height={8} fill="#10b981" stroke="#065f46" strokeWidth={1} />
            <rect x={120} y={56} width={22} height={4} fill="#6ee7b7" />

            {/* Expiring Star Contemplating */}
            <PixelFootballer
              x={186}
              y={28}
              scale={1.95}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Floating Question / Clock Stamp */}
            <rect x={182} y={9} width={78} height={15} rx={2} fill="#0c1c1e" stroke="#14b8a6" strokeWidth={1.1} />
            <text x={221} y={19} textAnchor="middle" fill="#99f6e4" fontSize="6.8" fontWeight="900">
              ⏳ 계약 만료 임박
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 5) TRAINING AWAKENING (Cones + Aura + Trainee + Custom Manager)    */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'training_awakening' && (
          <g>
            {/* Training Mini-Goals & Cones */}
            <rect x={14} y={48} width={28} height={22} fill="none" stroke="#e2e8f0" strokeWidth={1.5} opacity={0.45} />
            <rect x={238} y={48} width={28} height={22} fill="none" stroke="#e2e8f0" strokeWidth={1.5} opacity={0.45} />
            {[54, 72, 202, 218].map((cx) => (
              <rect key={`cn-${cx}`} x={cx} y={76} width={5} height={4} fill="#f97316" />
            ))}

            {/* User Custom Manager Observing & Pumping Fist on Left Touchline! */}
            <EmbeddedManagerSprite
              x={38}
              y={38}
              scale={1.4}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="smug_wink"
              pose="fist_pump"
            />

            {/* Glowing Awakening Aura Rings */}
            <ellipse
              cx={142}
              cy={54}
              rx={36}
              ry={26}
              fill="none"
              stroke={meta.ovrBefore ? '#f97316' : '#a78bfa'}
              strokeWidth={2}
              strokeDasharray="4 3"
              opacity={0.85}
            />
            <ellipse
              cx={142}
              cy={54}
              rx={24}
              ry={18}
              fill={meta.ovrBefore ? '#ea580c' : '#7c3aed'}
              opacity={0.25}
            />

            {/* Awakening Trainee */}
            <PixelFootballer
              x={126}
              y={28}
              scale={2.0}
              pose="training"
              jerseyColor={leftColor}
              accentColor={meta.ovrBefore ? '#fde047' : '#c4b5fd'}
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={166} y={70} scale={1.15} />

            {/* OVR Surge Floating Card */}
            {meta.playerOvr && (
              <g transform="translate(188 16)">
                <rect x={0} y={0} width={78} height={26} rx={3} fill="#1c0d08" stroke="#f97316" strokeWidth={1.2} />
                <text x={39} y={10.5} textAnchor="middle" fill="#fdba74" fontSize="6.2" fontWeight="900">
                  {meta.ovrBefore ? '🔥 AWAKENING' : '⚡ POTENTIAL UP'}
                </text>
                <text x={39} y={21.5} textAnchor="middle" fill="#fef08a" fontSize="9.8" fontWeight="900">
                  {meta.ovrBefore
                    ? `${meta.ovrBefore} ➔ ${meta.playerOvr}`
                    : `OVR ${meta.playerOvr} ⚡`}
                </text>
              </g>
            )}

            {/* Rising pixel embers */}
            {[96, 114, 130, 156, 170, 184].map((ex, i) => (
              <rect
                key={`eb-${ex}`}
                x={ex}
                y={10 + (i % 4) * 10}
                width={2}
                height={4}
                fill={meta.ovrBefore ? (i % 2 === 0 ? '#fde047' : '#fb7185') : '#67e8f9'}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 6) TACTICAL BIGMATCH (Scoreboard + Tactics Board + Manager + Star) */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'tactical_bigmatch' && (
          <g>
            <polygon points="18,9 92,88 134,88 22,9" fill={`url(#${beamId})`} />
            <polygon points="262,9 148,88 190,88 258,9" fill={`url(#${beamId})`} />

            {/* Tactical Mini-Board on Left */}
            <rect x={14} y={16} width={74} height={44} rx={3} fill="#0c261c" stroke="#34d399" strokeWidth={1.2} />
            <rect x={51} y={16} width={1} height={44} fill="#34d399" opacity={0.35} />
            <rect x={24} y={24} width={5} height={5} fill="#38bdf8" />
            <rect x={24} y={46} width={5} height={5} fill="#38bdf8" />
            <rect x={42} y={35} width={5} height={5} fill="#38bdf8" />
            <rect x={68} y={24} width={5} height={5} fill="#ef4444" />
            <rect x={68} y={46} width={5} height={5} fill="#ef4444" />
            <line x1={47} y1={37} x2={68} y2={26} stroke="#fde047" strokeWidth={1.5} strokeDasharray="3 2" />

            {/* Scoreboard Top-Center */}
            <rect x={98} y={10} width={96} height={24} rx={3} fill="#090f1d" stroke="#34d399" strokeWidth={1.2} />
            <text x={146} y={26} textAnchor="middle" fill="#fef08a" fontSize="13" fontWeight="900">
              {meta.scoreText ?? 'BIG MATCH'}
            </text>
            {meta.scoreText && (
              <>
                <text x={104} y={23.5} textAnchor="start" fill="#a7f3d0" fontSize="5.8" fontWeight="800">
                  {shortLabel(meta.leftLabel, 5)}
                </text>
                <text x={188} y={23.5} textAnchor="end" fill="#94a3b8" fontSize="5.8" fontWeight="700">
                  {shortLabel(meta.rightLabel, 5)}
                </text>
              </>
            )}

            {/* Celebrating Star in Center */}
            <PixelFootballer
              x={130}
              y={36}
              scale={1.95}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={170} y={76} scale={1.1} />

            {/* Custom Manager on Right Touchline */}
            <EmbeddedManagerSprite
              x={216}
              y={38}
              scale={1.45}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="fierce_glare"
              pose="arms_crossed_smug"
            />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 7) TITLE PARADE (Fireworks + Giant Trophy + Manager + Captain)     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'title_parade' && (
          <g>
            {/* Spotlights */}
            <polygon points="30,0 90,90 140,90 60,0" fill={`url(#${beamId})`} />
            <polygon points="250,0 140,90 190,90 220,0" fill={`url(#${beamId})`} />

            {/* Multi-color Pixel Fireworks in Night Sky */}
            {[42, 118, 224].map((fx, i) => (
              <g key={`fw-${fx}`} transform={`translate(${fx} ${14 + (i % 2) * 8})`}>
                <rect x={0} y={-8} width={2} height={4} fill="#fde047" />
                <rect x={0} y={4} width={2} height={4} fill="#fde047" />
                <rect x={-8} y={0} width={4} height={2} fill="#38bdf8" />
                <rect x={4} y={0} width={4} height={2} fill="#38bdf8" />
                <rect x={-5} y={-5} width={2} height={2} fill="#fb7185" />
                <rect x={4} y={-5} width={2} height={2} fill="#34d399" />
                <rect x={-5} y={4} width={2} height={2} fill="#34d399" />
                <rect x={4} y={4} width={2} height={2} fill="#fb7185" />
              </g>
            ))}

            {/* Championship Stage / Parade Platform */}
            <rect x={44} y={74} width={192} height={18} fill="#1e293b" stroke="#f59e0b" strokeWidth={1.3} />
            <rect x={46} y={76} width={188} height={4} fill={leftColor} opacity={0.85} />

            {/* Captain Raising Arms on Left */}
            <PixelFootballer
              x={68}
              y={32}
              scale={1.85}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Giant Golden Trophy in Dead Center */}
            <PixelTrophyCup x={122} y={36} scale={2.15} />

            {/* Custom Manager Raising Both Arms in Celebration! */}
            <EmbeddedManagerSprite
              x={178}
              y={32}
              scale={1.55}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="cheer_grin"
              pose="arms_up_cheer"
            />

            {/* Confetti Shower */}
            {[24, 58, 94, 152, 196, 236, 260].map((cx, i) => (
              <rect
                key={`cnf-${cx}`}
                x={cx}
                y={10 + (i % 5) * 11}
                width={3}
                height={2}
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#34d399' : '#f472b6'}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 8) AWARDS GALA / BALLON D'OR (Red Carpet + Golden Orb + Plaque)    */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'awards_gala' && (
          <g>
            {/* Crimson Velvet Curtains on Sides */}
            <rect x={0} y={0} width={22} height={92} fill="#7f1d1d" />
            <rect x={22} y={0} width={6} height={92} fill="#991b1b" />
            <rect x={258} y={0} width={22} height={92} fill="#7f1d1d" />
            <rect x={252} y={0} width={6} height={92} fill="#991b1b" />

            {/* Red Carpet & Golden Spotlight */}
            <polygon points="106,0 74,92 206,92 174,0" fill={`url(#${beamId})`} />
            <polygon points="88,68 192,68 220,92 60,92" fill="#991b1b" />
            <rect x={92} y={68} width={96} height={2} fill="#fde047" opacity={0.75} />

            {/* Golden Ballon d'Or / Trophy Pedestal on Left */}
            <rect x={54} y={56} width={24} height={26} fill="#1e293b" stroke="#f59e0b" strokeWidth={1.1} />
            <rect x={60} y={38} width={12} height={12} fill="#f59e0b" />
            <rect x={62} y={36} width={8} height={16} fill="#fbbf24" />
            <rect x={63} y={39} width={3} height={3} fill="#fef9c3" />
            <rect x={62} y={52} width={8} height={4} fill="#b45309" />

            {/* Winner Footballer in Center */}
            <PixelFootballer
              x={116}
              y={28}
              scale={2.05}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Gala Plaque on Right */}
            <rect x={174} y={22} width={74} height={40} rx={3} fill="#141008" stroke="#f59e0b" strokeWidth={1.2} />
            <text x={211} y={34} textAnchor="middle" fill="#fde047" fontSize="6.6" fontWeight="900">
              ★ AWARDS GALA
            </text>
            <text x={211} y={48} textAnchor="middle" fill="#ffffff" fontSize="9.2" fontWeight="900">
              {meta.statChip ?? (meta.playerOvr ? `OVR ${meta.playerOvr}` : 'BEST PLAYER')}
            </text>
            <text x={211} y={58} textAnchor="middle" fill="#cbd5e1" fontSize="6.2" fontWeight="700">
              {shortLabel(meta.leftLabel, 10)}
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 9) CRISIS PRESS / SHOCK DEFEAT (Rain + Mics + Despair Manager)     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'crisis_press' && (
          <g>
            <rect x={0} y={0} width={280} height={92} fill="#090d16" opacity={0.38} />

            {/* Red Alert Scoreboard */}
            <rect x={92} y={8} width={96} height={22} rx={3} fill="#1a060b" stroke="#f43f5e" strokeWidth={1.2} />
            <text x={140} y={23} textAnchor="middle" fill="#fda4af" fontSize="12.5" fontWeight="900">
              {meta.scoreText ?? 'CRISIS'}
            </text>

            {/* Dejected Star on Left */}
            <PixelFootballer
              x={54}
              y={34}
              scale={1.85}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#94a3b8"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Custom Manager Clutching Head in Disbelief Behind Press Mics! */}
            <EmbeddedManagerSprite
              x={152}
              y={34}
              scale={1.55}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="dizzy_shock"
              pose="hands_on_head_despair"
            />

            {/* Press Conference Desk + Microphones */}
            <rect x={126} y={76} width={98} height={16} fill="#1e293b" stroke="#475569" strokeWidth={1} />
            {[138, 152, 166, 180, 194].map((mx, i) => (
              <g key={`mc-${mx}`}>
                <rect x={mx} y={68} width={2} height={8} fill="#94a3b8" />
                <rect x={mx - 2} y={64} width={6} height={5} fill={i % 2 === 0 ? '#f43f5e' : '#38bdf8'} />
              </g>
            ))}

            {/* Slanted Pixel Rain */}
            {[16, 40, 68, 96, 128, 160, 192, 224, 250, 268].map((rx, i) => (
              <rect
                key={`rn-${rx}`}
                x={rx}
                y={8 + (i % 4) * 15}
                width={1}
                height={10}
                fill="#93c5fd"
                opacity={0.48}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 10) VETERAN FAREWELL (Golden Roof Spotlight + Silver Hair Wave)    */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'veteran_farewell' && (
          <g>
            <polygon points="116,0 76,92 204,92 164,0" fill={`url(#${beamId})`} />
            <ellipse cx={140} cy={80} rx={48} ry={8} fill="#fde047" opacity={0.2} />

            <PixelShield x={30} y={30} primary={leftColor} accent="#fde047" scale={1.15} />
            <text x={42} y={66} textAnchor="middle" fill="#e2e8f0" fontSize="6.8" fontWeight="800">
              {shortLabel(meta.leftLabel, 8)}
            </text>

            <PixelFootballer
              x={124}
              y={28}
              scale={2.0}
              pose="farewell"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isVeteran
              isGoalkeeper={isGk}
            />

            <rect x={188} y={26} width={74} height={34} rx={3} fill="#14110a" stroke="#f59e0b" strokeWidth={1.1} />
            <text x={225} y={38} textAnchor="middle" fill="#fde047" fontSize="6.6" fontWeight="900">
              👏 LAST DANCE
            </text>
            <text x={225} y={51} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">
              {meta.playerAge ? `${meta.playerAge}세 은퇴` : '은퇴 헌정'}
            </text>

            {[84, 104, 126, 154, 174, 198].map((px, i) => (
              <rect
                key={`ld-${px}`}
                x={px}
                y={12 + (i % 3) * 16}
                width={2}
                height={2}
                fill={i % 2 === 0 ? '#fef08a' : '#ffffff'}
                opacity={0.85}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 11) WONDERKID RISING (Speed Lines + Blazing Shot + Star Card)      */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'wonderkid_rising' && (
          <g>
            {[24, 36, 48, 60].map((ly, i) => (
              <rect
                key={`sp-${ly}`}
                x={18 + i * 8}
                y={ly}
                width={56 - i * 6}
                height={2}
                fill="#38bdf8"
                opacity={0.42}
              />
            ))}

            <PixelFootballer
              x={84}
              y={30}
              scale={2.0}
              pose="kick"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            <rect x={128} y={58} width={22} height={3} fill="#fde047" opacity={0.55} />
            <rect x={144} y={56} width={16} height={5} fill="#fb923c" opacity={0.75} />
            <PixelFootball x={158} y={53} scale={1.4} />

            <rect x={182} y={18} width={82} height={44} rx={3} fill="#0b1222" stroke="#38bdf8" strokeWidth={1.2} />
            <text x={223} y={30} textAnchor="middle" fill="#7dd3fc" fontSize="6.6" fontWeight="900">
              ★ {meta.playerAge ? `${meta.playerAge}세 초신성` : 'WONDERKID'}
            </text>
            <text x={223} y={45} textAnchor="middle" fill="#ffffff" fontSize="9.8" fontWeight="900">
              {meta.statChip ?? `OVR ${meta.playerOvr ?? 84}`}
            </text>
            <text x={223} y={56} textAnchor="middle" fill="#94a3b8" fontSize="6.4" fontWeight="700">
              {shortLabel(meta.leftLabel, 10)}
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 12) SUMMER BOSMAN / BUYOUT SALE (Sunset + Suitcase + Tag)          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'summer_bosman' && (
          <g>
            {/* Summer pitch strip */}
            <rect x={0} y={62} width={280} height={30} fill="#0b281e" />
            <rect x={0} y={62} width={280} height={2} fill="#f59e0b" opacity={0.35} />

            {/* Left Origin / Selling Club Crest */}
            <PixelShield x={26} y={28} primary={leftColor} accent="#fef08a" scale={1.15} />
            <text x={38} y={64} textAnchor="middle" fill="#fed7aa" fontSize="6.8" fontWeight="800">
              {shortLabel(meta.leftLabel, 8)}
            </text>

            {/* Pixel Travel Suitcase next to player */}
            <rect x={92} y={64} width={18} height={14} fill="#b45309" stroke="#fde047" strokeWidth={1} />
            <rect x={97} y={60} width={8} height={4} fill="none" stroke="#fde047" strokeWidth={1.2} />
            <rect x={96} y={68} width={10} height={4} fill="#14b8a6" />

            {/* Player Ready for Summer Move */}
            <PixelFootballer
              x={124}
              y={28}
              scale={1.95}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Giant Summer Tag Card */}
            <rect x={182} y={20} width={82} height={42} rx={3} fill="#160f08" stroke="#f59e0b" strokeWidth={1.3} />
            <text x={223} y={32} textAnchor="middle" fill="#fbbf24" fontSize="6.5" fontWeight="900">
              ☀ SUMMER MARKET
            </text>
            <text x={223} y={46} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">
              {meta.statChip ?? meta.rightLabel ?? 'FREE AGENT'}
            </text>
            <text x={223} y={57} textAnchor="middle" fill="#99f6e4" fontSize="6.2" fontWeight="800">
              NFS 해제 · 즉각 영입
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 13) DRAMATIC COMEBACK (90+' Clock + Ball Smashing Net + Roar)      */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'dramatic_comeback' && (
          <g>
            {/* Electric Stadium Spotlights */}
            <polygon points="18,8 100,90 150,90 28,8" fill={`url(#${beamId})`} />
            <polygon points="262,8 130,90 180,90 252,8" fill={`url(#${beamId})`} />

            {/* Digital 90+' Blazing Clock */}
            <rect x={14} y={10} width={62} height={24} rx={3} fill="#1a0608" stroke="#facc15" strokeWidth={1.3} />
            <text x={45} y={26} textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900">
              90+3&apos;
            </text>

            {/* Scoreboard */}
            <rect x={92} y={10} width={96} height={24} rx={3} fill="#090f1d" stroke="#facc15" strokeWidth={1.3} />
            <text x={140} y={26} textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">
              {meta.scoreText ?? '2 - 1'}
            </text>

            {/* Goal Net on Right with Ball Smashing Top Corner! */}
            <rect x={210} y={30} width={54} height={44} fill="none" stroke="#f8fafc" strokeWidth={2} />
            {[220, 230, 240, 250].map((gx) => (
              <rect key={`gn-${gx}`} x={gx} y={31} width={1} height={42} fill="#cbd5e1" opacity={0.35} />
            ))}
            {[40, 50, 60].map((gy) => (
              <rect key={`gh-${gy}`} x={211} y={gy} width={52} height={1} fill="#cbd5e1" opacity={0.35} />
            ))}
            {/* Shockwave + Blazing Ball in Net */}
            <rect x={182} y={40} width={38} height={4} fill="#fde047" opacity={0.75} />
            <rect x={214} y={34} width={16} height={16} fill="#f97316" opacity={0.35} />
            <PixelFootball x={220} y={38} scale={1.45} />

            {/* Celebrating Hero in Center */}
            <PixelFootballer
              x={108}
              y={34}
              scale={2.05}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Corner Flag + Confetti */}
            <rect x={76} y={44} width={2} height={36} fill="#f8fafc" />
            <rect x={78} y={44} width={10} height={6} fill="#facc15" />
            {[36, 72, 168, 198, 244].map((fx, i) => (
              <rect
                key={`dc-${fx}`}
                x={fx}
                y={12 + (i % 3) * 10}
                width={3}
                height={2}
                fill={i % 2 === 0 ? '#fde047' : '#34d399'}
              />
            ))}
          </g>
        )}

        {/* ── Editorial Broadcast Lower-Third Caption Bar (Never covers the pixel art!) ── */}
        <rect x={0} y={92} width={280} height={20} fill="#05080f" opacity={0.94} />
        <rect x={0} y={92} width={280} height={1.2} fill={glowColor} opacity={0.85} />
        <rect x={8} y={97} width={4} height={10} fill={glowColor} />
        <text x={17} y={104.5} textAnchor="start" fill="#ffffff" fontSize="8" fontWeight="900">
          {meta.playerName
            ? `${shortLabel(meta.playerName, 14)}${meta.playerOvr ? ` (OVR ${meta.playerOvr})` : ''}`
            : shortLabel(meta.leftLabel ?? 'BREAKING', 16)}
        </text>
        <text x={272} y={104.5} textAnchor="end" fill="#fde047" fontSize="7.2" fontWeight="800">
          {shortLabel(meta.badgeText ?? 'BREAKING NEWS', 22)}
        </text>
      </svg>
    </div>
  );
}
