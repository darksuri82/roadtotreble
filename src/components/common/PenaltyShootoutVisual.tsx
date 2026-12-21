import { memo } from 'react';
import type { Club, PenaltyKickLog } from '../../types/league';
import { guardClubKitContrast } from './PixelManagerAvatar';

export interface PenaltyShootoutVisualProps {
  homeClub?: Club | null;
  awayClub?: Club | null;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  kicks: PenaltyKickLog[];
  revealedCount: number;
  winnerId?: string | null;
  myClubId?: string | null;
  inProgress: boolean;
  /** 'compact' for live auto-progress scoreboards/modals; 'broadcast' for full 2D UCL match screen */
  variant?: 'compact' | 'broadcast';
  /** v12.88 the strip's title (the domestic cup and the dream match use the same scene) */
  title?: string;
}

const PK_ANIM_CSS = `
@keyframes uclPkBallFlight {
  0% {
    transform: translate(0px, 0px) scale(1);
    opacity: 0.95;
  }
  58% {
    transform: translate(calc(var(--pk-dx) * 0.62), calc(var(--pk-dy) * 0.68 - 10px)) scale(0.84);
    opacity: 1;
  }
  100% {
    transform: translate(var(--pk-dx), var(--pk-dy)) scale(0.68);
    opacity: 1;
  }
}
@keyframes uclPkBallDeflect {
  0% {
    transform: translate(0px, 0px) scale(1);
    opacity: 0.95;
  }
  65% {
    transform: translate(var(--pk-dx), var(--pk-dy)) scale(0.72);
    opacity: 1;
  }
  100% {
    transform: translate(calc(var(--pk-dx) + var(--pk-rebound-x)), calc(var(--pk-dy) + var(--pk-rebound-y))) scale(0.64);
    opacity: 0.72;
  }
}
@keyframes uclPkKeeperDive {
  0% {
    transform: translate(0px, 0px) rotate(0deg);
  }
  30% {
    transform: translate(calc(var(--gk-dx) * 0.35), calc(var(--gk-dy) * 0.35)) rotate(calc(var(--gk-rot) * 0.5));
  }
  100% {
    transform: translate(var(--gk-dx), var(--gk-dy)) rotate(var(--gk-rot));
  }
}
@keyframes uclPkNetRipple {
  0% {
    opacity: 0;
    transform: scale(0.45);
  }
  42% {
    opacity: 0.85;
    transform: scale(1.12);
  }
  100% {
    opacity: 0;
    transform: scale(1.65);
  }
}
@keyframes uclPkPathDraw {
  0% {
    stroke-dashoffset: 160;
    opacity: 0.25;
  }
  70% {
    stroke-dashoffset: 0;
    opacity: 0.85;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 0.45;
  }
}
@keyframes uclPkBannerFade {
  0% {
    opacity: 0;
    transform: translateY(3px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}
`;

type ShotZone = 'tl' | 'tr' | 'bl' | 'br' | 'ct';

const ZONE_COORDS: Record<ShotZone, { x: number; y: number; side: -1 | 0 | 1 }> = {
  tl: { x: 112, y: 34, side: -1 },
  tr: { x: 248, y: 34, side: 1 },
  bl: { x: 116, y: 66, side: -1 },
  br: { x: 244, y: 66, side: 1 },
  ct: { x: 180, y: 36, side: 0 },
};

const SHOT_ZONES: readonly ShotZone[] = ['tl', 'tr', 'bl', 'br', 'ct'];

const PK_CROWD_PIXELS: ReadonlyArray<{ x: number; y: number; c: string }> = Array.from(
  { length: 78 },
  (_, i) => ({
    x: 6 + ((i * 19 + (i % 3) * 5) % 348),
    y: 44 + (i % 6) * 4,
    c: i % 7 === 0 ? '#fef08a' : i % 5 === 0 ? '#38bdf8' : i % 3 === 0 ? '#cbd5e1' : '#64748b',
  }),
);

