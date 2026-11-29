import { useId } from 'react';
import type { NewsHeroVisualMeta } from '../../types/dynasty';

interface NewsHeroVisualSvgProps {
  meta: NewsHeroVisualMeta;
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
  | 'celebrate' // Arms raised high in triumph
  | 'kick'      // Dynamic shooting / dribbling stride with ball
  | 'farewell'  // Veteran waving & applauding fans under spotlight
  | 'transfer'  // Holding up new club jersey / scarf
  | 'training'  // Intense training sprint with aura
  | 'dejected'; // Head down / hands on hips after shock defeat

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

/**
 * Crisp 16x24 retro-modern pixel footballer sprite with 6 distinct editorial poses,
 * deterministic skin/hair appearance per player, club kit colors, boots, and football.
 */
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
      {/* Eyes */}
      <rect x={6} y={pose === 'dejected' ? 7 : 5} width={1} height={1} fill="#0f172a" />
      <rect x={9} y={pose === 'dejected' ? 7 : 5} width={1} height={1} fill="#0f172a" />
      {/* Hair variations */}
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
      {/* Jersey stripe & collar highlight */}
      <rect x={6} y={9} width={4} height={1} fill={accentColor} />
      <rect x={7} y={10} width={2} height={6} fill={accentColor} opacity={0.85} />
      <rect x={4} y={15} width={8} height={1} fill="#0f172a" opacity={0.25} />

