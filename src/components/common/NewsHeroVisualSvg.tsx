import { useId } from 'react';
import type { NewsHeroVisualMeta } from '../../types/dynasty';

interface NewsHeroVisualSvgProps {
  meta: NewsHeroVisualMeta;
  className?: string;
}

function shortClub(name?: string, max = 9): string {
  if (!name) return 'CLUB';
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function PixelShield({
  x,
  y,
  primary,
  accent,
}: {
  x: number;
  y: number;
  primary: string;
  accent: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* Dark pixel border */}
      <rect x={2} y={0} width={20} height={2} fill="#0f172a" />
      <rect x={0} y={2} width={24} height={14} fill="#0f172a" />
      <rect x={2} y={16} width={20} height={4} fill="#0f172a" />
      <rect x={5} y={20} width={14} height={3} fill="#0f172a" />
      <rect x={8} y={23} width={8} height={2} fill="#0f172a" />
      <rect x={10} y={25} width={4} height={2} fill="#0f172a" />
      {/* Inner crest fill */}
      <rect x={2} y={2} width={20} height={14} fill={primary} />
      <rect x={4} y={16} width={16} height={4} fill={primary} />
      <rect x={7} y={20} width={10} height={3} fill={primary} />
      <rect x={10} y={23} width={4} height={2} fill={primary} />
      {/* Sash / stripe accent */}
      <rect x={9} y={2} width={6} height={21} fill={accent} opacity={0.9} />
      <rect x={2} y={8} width={20} height={3} fill={accent} opacity={0.35} />
      {/* Top highlight */}
      <rect x={3} y={2} width={18} height={1} fill="#ffffff" opacity={0.35} />
    </g>
  );
}

/**
 * Pixel-art hero illustration banner for the Top Headline news card (280x96).
 * Supports transfer arrow deals, big-match stadium scoreboards, training explosions,
 * tactical exposure boards, and rising-star spotlights.
 */