function hashKick(kick: PenaltyKickLog, idx: number): number {
  let h = (idx + 1) * 31 + kick.round * 17;
  const s = `${kick.teamId}:${kick.kickerName}`;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 33 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

function resolveKickChoreography(kick: PenaltyKickLog, idx: number) {
  const h = hashKick(kick, idx);
  const zone = SHOT_ZONES[h % SHOT_ZONES.length];
  const target = ZONE_COORDS[zone];

  if (kick.scored) {
    // Keeper either dives opposite way or dives late/short to the same corner
    const oppositeDive = (h >> 3) % 3 !== 0;
    let gkSide: -1 | 0 | 1;
    if (target.side === 0) {
      gkSide = (h >> 2) % 2 === 0 ? -1 : 1;
    } else {
      gkSide = oppositeDive ? (target.side === -1 ? 1 : -1) : target.side;
    }
    const gkDx = gkSide * (oppositeDive ? 50 : 28);
    const gkDy = oppositeDive ? 8 : 11;
    const gkRot = gkSide * (oppositeDive ? 42 : 24);
    return {
      targetX: target.x,
      targetY: target.y,
      gkDx,
      gkDy,
      gkRot,
      missType: null as 'saved' | 'post' | null,
      reboundX: 0,
      reboundY: 0,
    };
  }

  // Miss: 68% GK save, 32% post/crossbar clip
  const isPostMiss = (h >> 4) % 3 === 0;
  if (isPostMiss) {
    const postX = target.side >= 0 ? 270 : 90;
    const postY = (h >> 5) % 2 === 0 ? 21 : 40;
    const gkSide: -1 | 1 = target.side >= 0 ? 1 : -1;
    return {
      targetX: postX,
      targetY: postY,
      gkDx: gkSide * 38,
      gkDy: 7,
      gkRot: gkSide * 32,
      missType: 'post' as const,
      reboundX: gkSide * 20,
      reboundY: -10,
    };
  }

  // Saved cleanly by diving keeper
  const saveZone: ShotZone = zone === 'ct' ? 'br' : zone;
  const st = ZONE_COORDS[saveZone];
  const saveX = st.side < 0 ? 124 : 236;
  const saveY = st.y > 50 ? 60 : 42;
  return {
    targetX: saveX,
    targetY: saveY,
    gkDx: st.side * 52,
    gkDy: st.y > 50 ? 10 : -2,
    gkRot: st.side * 46,
    missType: 'saved' as const,
    reboundX: st.side * 16,
    reboundY: 16,
  };
}

function PkDitherBand({ y, upper, lower }: { y: number; upper: string; lower: string }) {
  const cols: number[] = [];
  for (let x = 0; x < 360; x += 4) cols.push(x);
  return (
    <g>
      {cols.map((x) => (
        <g key={x}>
          <rect x={x} y={y - 1} width={2} height={1} fill={lower} />
          <rect x={x + 2} y={y} width={2} height={1} fill={upper} />
        </g>
      ))}
    </g>
  );
}

/**
 * Refined UEFA Champions League broadcast-style Penalty Shootout visual.
 * Renders a crisp 1px native-grid dark-stadium pixel goalpost / diving keeper scene
 * paired with a clean kick-by-kick scoreboard (every competition's live shoot-out since v12.88).
 */
export const PenaltyShootoutVisual = memo(function PenaltyShootoutVisual({
  homeClub,
  awayClub,
  homeTeamId,
  awayTeamId,
  homeScore,
  awayScore,
  kicks,
  revealedCount,
  winnerId,
  myClubId = null,
  inProgress,
  variant = 'compact',
  title = '승부차기',
}: PenaltyShootoutVisualProps) {
  const isBroadcast = variant === 'broadcast';
  const clampedRevealed = Math.min(kicks.length, Math.max(0, revealedCount));
  const shownKicks = kicks.slice(0, clampedRevealed);
  const latestKick = shownKicks.length > 0 ? shownKicks[shownKicks.length - 1] : null;
  const nextKick =
    inProgress && clampedRevealed < kicks.length ? kicks[clampedRevealed] : null;

  const homeKicks = shownKicks.filter((k) => k.teamId === homeTeamId);
  const awayKicks = shownKicks.filter((k) => k.teamId === awayTeamId);
  const slotCount = Math.max(
    5,
    homeKicks.length + (nextKick?.teamId === homeTeamId ? 1 : 0),
    awayKicks.length + (nextKick?.teamId === awayTeamId ? 1 : 0),
  );
  const isSuddenDeath = (nextKick?.round ?? latestKick?.round ?? 1) > 5;

  const activeTeamId = latestKick?.teamId ?? nextKick?.teamId ?? homeTeamId;
  const kickerIsHome = activeTeamId === homeTeamId;
  const kickerClub = kickerIsHome ? homeClub : awayClub;
  const keeperClub = kickerIsHome ? awayClub : homeClub;

  const kickerKit = guardClubKitContrast(
    kickerClub?.primaryColor ?? '#38bdf8',
    kickerClub?.secondaryColor ?? '#f8fafc',
  );
  const keeperKit = guardClubKitContrast(
    keeperClub?.secondaryColor ?? '#f59e0b',
    keeperClub?.primaryColor ?? '#0f172a',
  );

  const choreo = latestKick
    ? resolveKickChoreography(latestKick, shownKicks.length - 1)
    : null;
  const animKey = latestKick
    ? `${shownKicks.length}-${latestKick.round}-${latestKick.teamId}-${latestKick.kickerName}`
    : 'pk-idle';

  const spotX = 180;
  const spotY = 114;
  const winnerClub =
    !inProgress && winnerId
      ? winnerId === homeTeamId
        ? homeClub
        : awayClub
      : null;

  const liveHomePen = latestKick ? latestKick.homeScoreAfter : inProgress ? 0 : homeScore;
  const liveAwayPen = latestKick ? latestKick.awayScoreAfter : inProgress ? 0 : awayScore;

  return (
    <div
      className={`overflow-hidden rounded-lg border border-sky-500/30 bg-[#090d13] ${
        isBroadcast ? 'p-3.5 sm:p-4 space-y-3' : 'mt-2 p-2.5 space-y-2'
      }`}
    >
      <style>{PK_ANIM_CSS}</style>

      {/* Top Broadcast Strip (includes non-overlapping kick outcome pill) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
          <span
            className={`font-extrabold text-sky-200 whitespace-nowrap ${
              isBroadcast ? 'text-xs' : 'text-[10px]'
            }`}
          >
            {title}
          </span>
          {isSuddenDeath && (
            <span className="rounded border border-rose-400/45 bg-rose-500/15 px-1.5 py-px text-[9px] font-black text-rose-200 whitespace-nowrap">
              서든데스
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {latestKick && choreo ? (
            <span
              key={`pill-${animKey}`}
              style={{ animation: 'uclPkBannerFade 0.25s ease-out forwards' }}
              className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${
                latestKick.scored
                  ? 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200'
                  : 'border-rose-400/50 bg-rose-950/80 text-rose-200'
              }`}
            >
              {latestKick.scored
                ? '성공'
                : choreo.missType === 'post'
                  ? '골대'
                  : '선방'}
            </span>
          ) : nextKick ? (
            <span className="rounded border border-sky-400/40 bg-canvas px-1.5 py-px text-[9.5px] font-bold text-sky-200 whitespace-nowrap">
              다음 · {nextKick.teamShortName}
            </span>
          ) : null}
          <div
            className={`flex items-center gap-1.5 font-mono font-black tabular-nums ${
              isBroadcast ? 'text-base text-white' : 'text-xs text-sky-100'
            }`}
          >
            <span className="text-[10px] font-bold tracking-widest text-sky-400/80">PK</span>
            <span>{liveHomePen}</span>
            <span className="text-slate-600">:</span>
            <span>{liveAwayPen}</span>
          </div>
        </div>
      </div>

      {/* Native 1px Pixel UCL Night Goalpost & Penalty Spot Stage */}
      <div
        className={`relative overflow-hidden rounded-lg border border-line bg-[#060b14] ${
          isBroadcast ? 'mx-auto max-w-xl' : ''
        }`}
      >
        <svg
          viewBox="0 0 360 132"
          shapeRendering="crispEdges"
          className={`pixel-crisp block w-full select-none ${
            isBroadcast ? 'max-h-[210px]' : 'max-h-[124px]'
          }`}
          role="img"
          aria-label={`${title} 픽셀 연출`}
        >
          {/* Bayer-dithered UCL Midnight Sky */}
          <rect x={0} y={0} width={360} height={14} fill="#050914" />
          <rect x={0} y={14} width={360} height={14} fill="#091226" />
          <rect x={0} y={28} width={360} height={14} fill="#0e1c3a" />
          <PkDitherBand y={14} upper="#050914" lower="#091226" />
          <PkDitherBand y={28} upper="#091226" lower="#0e1c3a" />

          {/* Distant UCL Night Stars */}
          {[32, 68, 122, 158, 204, 242, 298, 326].map((sx, i) => (
            <rect
              key={`st-${sx}`}
              x={sx}
              y={5 + (i % 3) * 5}
              width={1}
              height={1}
              fill={i % 2 === 0 ? '#e0f2fe' : '#fef08a'}
              opacity={0.7}
            />
          ))}

          {/* Twin UCL Floodlight Towers + Soft Volumetric Cones */}
          {[14, 332].map((fx) => (
            <g key={`fl-${fx}`}>
              <rect x={fx + 6} y={13} width={2} height={27} fill="#334155" />
              <rect x={fx + 5} y={13} width={1} height={27} fill="#1e293b" />
              <rect x={fx} y={8} width={14} height={5} fill="#0f172a" />
              <rect x={fx + 1} y={9} width={12} height={3} fill="#1e293b" />
              <rect x={fx + 2} y={10} width={2} height={1} fill="#fef9c3" />
              <rect x={fx + 5} y={10} width={2} height={1} fill="#ffffff" />
              <rect x={fx + 8} y={10} width={2} height={1} fill="#fef9c3" />
              <rect x={fx + 10} y={10} width={2} height={1} fill="#ffffff" />
            </g>
          ))}
          <g shapeRendering="auto">
            <polygon points="16,13 28,13 134,82 0,82" fill="#38bdf8" opacity={0.05} />
            <polygon points="332,13 344,13 360,82 226,82" fill="#38bdf8" opacity={0.05} />
          </g>

          {/* Stadium Roof Fascia & Tiered Stands */}
          <rect x={0} y={38} width={360} height={2} fill="#1e3a5f" />
          <rect x={0} y={40} width={360} height={2} fill="#0b1324" />
          <rect x={0} y={42} width={360} height={12} fill="#0c1528" />
          <rect x={0} y={54} width={360} height={1} fill="#1e3a5f" />
          <rect x={0} y={55} width={360} height={13} fill="#101c34" />

          {/* Pixel Crowd + Camera Flashes */}
          {PK_CROWD_PIXELS.map((p, idx) => (
            <rect key={`cr-${idx}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} opacity={0.75} />
          ))}

          {/* UCL Blue Perimeter LED Hoarding */}
          <rect x={0} y={68} width={360} height={8} fill="#071126" />
          <rect x={0} y={69} width={360} height={2} fill="#1d4ed8" />
          <rect x={0} y={71} width={360} height={1} fill="#38bdf8" opacity={0.65} />
          {[28, 76, 128, 224, 276, 324].map((lx) => (
            <rect key={`led-${lx}`} x={lx} y={73} width={18} height={1} fill="#e0f2fe" opacity={0.35} />
          ))}

          {/* Mowed Pixel Emerald Pitch & Perspective 6-Yard Box */}
          <rect x={0} y={76} width={360} height={56} fill="#0a291c" />
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx) => (
            <rect key={`tf-${gx}`} x={gx} y={76} width={18} height={56} fill="#0e3826" />
          ))}
          <PkDitherBand y={96} upper="#0e3826" lower="#092418" />
          {/* Goal Line */}
          <rect x={0} y={76} width={360} height={1} fill="#e2e8f0" opacity={0.45} />
          {/* Stepped 1px 6-yard box lines */}
          <rect x={46} y={96} width={268} height={1} fill="#e2e8f0" opacity={0.28} />
          {Array.from({ length: 20 }, (_, i) => (
            <g key={`bx-${i}`}>
              <rect x={64 - Math.floor(i * 0.9)} y={77 + i} width={1} height={1} fill="#e2e8f0" opacity={0.26} />
              <rect x={296 + Math.floor(i * 0.9)} y={77 + i} width={1} height={1} fill="#e2e8f0" opacity={0.26} />
            </g>
          ))}

          {/* Goal Net Interior (1px Native Crisp Mesh) */}
          <rect x={92} y={22} width={176} height={54} fill="#050b16" opacity={0.66} />
          {/* Horizontal net cords */}
          {[28, 34, 40, 46, 52, 58, 64, 70].map((ny) => (
            <rect key={`nh-${ny}`} x={94} y={ny} width={172} height={1} fill="#cbd5e1" opacity={0.16} />
          ))}
          {/* Vertical net cords */}
          {Array.from({ length: 22 }, (_, i) => (
            <rect
              key={`nv-${i}`}
              x={96 + i * 8}
              y={22}
              width={1}
              height={54}
              fill="#cbd5e1"
              opacity={0.15}
            />
          ))}
          {/* Back stanchion depth lines */}
          <rect x={100} y={26} width={160} height={1} fill="#94a3b8" opacity={0.24} />
          <rect x={100} y={26} width={1} height={50} fill="#94a3b8" opacity={0.24} />
          <rect x={259} y={26} width={1} height={50} fill="#94a3b8" opacity={0.24} />
          <rect x={100} y={75} width={160} height={1} fill="#cbd5e1" opacity={0.38} />

          {/* Crisp 1px-Outlined Goalposts & Crossbar with Rim Highlight */}
          {/* Outer dark outline */}
          <rect x={88} y={18} width={184} height={5} fill="#090d13" />
          <rect x={88} y={20} width={5} height={57} fill="#090d13" />
          <rect x={267} y={20} width={5} height={57} fill="#090d13" />
          {/* Metallic white crossbar & posts */}
          <rect x={89} y={19} width={182} height={3} fill="#e2e8f0" />
          <rect x={89} y={19} width={182} height={1} fill="#ffffff" />
          <rect x={89} y={21} width={182} height={1} fill="#94a3b8" />
          <rect x={89} y={21} width={3} height={55} fill="#e2e8f0" />
          <rect x={89} y={21} width={1} height={55} fill="#ffffff" />
          <rect x={91} y={21} width={1} height={55} fill="#94a3b8" />
          <rect x={268} y={21} width={3} height={55} fill="#e2e8f0" />
          <rect x={268} y={21} width={1} height={55} fill="#ffffff" />
          <rect x={270} y={21} width={1} height={55} fill="#94a3b8" />

          {/* Pixel Penalty Spot */}
          <rect x={spotX - 4} y={spotY} width={8} height={2} fill="#e2e8f0" opacity={0.85} />
          <rect x={spotX - 3} y={spotY - 1} width={6} height={1} fill="#ffffff" opacity={0.5} />
          {!latestKick && inProgress && (
            <g className="animate-pulse">
              <rect x={spotX - 9} y={spotY - 5} width={4} height={1} fill="#38bdf8" />
              <rect x={spotX + 5} y={spotY - 5} width={4} height={1} fill="#38bdf8" />
              <rect x={spotX - 9} y={spotY + 4} width={4} height={1} fill="#38bdf8" />
              <rect x={spotX + 5} y={spotY + 4} width={4} height={1} fill="#38bdf8" />
            </g>
          )}

          {/* Detailed 1px-Outlined Pixel Goalkeeper */}
          <g
            key={`gk-${animKey}`}
            style={
              choreo
                ? ({
                    transformOrigin: '180px 64px',
                    '--gk-dx': `${choreo.gkDx}px`,
                    '--gk-dy': `${choreo.gkDy}px`,
                    '--gk-rot': `${choreo.gkRot}deg`,
                    animation: 'uclPkKeeperDive 0.46s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                  } as React.CSSProperties)
                : undefined
            }
          >
            {/* Ground shadow */}
            <rect x={170} y={74} width={20} height={2} fill="#04120b" opacity={0.65} />
            {/* Head + dark outline */}
            <rect x={176} y={42} width={8} height={8} fill="#090d13" />
            <rect x={177} y={43} width={6} height={2} fill="#1e293b" />
            <rect x={177} y={45} width={6} height={4} fill="#f1c7a4" />
            <rect x={178} y={46} width={1} height={1} fill="#0f172a" />
            <rect x={181} y={46} width={1} height={1} fill="#0f172a" />
            {/* Outstretched arms + luminous pixel gloves */}
            <rect x={161} y={48} width={13} height={5} fill="#090d13" />
            <rect x={165} y={49} width={9} height={3} fill={keeperKit.primary} />
            <rect x={162} y={49} width={3} height={3} fill="#f8fafc" />
            <rect x={186} y={48} width={13} height={5} fill="#090d13" />
            <rect x={186} y={49} width={9} height={3} fill={keeperKit.primary} />
            <rect x={195} y={49} width={3} height={3} fill="#f8fafc" />
            {/* Torso jersey with contrast outline & collar */}
            <rect x={173} y={50} width={14} height={14} fill="#090d13" />
            <rect x={174} y={51} width={12} height={12} fill={keeperKit.primary} />
            <rect x={174} y={51} width={12} height={2} fill={keeperKit.highlight} opacity={0.55} />
            <rect x={178} y={51} width={4} height={2} fill={keeperKit.secondary} />
            <rect x={174} y={61} width={12} height={2} fill={keeperKit.shade} />
            {/* Shorts & legs */}
            <rect x={174} y={64} width={12} height={4} fill="#090d13" />
            <rect x={175} y={64} width={10} height={3} fill="#1e293b" />
            <rect x={174} y={68} width={4} height={7} fill="#090d13" />
            <rect x={175} y={68} width={2} height={5} fill="#cbd5e1" />
            <rect x={175} y={73} width={3} height={2} fill="#0f172a" />
            <rect x={182} y={68} width={4} height={7} fill="#090d13" />
            <rect x={183} y={68} width={2} height={5} fill="#cbd5e1" />
            <rect x={182} y={73} width={3} height={2} fill="#0f172a" />
          </g>

          {/* Shot Arc Trail + Stepped Pixel Impact Burst */}
          {latestKick && choreo && (
            <g key={`arc-${animKey}`}>
              <g shapeRendering="auto">
                <path
                  d={`M ${spotX} ${spotY} Q ${Math.round((spotX + choreo.targetX) * 0.5)} ${Math.min(spotY, choreo.targetY) - 14} ${choreo.targetX} ${choreo.targetY}`}
                  fill="none"
                  stroke={latestKick.scored ? '#34d399' : '#fb7185'}
                  strokeWidth="1.6"
                  style={{
                    strokeDasharray: '160',
                    animation: 'uclPkPathDraw 0.48s ease-out forwards',
                  }}
                />
              </g>
              {/* Pixel square ripple burst */}
              <g
                style={{
                  transformOrigin: `${choreo.targetX}px ${choreo.targetY}px`,
                  animation: 'uclPkNetRipple 0.55s ease-out forwards',
                }}
              >
                <rect
                  x={choreo.targetX - 9}
                  y={choreo.targetY - 9}
                  width={18}
                  height={2}
                  fill={latestKick.scored ? '#34d399' : '#fb7185'}
                />
                <rect
                  x={choreo.targetX - 9}
                  y={choreo.targetY + 7}
                  width={18}
                  height={2}
                  fill={latestKick.scored ? '#34d399' : '#fb7185'}
                />
                <rect
                  x={choreo.targetX - 9}
                  y={choreo.targetY - 7}
                  width={2}
                  height={14}
                  fill={latestKick.scored ? '#34d399' : '#fb7185'}
                />
                <rect
                  x={choreo.targetX + 7}
                  y={choreo.targetY - 7}
                  width={2}
                  height={14}
                  fill={latestKick.scored ? '#34d399' : '#fb7185'}
                />
              </g>
            </g>
          )}

          {/* Crisp 1px Pixel Football */}
          <g
            key={`ball-${animKey}`}
            style={
              latestKick && choreo
                ? ({
                    '--pk-dx': `${choreo.targetX - spotX}px`,
                    '--pk-dy': `${choreo.targetY - spotY}px`,
                    '--pk-rebound-x': `${choreo.reboundX}px`,
                    '--pk-rebound-y': `${choreo.reboundY}px`,
                    animation: latestKick.scored
                      ? 'uclPkBallFlight 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards'
                      : 'uclPkBallDeflect 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                  } as React.CSSProperties)
                : undefined
            }
          >
            <rect x={spotX - 3} y={spotY - 6} width={6} height={8} fill="#090d13" />
            <rect x={spotX - 4} y={spotY - 5} width={8} height={6} fill="#090d13" />
            <rect x={spotX - 3} y={spotY - 5} width={6} height={6} fill="#f8fafc" />
            <rect x={spotX - 2} y={spotY - 4} width={2} height={2} fill="#1e293b" />
            <rect x={spotX + 1} y={spotY - 2} width={2} height={2} fill="#334155" />
            <rect x={spotX - 2} y={spotY - 5} width={2} height={1} fill="#ffffff" />
          </g>

          {/* Detailed 1px-Outlined Foreground Pixel Kicker */}
          <g>
            <rect x={150} y={124} width={16} height={2} fill="#04120b" opacity={0.65} />
            {/* Head */}
            <rect x={154} y={96} width={8} height={8} fill="#090d13" />
            <rect x={155} y={97} width={6} height={2} fill="#334155" />
            <rect x={155} y={99} width={6} height={4} fill="#e8be9e" />
            {/* Jersey with contrast guard */}
            <rect x={151} y={104} width={14} height={12} fill="#090d13" />
            <rect x={152} y={105} width={12} height={10} fill={kickerKit.primary} />
            <rect x={152} y={105} width={12} height={2} fill={kickerKit.highlight} opacity={0.5} />
            <rect x={155} y={105} width={6} height={2} fill={kickerKit.secondary} />
            <rect x={152} y={113} width={12} height={2} fill={kickerKit.shade} />
            {/* Shorts & Boots */}
            <rect x={152} y={116} width={12} height={4} fill="#090d13" />
            <rect x={153} y={116} width={10} height={3} fill={kickerKit.secondary} />
            <rect x={153} y={120} width={4} height={5} fill="#090d13" />
            <rect x={154} y={120} width={2} height={3} fill={kickerKit.primary} />
            <rect x={159} y={120} width={4} height={5} fill="#090d13" />
            <rect x={160} y={120} width={2} height={3} fill={kickerKit.primary} />
          </g>

          {/* Subtle dark frame trim */}
          <rect x={0} y={0} width={360} height={1} fill="#02050a" opacity={0.7} />
          <rect x={0} y={131} width={360} height={1} fill="#02050a" opacity={0.7} />
        </svg>
      </div>

      {/* Kick-by-kick Broadcast Dot Board */}
      <div className={isBroadcast ? 'space-y-1.5' : 'space-y-1'}>
        {[
          {
            teamId: homeTeamId,
            label: isBroadcast
              ? (homeClub?.name ?? 'HOME')
              : (homeClub?.shortName ?? 'HOME'),
            shortLabel: homeClub?.shortName ?? 'HOME',
            color: homeClub?.primaryColor ?? '#38bdf8',
            kicks: homeKicks,
          },
          {
            teamId: awayTeamId,
            label: isBroadcast
              ? (awayClub?.name ?? 'AWAY')
              : (awayClub?.shortName ?? 'AWAY'),
            shortLabel: awayClub?.shortName ?? 'AWAY',
            color: awayClub?.primaryColor ?? '#94a3b8',
            kicks: awayKicks,
          },
        ].map((row) => (
          <div
            key={row.teamId}
            className={`flex items-center justify-between gap-2 ${
              isBroadcast ? 'rounded-lg border border-line bg-[#0b1322] px-3 py-2' : 'text-[10px]'
            }`}
          >
            <div className={`flex items-center gap-1.5 min-w-0 ${isBroadcast ? 'w-14 sm:w-40' : 'w-12'} shrink-0`}>
              <span
                className="h-2.5 w-1 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
              />
              <span
                className={`truncate font-extrabold ${
                  isBroadcast ? 'text-xs' : 'text-[10px]'
                } ${row.teamId === myClubId ? 'text-emerald-300' : 'text-slate-200'}`}
                title={row.label}
              >
                {isBroadcast ? (
                  <>
                    {/* v12.88 phones get the short club code instead of a cut-off full name */}
                    <span className="sm:hidden">{row.shortLabel}</span>
                    <span className="max-sm:hidden">{row.label}</span>
                  </>
                ) : (
                  row.label
                )}
              </span>
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
              {Array.from({ length: slotCount }, (_, idx) => {
                const kick = row.kicks[idx];
                const isSteppingUp =
                  !kick &&
                  nextKick?.teamId === row.teamId &&
                  idx === row.kicks.length;
                const dotSize = isBroadcast ? 'h-6 w-6 text-[11px]' : 'h-4 w-4 text-[9px]';
                if (kick) {
                  return (
                    <span
                      key={idx}
                      title={`${kick.round}번 키커 ${kick.kickerName} (${kick.scored ? '성공' : '실축'})`}
                      className={`inline-flex ${dotSize} items-center justify-center rounded-full font-black ${
                        kick.scored
                          ? 'border border-emerald-300/60 bg-emerald-400/90 text-slate-950'
                          : 'border border-rose-400/50 bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      {kick.scored ? '●' : '✕'}
                    </span>
                  );
                }
                return (
                  <span
                    key={idx}
                    className={`inline-flex ${dotSize} items-center justify-center rounded-full border ${
                      isSteppingUp
                        ? 'border-sky-400 bg-sky-400/20 text-sky-200 animate-pulse'
                        : 'border-line-strong bg-panel/70 text-slate-600'
                    }`}
                  >
                    {isSteppingUp ? '·' : ''}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Latest Kicker Live Strip */}
      {latestKick && (
        <div
          key={`strip-${animKey}`}
          style={{ animation: 'uclPkBannerFade 0.25s ease-out forwards' }}
          className={`flex items-center justify-between gap-2 border-t border-line pt-1.5 font-bold ${
            isBroadcast ? 'text-xs' : 'text-[10px]'
          }`}
        >
          <span className="truncate text-slate-200">
            <span className="mr-1.5 font-mono text-sky-400/80">R{latestKick.round}</span>
            <span className="mr-1 text-slate-400">{latestKick.teamShortName}</span>
            {latestKick.kickerName}
          </span>
          <span
            className={`shrink-0 rounded border px-1.5 py-px font-black ${
              isBroadcast ? 'text-[11px]' : 'text-[9px]'
            } ${
              latestKick.scored
                ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-200'
                : 'border-rose-400/45 bg-rose-500/18 text-rose-200'
            }`}
          >
            {latestKick.scored ? '성공' : choreo?.missType === 'post' ? '골대 실축' : '선방 · 실축'}
          </span>
        </div>
      )}

      {/* Settled Winner Strip */}
      {!inProgress && winnerClub && (
        <div
          className={`rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-center font-extrabold text-emerald-200 ${
            isBroadcast ? 'text-xs' : 'text-[10px]'
          }`}
        >
          <span className="break-keep">{winnerClub.name} 승부차기 승리</span>{' '}
          <span className="whitespace-nowrap tabular-nums">({homeScore} : {awayScore})</span>
        </div>
      )}
    </div>
  );
});