      {/* Arms by Pose */}
      {pose === 'celebrate' && (
        <>
          {/* Both arms raised high! */}
          <rect x={2} y={5} width={2} height={5} fill={kit} />
          <rect x={2} y={2} width={2} height={3} fill={skin} />
          <rect x={12} y={5} width={2} height={5} fill={kit} />
          <rect x={12} y={2} width={2} height={3} fill={skin} />
        </>
      )}
      {pose === 'farewell' && (
        <>
          {/* Right hand raised waving goodbye, left hand applauding near chest */}
          <rect x={2} y={9} width={2} height={4} fill={kit} />
          <rect x={3} y={12} width={2} height={2} fill={skin} />
          <rect x={12} y={5} width={2} height={5} fill={kit} />
          <rect x={12} y={2} width={2} height={3} fill={skin} />
        </>
      )}
      {pose === 'kick' && (
        <>
          {/* Dynamic running/shooting balance arms */}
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
          {/* Arms outstretched holding up a scarf/contract banner */}
          <rect x={1} y={9} width={3} height={2} fill={kit} />
          <rect x={0} y={9} width={2} height={2} fill={skin} />
          <rect x={12} y={9} width={3} height={2} fill={kit} />
          <rect x={14} y={9} width={2} height={2} fill={skin} />
        </>
      )}
      {pose === 'dejected' && (
        <>
          {/* Hands on hips */}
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
          {/* Planted left leg + kicking right leg */}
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

/**
 * Editorial Sports-Newspaper Pixel-Art Hero Banner (280x104):
 * Renders rich context-matched scenes featuring pixel footballers in dynamic poses,
 * transfer arrows, stadium scoreboards, training auras, veteran farewells, and golden boot races.
 */
export function NewsHeroVisualSvg({
  meta,
  className = '',
}: NewsHeroVisualSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `nh-glow-${uid}`;
  const beamId = `nh-beam-${uid}`;

  const kind =
    meta.kind === 'big_match'
      ? meta.isLoss
        ? 'shock_defeat'
        : 'big_win'
      : meta.kind;

  const leftColor = meta.leftColor ?? '#38bdf8';
  const rightColor = meta.rightColor ?? '#10b981';
  const playerSeed = meta.playerSeed ?? meta.playerName ?? 'player-star';
  const isGk = meta.playerPosition === 'GK';

  const glowColor =
    kind === 'training_boom'
      ? '#f97316'
      : kind === 'tactics_alert' || kind === 'shock_defeat'
        ? '#ef4444'
        : kind === 'transfer_deal' || kind === 'golden_race'
          ? '#f59e0b'
          : kind === 'last_dance'
            ? '#fde047'
            : kind === 'rising_star'
              ? '#38bdf8'
              : '#10b981';

  return (
    <div className={`relative w-full overflow-hidden bg-[#060911] ${className}`}>
      <svg
        viewBox="0 0 280 104"
        role="img"
        aria-label={meta.badgeText ?? '톱 뉴스 도트 일러스트'}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="44%" r="52%">
            <stop offset="0%" stopColor={glowColor} stopOpacity="0.34" />
            <stop offset="60%" stopColor="#0f172a" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#060911" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={beamId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Base Night Arena Sky + Stands + Turf */}
        <rect x={0} y={0} width={280} height={104} fill="#070b14" />
        <rect x={0} y={12} width={280} height={18} fill="#0b1120" />
        <rect x={0} y={30} width={280} height={24} fill="#10182b" />
        {/* Stadium Stands */}
        <rect x={0} y={40} width={280} height={16} fill="#0c1220" />
        <rect x={0} y={40} width={280} height={1} fill="#1e293b" />
        {[14, 34, 52, 74, 98, 126, 154, 182, 206, 228, 248, 264].map((cx, i) => (
          <rect
            key={`cl-${cx}`}
            x={cx}
            y={43 + (i % 3) * 3}
            width={2}
            height={1}
            fill={i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#38bdf8' : '#ffffff'}
            opacity={0.55}
          />
        ))}
        {/* Pitch Turf */}
        <rect x={0} y={56} width={280} height={48} fill="#0b221a" />
        {[0, 40, 80, 120, 160, 200, 240].map((sx, idx) => (
          <rect
            key={`tf-${sx}`}
            x={sx}
            y={56}
            width={20}
            height={48}
            fill={idx % 2 === 0 ? '#0f2c21' : '#091d16'}
          />
        ))}
        <rect x={0} y={58} width={280} height={1} fill="#34d399" opacity={0.22} />

        {/* Floodlights + Radial Atmosphere */}
        <rect x={14} y={6} width={10} height={3} fill="#fef08a" opacity={0.85} />
        <rect x={256} y={6} width={10} height={3} fill="#fef08a" opacity={0.85} />
        <ellipse cx={140} cy={46} rx={114} ry={44} fill={`url(#${glowId})`} />

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 1) TRANSFER DEAL / RIVAL BIG MOVE / NFS RUMOR (Arrow + Player Kit) */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'transfer_deal' && (
          <g>
            {/* Camera flashes in pressroom */}
            <rect x={22} y={20} width={3} height={3} fill="#ffffff" opacity={0.85} />
            <rect x={252} y={24} width={3} height={3} fill="#fef08a" opacity={0.85} />
            <rect x={198} y={14} width={2} height={2} fill="#ffffff" opacity={0.7} />

            {/* Left Origin Club Crest + Label */}
            <PixelShield x={26} y={28} primary={leftColor} accent="#f8fafc" scale={1.15} />
            <text x={38} y={63} textAnchor="middle" fill="#cbd5e1" fontSize="7.2" fontWeight="800">
              {shortLabel(meta.leftLabel, 8)}
            </text>

            {/* Bold Pixel Transfer Arrow passing behind/through center footballer */}
            <g transform="translate(64 38)">
              <rect x={0} y={5} width={118} height={8} fill="#f59e0b" opacity={0.28} />
              <rect x={2} y={7} width={12} height={4} fill="#fbbf24" opacity={0.55} />
              <rect x={18} y={7} width={18} height={4} fill="#fbbf24" opacity={0.8} />
              <rect x={40} y={6} width={88} height={6} fill="#f59e0b" />
              <rect x={40} y={7} width={88} height={2} fill="#fef08a" />
              {/* Pixel Arrowhead */}
              <rect x={126} y={2} width={4} height={14} fill="#f59e0b" />
              <rect x={130} y={4} width={4} height={10} fill="#fbbf24" />
              <rect x={134} y={6} width={4} height={6} fill="#fde047" />
              <rect x={138} y={8} width={3} height={2} fill="#ffffff" />
            </g>

            {/* Center Pixel Footballer holding up new club kit! */}
            <PixelFootballer
              x={124}
              y={26}
              scale={1.85}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Right Destination Club Crest + Label */}
            <PixelShield x={230} y={28} primary={rightColor} accent="#fef08a" scale={1.15} />
            <text x={242} y={63} textAnchor="middle" fill="#ecfdf5" fontSize="7.2" fontWeight="900">
              {shortLabel(meta.rightLabel, 8)}
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 2) BIG WIN / DOMINANT MATCH (Celebrating Star + Teammate + Score)  */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'big_win' && (
          <g>
            {/* Stadium Floodlight Spotlights */}
            <polygon points="18,9 92,84 134,84 22,9" fill={`url(#${beamId})`} />
            <polygon points="262,9 148,84 190,84 258,9" fill={`url(#${beamId})`} />

            {/* Compact Scoreboard Top-Center */}
            <rect x={92} y={10} width={96} height={24} rx={3} fill="#090f1d" stroke="#34d399" strokeWidth={1.2} />
            <text x={140} y={26} textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">
              {meta.scoreText ?? '3 - 0'}
            </text>
            <text x={100} y={24} textAnchor="start" fill="#a7f3d0" fontSize="6" fontWeight="800">
              {shortLabel(meta.leftLabel, 5)}
            </text>
            <text x={180} y={24} textAnchor="end" fill="#94a3b8" fontSize="6" fontWeight="700">
              {shortLabel(meta.rightLabel, 5)}
            </text>

            {/* Left Opponent Defender looking stunned */}
            <PixelFootballer
              x={44}
              y={36}
              scale={1.45}
              pose="dejected"
              jerseyColor={rightColor}
              accentColor="#cbd5e1"
              seed={`${playerSeed}-opp`}
            />

            {/* Hero Celebrating Star in Center Foreground */}
            <PixelFootballer
              x={124}
              y={32}
              scale={1.9}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Right Teammate running to celebrate + Ball */}
            <PixelFootballer
              x={198}
              y={36}
              scale={1.5}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#f8fafc"
              seed={`${playerSeed}-mate`}
              flipX
            />
            <PixelFootball x={165} y={69} scale={1.1} />

            {/* Confetti / Victory Fireworks */}
            {[36, 72, 110, 168, 208, 242].map((fx, i) => (
              <rect
                key={`cf-${fx}`}
                x={fx}
                y={14 + (i % 4) * 9}
                width={3}
                height={2}
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#34d399' : '#38bdf8'}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 3) SHOCK DEFEAT (Rainy Night + Dejected Player + Opponent Win)     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'shock_defeat' && (
          <g>
            {/* Dark storm overlay */}
            <rect x={0} y={0} width={280} height={82} fill="#090d16" opacity={0.32} />

            {/* Scoreboard */}
            <rect x={92} y={10} width={96} height={24} rx={3} fill="#14070c" stroke="#f43f5e" strokeWidth={1.2} />
            <text x={140} y={26} textAnchor="middle" fill="#fda4af" fontSize="13.5" fontWeight="900">
              {meta.scoreText ?? '0 - 2'}
            </text>
            <text x={100} y={24} textAnchor="start" fill="#e2e8f0" fontSize="6" fontWeight="800">
              {shortLabel(meta.leftLabel, 5)}
            </text>
            <text x={180} y={24} textAnchor="end" fill="#fda4af" fontSize="6" fontWeight="800">
              {shortLabel(meta.rightLabel, 5)}
            </text>

            {/* Our Dejected Star in Foreground */}
            <PixelFootballer
              x={88}
              y={34}
              scale={1.85}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#94a3b8"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Celebrating Opponent in Background Right */}
            <PixelFootballer
              x={186}
              y={38}
              scale={1.45}
              pose="celebrate"
              jerseyColor={rightColor}
              accentColor="#fef08a"
              seed={`${playerSeed}-rival`}
              flipX
            />
            <PixelFootball x={144} y={70} scale={1} />

            {/* Pixel Rain Streaks */}
            {[18, 42, 66, 98, 128, 156, 184, 214, 240, 264].map((rx, i) => (
              <rect
                key={`rn-${rx}`}
                x={rx}
                y={8 + (i % 4) * 14}
                width={1}
                height={9}
                fill="#93c5fd"
                opacity={0.45}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 4) TRAINING BOOM / ⚡PREMONITION / 🔥MEGA AWAKENING                */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'training_boom' && (
          <g>
            {/* Training mini-goals, cones & agility ladder */}
            <rect x={20} y={44} width={32} height={22} fill="none" stroke="#e2e8f0" strokeWidth={1.5} opacity={0.45} />
            <rect x={228} y={44} width={32} height={22} fill="none" stroke="#e2e8f0" strokeWidth={1.5} opacity={0.45} />
            {[64, 80, 196, 212].map((cx) => (
              <rect key={`cn-${cx}`} x={cx} y={68} width={4} height={4} fill="#f97316" />
            ))}

            {/* Glowing Awakening Aura Rings behind the trainee */}
            <ellipse
              cx={140}
              cy={50}
              rx={34}
              ry={26}
              fill="none"
              stroke={meta.ovrBefore ? '#f97316' : '#a78bfa'}
              strokeWidth={2}
              strokeDasharray="4 3"
              opacity={0.8}
            />
            <ellipse
              cx={140}
              cy={50}
              rx={22}
              ry={18}
              fill={meta.ovrBefore ? '#ea580c' : '#7c3aed'}
              opacity={0.22}
            />

            {/* Training Pixel Footballer exploding with energy */}
            <PixelFootballer
              x={124}
              y={26}
              scale={1.9}
              pose="training"
              jerseyColor={leftColor}
              accentColor={meta.ovrBefore ? '#fde047' : '#c4b5fd'}
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={162} y={64} scale={1.1} />

            {/* OVR Surge Floating Badge on Right */}
            {meta.playerOvr && (
              <g transform="translate(182 18)">
                <rect x={0} y={0} width={76} height={24} rx={4} fill="#1c0d08" stroke="#f97316" strokeWidth={1.2} />
                <text x={38} y={10} textAnchor="middle" fill="#fdba74" fontSize="6.2" fontWeight="900">
                  {meta.ovrBefore ? 'AWAKENING SURGE' : '⚡ POTENTIAL UP'}
                </text>
                <text x={38} y={20} textAnchor="middle" fill="#fef08a" fontSize="9.5" fontWeight="900">
                  {meta.ovrBefore
                    ? `${meta.ovrBefore} ➔ ${meta.playerOvr}`
                    : `OVR ${meta.playerOvr} ⚡`}
                </text>
              </g>
            )}

            {/* Rising pixel embers */}
            {[98, 114, 128, 152, 168, 180].map((ex, i) => (
              <rect
                key={`eb-${ex}`}
                x={ex}
                y={10 + (i % 4) * 10}
                width={2}
                height={3}
                fill={meta.ovrBefore ? (i % 2 === 0 ? '#fde047' : '#fb7185') : '#67e8f9'}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 5) LAST DANCE / VETERAN RETIREMENT FAREWELL                        */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'last_dance' && (
          <g>
            {/* Warm Golden Farewell Spotlight from stadium roof */}
            <polygon points="116,0 78,86 202,86 164,0" fill={`url(#${beamId})`} />
            <ellipse cx={140} cy={74} rx={44} ry={8} fill="#fde047" opacity={0.18} />

            {/* Club Crest quietly gleaming on left */}
            <PixelShield x={32} y={28} primary={leftColor} accent="#fde047" scale={1.05} />
            <text x={42} y={60} textAnchor="middle" fill="#e2e8f0" fontSize="6.8" fontWeight="800">
              {shortLabel(meta.leftLabel, 8)}
            </text>

            {/* Veteran Footballer (silver/grey hair) waving goodbye to cheering stands */}
            <PixelFootballer
              x={124}
              y={26}
              scale={1.95}
              pose="farewell"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isVeteran
              isGoalkeeper={isGk}
            />

            {/* Floating Farewell Plaque on Right */}
            <rect x={188} y={24} width={72} height={32} rx={4} fill="#14110a" stroke="#f59e0b" strokeWidth={1.1} />
            <text x={224} y={35} textAnchor="middle" fill="#fde047" fontSize="6.5" fontWeight="900">
              LAST DANCE
            </text>
            <text x={224} y={47} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">
              {meta.playerAge ? `${meta.playerAge}세 은퇴` : '은퇴 예고'}
            </text>

            {/* Golden falling petals / applause sparkles */}
            {[88, 106, 126, 154, 174, 194].map((px, i) => (
              <rect
                key={`ld-${px}`}
                x={px}
                y={12 + (i % 3) * 14}
                width={2}
                height={2}
                fill={i % 2 === 0 ? '#fef08a' : '#ffffff'}
                opacity={0.85}
              />
            ))}
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 6) RISING WONDERKID / GOLDEN BOOT RACE (Dynamic Shooting Action)   */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {(kind === 'rising_star' || kind === 'golden_race') && (
          <g>
            {/* Dynamic motion speed lines */}
            {[26, 36, 48, 58].map((ly, i) => (
              <rect
                key={`sp-${ly}`}
                x={20 + i * 8}
                y={ly}
                width={52 - i * 6}
                height={2}
                fill={kind === 'golden_race' ? '#fde047' : '#38bdf8'}
                opacity={0.35}
              />
            ))}

            {/* Dynamic Shooting/Dribbling Star Footballer */}
            <PixelFootballer
              x={84}
              y={27}
              scale={1.9}
              pose="kick"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Blazing Football + Trail flying toward goal */}
            <rect x={128} y={55} width={22} height={3} fill="#fde047" opacity={0.5} />
            <rect x={144} y={53} width={16} height={5} fill="#fb923c" opacity={0.7} />
            <PixelFootball x={158} y={50} scale={1.35} />

            {/* Right Side Stat / Wonderkid Spotlight Card */}
            <rect
              x={182}
              y={18}
              width={80}
              height={42}
              rx={4}
              fill="#0b1222"
              stroke={kind === 'golden_race' ? '#f59e0b' : '#38bdf8'}
              strokeWidth={1.2}
            />
            <text
              x={222}
              y={29}
              textAnchor="middle"
              fill={kind === 'golden_race' ? '#fde047' : '#7dd3fc'}
              fontSize="6.4"
              fontWeight="900"
            >
              {kind === 'golden_race' ? '👑 GOLDEN RACE' : `★ ${meta.playerAge ?? 19}세 초신성`}
            </text>
            <text x={222} y={43} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">
              {meta.statChip ?? `OVR ${meta.playerOvr ?? 84}`}
            </text>
            <text x={222} y={54} textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontWeight="700">
              {shortLabel(meta.leftLabel, 9)}
            </text>
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* 7) TACTICAL EXPOSURE ALERT (Tactics Board + Counter Radar)         */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {kind === 'tactics_alert' && (
          <g>
            {/* Green Tactical Pitch Board on Left-Center */}
            <rect x={30} y={14} width={136} height={64} rx={4} fill="#0c261c" stroke="#f87171" strokeWidth={1.4} />
            <rect x={97} y={14} width={1} height={64} fill="#34d399" opacity={0.3} />
            <circle cx={98} cy={46} r={11} fill="none" stroke="#34d399" strokeWidth={1} opacity={0.35} />
            {/* Formation Nodes + Red Counter Interception Lines */}
            <rect x={48} y={26} width={6} height={6} fill="#38bdf8" />
            <rect x={48} y={58} width={6} height={6} fill="#38bdf8" />
            <rect x={78} y={42} width={6} height={6} fill="#38bdf8" />
            <rect x={128} y={26} width={6} height={6} fill="#ef4444" />
            <rect x={128} y={58} width={6} height={6} fill="#ef4444" />
            <line x1={126} y1={29} x2={86} y2={44} stroke="#f87171" strokeWidth={2} strokeDasharray="3 2" />
            <line x1={126} y1={61} x2={86} y2={46} stroke="#f87171" strokeWidth={2} strokeDasharray="3 2" />

            {/* Concerned Player on Right */}
            <PixelFootballer
              x={198}
              y={30}
              scale={1.8}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#f87171"
              seed={playerSeed}
            />
          </g>
        )}

        {/* ── Editorial Broadcast Lower-Third Caption Bar (Never covers the pixel art!) ── */}
        <rect x={0} y={84} width={280} height={20} fill="#060a12" opacity={0.92} />
        <rect x={0} y={84} width={280} height={1.2} fill={glowColor} opacity={0.75} />
        <rect x={8} y={89} width={4} height={10} fill={glowColor} />
        <text x={17} y={96.5} textAnchor="start" fill="#ffffff" fontSize="8" fontWeight="900">
          {meta.playerName
            ? `${shortLabel(meta.playerName, 14)}${meta.playerOvr ? ` (OVR ${meta.playerOvr})` : ''}`
            : shortLabel(meta.leftLabel ?? 'BREAKING', 16)}
        </text>
        <text x={272} y={96.5} textAnchor="end" fill="#fde047" fontSize="7.2" fontWeight="800">
          {shortLabel(meta.badgeText ?? 'BREAKING NEWS', 22)}
        </text>
      </svg>
    </div>
  );
}