export function NewsHeroVisualSvg({
  meta,
  className = '',
}: NewsHeroVisualSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `news-glow-${uid}`;

  const leftColor = meta.leftColor ?? '#38bdf8';
  const rightColor = meta.rightColor ?? '#10b981';

  return (
    <div className={`relative w-full overflow-hidden bg-[#070b14] ${className}`}>
      <svg
        viewBox="0 0 280 96"
        role="img"
        aria-label={meta.badgeText ?? '주요 뉴스 일러스트'}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="46%" r="52%">
            <stop
              offset="0%"
              stopColor={
                meta.kind === 'training_boom'
                  ? '#f97316'
                  : meta.kind === 'tactics_alert'
                    ? '#ef4444'
                    : meta.kind === 'transfer_deal'
                      ? '#f59e0b'
                      : meta.isLoss
                        ? '#ef4444'
                        : '#10b981'
              }
              stopOpacity="0.34"
            />
            <stop offset="65%" stopColor="#0f172a" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#070b14" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Base night arena backdrop */}
        <rect x={0} y={0} width={280} height={96} fill="#070b14" />
        <rect x={0} y={14} width={280} height={18} fill="#0b1120" />
        <rect x={0} y={32} width={280} height={24} fill="#101829" />
        <rect x={0} y={56} width={280} height={40} fill="#0b1f18" />
        {/* Mowed turf pixel stripes */}
        {[0, 40, 80, 120, 160, 200, 240].map((sx, idx) => (
          <rect
            key={`t-${sx}`}
            x={sx}
            y={56}
            width={20}
            height={40}
            fill={idx % 2 === 0 ? '#0e2920' : '#091b15'}
          />
        ))}
        {/* Subtle floodlights */}
        <rect x={16} y={7} width={9} height={3} fill="#fef08a" opacity={0.8} />
        <rect x={255} y={7} width={9} height={3} fill="#fef08a" opacity={0.8} />
        <ellipse cx={140} cy={45} rx={108} ry={42} fill={`url(#${glowId})`} />

        {/* ── 1) TRANSFER DEAL / NFS RUMOR / HIJACKING WITH BOLD PIXEL ARROW ── */}
        {meta.kind === 'transfer_deal' && (
          <g>
            {/* Pressroom LED strip */}
            <rect x={0} y={53} width={280} height={3} fill="#1f1612" />
            <rect x={10} y={54} width={70} height={1} fill="#f59e0b" opacity={0.8} />
            <rect x={95} y={54} width={90} height={1} fill="#fde047" opacity={0.9} />
            <rect x={200} y={54} width={70} height={1} fill="#10b981" opacity={0.8} />

            {/* Left Club Crest Box */}
            <rect x={22} y={24} width={66} height={52} rx={4} fill="#0d1422" opacity={0.92} />
            <rect x={22} y={24} width={66} height={2} fill={leftColor} />
            <PixelShield x={43} y={30} primary={leftColor} accent="#f8fafc" />
            <text
              x={55}
              y={69}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="7.5"
              fontWeight="800"
            >
              {shortClub(meta.leftLabel, 8)}
            </text>

            {/* Bold Animated-style Pixel Transfer Arrow (Left -> Right) */}
            <g transform="translate(96 36)">
              {/* Arrow glow trail */}
              <rect x={0} y={10} width={58} height={10} fill="#f59e0b" opacity={0.2} />
              {/* Dashed trail pixels */}
              <rect x={2} y={12} width={6} height={6} fill="#fbbf24" opacity={0.45} />
              <rect x={11} y={12} width={8} height={6} fill="#fbbf24" opacity={0.7} />
              {/* Solid arrow shaft */}
              <rect x={22} y={11} width={44} height={8} fill="#f59e0b" />
              <rect x={22} y={12} width={44} height={3} fill="#fef08a" />
              {/* Pixel arrowhead */}
              <rect x={64} y={5} width={4} height={20} fill="#f59e0b" />
              <rect x={68} y={7} width={4} height={16} fill="#fbbf24" />
              <rect x={72} y={9} width={4} height={12} fill="#fde047" />
              <rect x={76} y={11} width={4} height={8} fill="#fef9c3" />
              <rect x={80} y={13} width={4} height={4} fill="#ffffff" />
            </g>

            {/* Center Player Name & OVR Pill above the arrow */}
            <rect x={95} y={11} width={90} height={18} rx={3} fill="#140f08" stroke="#f59e0b" strokeWidth={1} />
            <text
              x={140}
              y={23}
              textAnchor="middle"
              fill="#fef08a"
              fontSize="8.5"
              fontWeight="900"
            >
              {meta.playerName ? `${shortClub(meta.playerName, 9)}` : 'BIG DEAL'}
              {meta.playerOvr ? ` · ${meta.playerOvr}` : ''}
            </text>

            {/* Transfer Status Tag under arrow */}
            <rect x={102} y={67} width={76} height={13} rx={2} fill="#090d16" stroke="#fbbf24" strokeWidth={0.8} />
            <text
              x={140}
              y={76}
              textAnchor="middle"
              fill="#fde047"
              fontSize="7"
              fontWeight="900"
            >
              {meta.badgeText ?? 'TRANSFER SCOOP'}
            </text>

            {/* Right Club Crest Box */}
            <rect x={192} y={24} width={66} height={52} rx={4} fill="#0d1422" opacity={0.92} />
            <rect x={192} y={24} width={66} height={2} fill={rightColor} />
            <PixelShield x={213} y={30} primary={rightColor} accent="#fef08a" />
            <text
              x={225}
              y={69}
              textAnchor="middle"
              fill="#ecfdf5"
              fontSize="7.5"
              fontWeight="800"
            >
              {shortClub(meta.rightLabel, 8)}
            </text>
          </g>
        )}

        {/* ── 2) BIG MATCH SCOREBOARD ILLUSTRATION ── */}
        {meta.kind === 'big_match' && (
          <g>
            {/* Stadium Scoreboard Frame */}
            <rect x={44} y={14} width={192} height={56} rx={4} fill="#0a0f1c" stroke={meta.isLoss ? '#f43f5e' : '#34d399'} strokeWidth={1.5} />
            <rect x={45} y={15} width={190} height={10} fill={meta.isLoss ? '#4c0519' : '#064e3b'} />
            <text
              x={140}
              y={22.5}
              textAnchor="middle"
              fill={meta.isLoss ? '#fecdd3' : '#a7f3d0'}
              fontSize="6.8"
              fontWeight="900"
            >
              {meta.badgeText ?? (meta.isLoss ? 'SHOCK DEFEAT · FULL TIME' : 'BIG MATCH · FULL TIME')}
            </text>

            {/* Left Team */}
            <PixelShield x={54} y={31} primary={leftColor} accent="#f8fafc" />
            <text x={66} y={66} textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="800">
              {shortClub(meta.leftLabel, 8)}
            </text>

            {/* Giant Score */}
            <rect x={102} y={31} width={76} height={26} rx={3} fill="#050811" stroke="#334155" strokeWidth={1} />
            <text
              x={140}
              y={49}
              textAnchor="middle"
              fill={meta.isLoss ? '#fda4af' : '#fef08a'}
              fontSize="16"
              fontWeight="900"
            >
              {meta.scoreText ?? '2 - 0'}
            </text>
            {meta.playerName && (
              <text x={140} y={66} textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontWeight="700">
                MOM · {shortClub(meta.playerName, 11)}
              </text>
            )}

            {/* Right Team */}
            <PixelShield x={202} y={31} primary={rightColor} accent="#e2e8f0" />
            <text x={214} y={66} textAnchor="middle" fill="#cbd5e1" fontSize="7" fontWeight="800">
              {shortClub(meta.rightLabel, 8)}
            </text>

            {/* Victory sparkles or defeat pixel rain */}
            {meta.isLoss ? (
              <g opacity={0.55}>
                {[20, 38, 86, 120, 165, 210, 248, 266].map((rx, idx) => (
                  <rect
                    key={`rain-${rx}`}
                    x={rx}
                    y={10 + (idx % 3) * 18}
                    width={1}
                    height={8}
                    fill="#93c5fd"
                  />
                ))}
              </g>
            ) : (
              <g>
                <rect x={22} y={24} width={3} height={3} fill="#fde047" />
                <rect x={30} y={40} width={2} height={2} fill="#34d399" />
                <rect x={252} y={26} width={3} height={3} fill="#fde047" />
                <rect x={246} y={44} width={2} height={2} fill="#38bdf8" />
                <rect x={138} y={6} width={4} height={4} fill="#fef08a" />
              </g>
            )}
          </g>
        )}

        {/* ── 3) TRAINING GROUND / PREMONITION / MEGA AWAKENING ── */}
        {meta.kind === 'training_boom' && (
          <g>
            {/* Training cones & mini goal */}
            <rect x={24} y={50} width={28} height={18} fill="none" stroke="#cbd5e1" strokeWidth={1.5} opacity={0.45} />
            <rect x={228} y={50} width={28} height={18} fill="none" stroke="#cbd5e1" strokeWidth={1.5} opacity={0.45} />
            <rect x={68} y={76} width={4} height={4} fill="#f97316" />
            <rect x={208} y={76} width={4} height={4} fill="#f97316" />

            {/* Central Awakening / Premonition Pixel Card */}
            <rect x={76} y={13} width={128} height={68} rx={5} fill="#140c18" stroke="#f97316" strokeWidth={1.6} />
            <rect x={78} y={15} width={124} height={11} fill="#431407" />
            <text x={140} y={23} textAnchor="middle" fill="#fdba74" fontSize="7" fontWeight="900">
              {meta.badgeText ?? '⚡ POTENTIAL SURGE'}
            </text>
            <text x={140} y={43} textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">
              {shortClub(meta.playerName, 12)}
            </text>
            <text x={140} y={60} textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900">
              {meta.ovrBefore && meta.playerOvr
                ? `OVR ${meta.ovrBefore} ➔ ${meta.playerOvr} (+${meta.playerOvr - meta.ovrBefore})`
                : `OVR ${meta.playerOvr ?? 82} ⚡`}
            </text>
            <text x={140} y={74} textAnchor="middle" fill="#c4b5fd" fontSize="6.8" fontWeight="700">
              훈련장 집중 육성 · 포텐 폭발 리포트
            </text>

            {/* Rising pixel embers */}
            {[88, 102, 124, 156, 178, 192].map((ex, i) => (
              <rect
                key={`em-${ex}`}
                x={ex}
                y={6 + (i % 3) * 8}
                width={2}
                height={2}
                fill={i % 2 === 0 ? '#fde047' : '#fb7185'}
              />
            ))}
          </g>
        )}

        {/* ── 4) TACTICAL EXPOSURE / COUNTER BOARD ── */}
        {meta.kind === 'tactics_alert' && (
          <g>
            {/* Tactical Blackboard */}
            <rect x={54} y={12} width={172} height={70} rx={4} fill="#0b1f18" stroke="#ef4444" strokeWidth={1.6} />
            <rect x={139} y={12} width={1} height={70} fill="#34d399" opacity={0.3} />
            <circle cx={140} cy={47} r={12} fill="none" stroke="#34d399" strokeWidth={1} opacity={0.35} />
            {/* Counter Arrows & X markers */}
            <line x1={82} y1={34} x2={122} y2={48} stroke="#f87171" strokeWidth={2} strokeDasharray="3 2" />
            <line x1={198} y1={34} x2={158} y2={48} stroke="#f87171" strokeWidth={2} strokeDasharray="3 2" />
            <rect x={76} y={30} width={7} height={7} fill="#38bdf8" />
            <rect x={197} y={30} width={7} height={7} fill="#38bdf8" />
            <rect x={136} y={44} width={8} height={8} fill="#ef4444" />

            <rect x={82} y={58} width={116} height={18} rx={3} fill="#450a0a" stroke="#f87171" strokeWidth={1} />
            <text x={140} y={70} textAnchor="middle" fill="#fecaca" fontSize="8" fontWeight="900">
              {meta.badgeText ?? '⚠️ 전술 파훼 경계 발령'}
            </text>
          </g>
        )}

        {/* ── 5) RISING STAR / VETERAN LAST DANCE SPOTLIGHT ── */}
        {meta.kind === 'rising_star' && (
          <g>
            <polygon points="105,0 78,96 202,96 175,0" fill="#38bdf8" opacity={0.09} />
            <rect x={74} y={16} width={132} height={62} rx={5} fill="#0c1424" stroke="#38bdf8" strokeWidth={1.5} />
            <rect x={76} y={18} width={128} height={10} fill="#0c4a6e" />
            <text x={140} y={25.5} textAnchor="middle" fill="#bae6fd" fontSize="6.8" fontWeight="900">
              {meta.badgeText ?? '★ EUROPEAN SCOUT SPOTLIGHT'}
            </text>
            <text x={140} y={46} textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">
              {shortClub(meta.playerName, 12)}
            </text>
            <text x={140} y={63} textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="900">
              {shortClub(meta.leftLabel, 10)} · OVR {meta.playerOvr ?? 82}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
