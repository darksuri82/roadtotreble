import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import {
  PixelManagerAvatar,
  type ManagerPoseId,
} from '../common/PixelManagerAvatar';

export type SeasonBridgeSceneMood =
  | 'treble_ucl'
  | 'league_double'
  | 'threepeat_tunnel'
  | 'near_miss'
  | 'rebuild';

interface SeasonBridgePixelSceneSvgProps {
  mood: SeasonBridgeSceneMood;
  userClub: UserClubProfile;
  managerAvatar: ManagerAvatarConfig;
  managerName: string;
  seasonNumber: 1 | 2;
}

const W = 360;
const H = 152;

function DitherBand({ y, upper, lower }: { y: number; upper: string; lower: string }) {
  const cols: number[] = [];
  for (let x = 0; x < W; x += 4) cols.push(x);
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

export function SeasonBridgePixelSceneSvg({
  mood,
  userClub,
  managerAvatar,
  managerName,
  seasonNumber,
}: SeasonBridgePixelSceneSvgProps) {
  const primary = userClub.primaryColor || '#10b981';
  const secondary = userClub.secondaryColor || '#f8fafc';

  const avatarPose: ManagerPoseId =
    mood === 'treble_ucl' || mood === 'league_double'
      ? 'arms_up_cheer'
      : mood === 'threepeat_tunnel'
        ? 'fist_pump'
        : mood === 'near_miss'
          ? 'hands_on_head_despair'
          : 'arms_crossed_smug';

  return (
    <div className="relative overflow-hidden rounded-t-2xl border-b border-slate-800 bg-[#080d16] h-[168px] sm:h-[196px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-crisp h-full w-full"
        aria-hidden="true"
      >
        {/* ═══ MOOD 1: TREBLE / UCL NIGHT PARADE & FIREWORKS ═══ */}
        {mood === 'treble_ucl' && (
          <>
            <rect x={0} y={0} width={W} height={24} fill="#060b18" />
            <rect x={0} y={24} width={W} height={26} fill="#0c152d" />
            <rect x={0} y={50} width={W} height={22} fill="#122142" />
            <DitherBand y={24} upper="#060b18" lower="#0c152d" />
            <DitherBand y={50} upper="#0c152d" lower="#122142" />
            {/* Fine 1px starfield */}
            {Array.from({ length: 24 }, (_, i) => (
              <rect
                key={`st-${i}`}
                x={10 + ((i * 29) % (W - 20))}
                y={5 + ((i * 13) % 34)}
                width={1}
                height={1}
                fill={i % 2 === 0 ? '#fef08a' : '#e0f2fe'}
                opacity={0.8}
              />
            ))}
            {/* Fine Pixel Fireworks */}
            {[74, 180, 286].map((fx, fi) => {
              const fy = 20 + (fi % 2) * 8;
              return (
                <g key={`fw-${fi}`}>
                  <rect x={fx} y={fy} width={2} height={2} fill="#ffffff" />
                  <rect x={fx} y={fy - 9} width={1} height={4} fill="#fde047" />
                  <rect x={fx} y={fy + 7} width={1} height={4} fill="#fde047" />
                  <rect x={fx - 9} y={fy} width={4} height={1} fill="#38bdf8" />
                  <rect x={fx + 7} y={fy} width={4} height={1} fill="#38bdf8" />
                  <rect x={fx - 6} y={fy - 6} width={2} height={2} fill={primary} />
                  <rect x={fx + 6} y={fy - 6} width={2} height={2} fill="#fbbf24" />
                  <rect x={fx - 6} y={fy + 6} width={2} height={2} fill="#fbbf24" />
                  <rect x={fx + 6} y={fy + 6} width={2} height={2} fill={primary} />
                </g>
              );
            })}
            {/* Stadium Roof, Stands & Fine Crowd */}
            <rect x={0} y={56} width={W} height={3} fill="#25344d" />
            <rect x={0} y={59} width={W} height={29} fill="#0e1729" />
            <rect x={0} y={61} width={W} height={2} fill={primary} opacity={0.6} />
            {Array.from({ length: 68 }, (_, i) => (
              <rect
                key={`cr-${i}`}
                x={6 + ((i * 11) % (W - 12))}
                y={65 + (i % 5) * 4}
                width={1}
                height={1}
                fill={i % 4 === 0 ? '#fde047' : i % 3 === 0 ? primary : '#94a3b8'}
                opacity={0.78}
              />
            ))}
            {/* Floodlights */}
            {[16, 330].map((lx) => (
              <g key={`fl-${lx}`}>
                <rect x={lx + 6} y={18} width={2} height={38} fill="#334155" />
                <rect x={lx} y={14} width={14} height={5} fill="#1e293b" />
                <rect x={lx + 1} y={15} width={12} height={3} fill="#fef9c3" />
                <g shapeRendering="auto">
                  <polygon
                    points={`${lx},19 ${lx + 14},19 ${lx + 64},118 ${lx - 48},118`}
                    fill="#fef08a"
                    opacity={0.07}
                  />
                </g>
              </g>
            ))}
            {/* Pitch & Golden Championship Stage */}
            <rect x={0} y={88} width={W} height={64} fill="#0b3b22" />
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx) => (
              <rect key={`gr-${gx}`} x={gx} y={88} width={18} height={64} fill="#104c2c" />
            ))}
            <rect x={0} y={92} width={W} height={1} fill="#e2e8f0" opacity={0.3} />
            <rect x={102} y={98} width={156} height={18} fill="#172033" />
            <rect x={102} y={98} width={156} height={2} fill="#fbbf24" />
            <rect x={112} y={102} width={136} height={6} fill={primary} />
            <rect x={112} y={108} width={136} height={2} fill={secondary} />
            {/* Confetti */}
            {Array.from({ length: 22 }, (_, i) => (
              <rect
                key={`cf-${i}`}
                x={18 + ((i * 17) % (W - 36))}
                y={28 + ((i * 23) % 72)}
                width={2}
                height={1}
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? primary : '#ffffff'}
                opacity={0.85}
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 2: LEAGUE CHAMPION / DOUBLE HOME STADIUM ═══ */}
        {mood === 'league_double' && (
          <>
            <rect x={0} y={0} width={W} height={26} fill="#091324" />
            <rect x={0} y={26} width={W} height={32} fill="#11223d" />
            <DitherBand y={26} upper="#091324" lower="#11223d" />
            <rect x={0} y={52} width={W} height={3} fill="#25344d" />
            <rect x={0} y={55} width={W} height={31} fill="#141e30" />
            {[12, 54, 96, 138, 180, 222, 264, 306].map((bx, i) => (
              <g key={`bn-${i}`}>
                <rect x={bx} y={60} width={32} height={9} fill={i % 2 === 0 ? primary : secondary} opacity={0.82} />
                <rect x={bx + 4} y={71} width={24} height={2} fill="#fef08a" opacity={0.35} />
              </g>
            ))}
            <g shapeRendering="auto">
              <polygon points="44,14 58,14 134,122 0,122" fill="#fef9c3" opacity={0.07} />
              <polygon points="302,14 316,14 360,122 226,122" fill="#fef9c3" opacity={0.07} />
            </g>
            <rect x={44} y={12} width={14} height={4} fill="#f8fafc" />
            <rect x={302} y={12} width={14} height={4} fill="#f8fafc" />
            <rect x={0} y={86} width={W} height={66} fill="#0f4c2b" />
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx) => (
              <rect key={`lg-${gx}`} x={gx} y={86} width={18} height={66} fill="#145f36" />
            ))}
            <rect x={0} y={91} width={W} height={1} fill="#ffffff" opacity={0.35} />
            <rect x={118} y={100} width={124} height={16} fill="#172033" />
            <rect x={118} y={100} width={124} height={2} fill="#facc15" />
            <rect x={128} y={104} width={104} height={5} fill={primary} />
            {Array.from({ length: 18 }, (_, i) => (
              <rect
                key={`tk-${i}`}
                x={24 + ((i * 19) % (W - 48))}
                y={26 + ((i * 21) % 62)}
                width={2}
                height={1}
                fill={i % 2 === 0 ? '#facc15' : '#f8fafc'}
                opacity={0.78}
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 3: THREE-PEAT GOLDEN TUNNEL (LAST DANCE S3) ═══ */}
        {mood === 'threepeat_tunnel' && (
          <>
            <rect x={0} y={0} width={W} height={H} fill="#070a12" />
            <g shapeRendering="auto">
              <polygon points="0,0 108,26 108,120 0,152" fill="#101724" />
              <polygon points="360,0 252,26 252,120 360,152" fill="#101724" />
              <polygon points="116,120 244,120 296,152 64,152" fill="#facc15" opacity={0.14} />
            </g>
            {[24, 56, 84].map((tx, i) => (
              <g key={tx}>
                <rect x={tx} y={14 + i * 4} width={2} height={120 - i * 8} fill={primary} opacity={0.45 - i * 0.1} />
                <rect x={W - tx - 2} y={14 + i * 4} width={2} height={120 - i * 8} fill={primary} opacity={0.45 - i * 0.1} />
              </g>
            ))}
            <rect x={108} y={26} width={144} height={94} fill="#17140c" />
            <rect x={114} y={30} width={132} height={56} fill="#fef08a" opacity={0.2} />
            <rect x={124} y={38} width={112} height={44} fill="#facc15" opacity={0.24} />
            <rect x={114} y={86} width={132} height={34} fill="#146c37" />
            <rect x={114} y={92} width={132} height={1} fill="#ffffff" opacity={0.55} />
            <rect x={108} y={26} width={144} height={2} fill="#facc15" opacity={0.85} />
            {/* Twin gold stars overhead */}
            {[164, 194].map((sx) => (
              <g key={sx}>
                <rect x={sx} y={11} width={2} height={6} fill="#fde047" />
                <rect x={sx - 2} y={13} width={6} height={2} fill="#fde047" />
              </g>
            ))}
          </>
        )}

        {/* ═══ MOOD 4: NEAR MISS / SUNSET RESOLVE ═══ */}
        {mood === 'near_miss' && (
          <>
            <rect x={0} y={0} width={W} height={26} fill="#18122b" />
            <rect x={0} y={26} width={W} height={24} fill="#441b39" />
            <rect x={0} y={50} width={W} height={22} fill="#8a2e14" />
            <rect x={0} y={72} width={W} height={18} fill="#c2650c" />
            <DitherBand y={26} upper="#18122b" lower="#441b39" />
            <DitherBand y={50} upper="#441b39" lower="#8a2e14" />
            <DitherBand y={72} upper="#8a2e14" lower="#c2650c" />
            <rect x={164} y={58} width={32} height={18} fill="#fde047" opacity={0.82} />
            <rect x={170} y={54} width={20} height={4} fill="#fef08a" opacity={0.72} />
            <rect x={0} y={74} width={116} height={16} fill="#0c1322" />
            <rect x={244} y={74} width={116} height={16} fill="#0c1322" />
            <rect x={0} y={90} width={W} height={62} fill="#0d3622" />
            {[0, 48, 96, 144, 192, 240, 288, 336].map((gx) => (
              <rect key={`nm-${gx}`} x={gx} y={90} width={24} height={62} fill="#124a2f" />
            ))}
            <rect x={0} y={98} width={W} height={1} fill="#fde68a" opacity={0.3} />
            <rect x={34} y={84} width={36} height={1} fill="#e2e8f0" opacity={0.6} />
            <rect x={34} y={84} width={1} height={18} fill="#e2e8f0" opacity={0.6} />
            <rect x={69} y={84} width={1} height={18} fill="#e2e8f0" opacity={0.6} />
          </>
        )}

        {/* ═══ MOOD 5: REBUILD / RAINY NIGHT TACTICS ROOM ═══ */}
        {mood === 'rebuild' && (
          <>
            <rect x={0} y={0} width={W} height={44} fill="#070e19" />
            <rect x={0} y={44} width={W} height={46} fill="#0e1a2b" />
            <DitherBand y={44} upper="#070e19" lower="#0e1a2b" />
            {/* Warm dawn tactics-room window on left */}
            <rect x={20} y={26} width={84} height={54} fill="#162030" />
            <rect x={20} y={26} width={84} height={2} fill={primary} />
            <rect x={30} y={38} width={26} height={20} fill="#fbbf24" opacity={0.32} />
            <rect x={64} y={38} width={26} height={20} fill="#38bdf8" opacity={0.22} />
            {/* Tactics board glow */}
            <rect x={264} y={44} width={52} height={34} fill="#1e293b" />
            <rect x={266} y={46} width={48} height={30} fill="#0d4225" />
            <rect x={274} y={54} width={3} height={3} fill="#facc15" />
            <rect x={290} y={60} width={3} height={3} fill="#38bdf8" />
            <rect x={302} y={53} width={3} height={3} fill="#f43f5e" />
            {/* Rainy wet pitch */}
            <rect x={0} y={90} width={W} height={62} fill="#09281e" />
            <rect x={0} y={95} width={W} height={1} fill="#94a3b8" opacity={0.32} />
            {Array.from({ length: 24 }, (_, i) => {
              const rx = 14 + ((i * 15) % (W - 20));
              const ry = 10 + ((i * 27) % 102);
              return (
                <g key={`rn-${i}`} opacity={0.4}>
                  <rect x={rx} y={ry} width={1} height={4} fill="#93c5fd" />
                  <rect x={rx - 1} y={ry + 4} width={1} height={4} fill="#60a5fa" />
                </g>
              );
            })}
          </>
        )}
      </svg>

      {/* Bottom atmospheric gradient vignette */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0b111b] via-[#0b111b]/65 to-transparent"
        aria-hidden="true"
      />

      {/* Top Season Transition Pill */}
      <div className="pointer-events-none absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-slate-950/85 px-2.5 py-1 text-[10px] font-black tracking-wider text-amber-200 backdrop-blur-xs uppercase">
          SEASON {seasonNumber} COMPLETE → SEASON {seasonNumber + 1}
        </span>
        <span className="rounded-md border border-slate-700/80 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-slate-300 backdrop-blur-xs">
          {userClub.name}
        </span>
      </div>

      {/* Custom PixelManagerAvatar positioned cleanly on the stage */}
      <div className="pointer-events-none absolute bottom-3 left-4 flex items-end gap-2.5">
        <div className="rounded-xl border border-amber-400/40 bg-slate-950/85 p-1 shadow-xl">
          <PixelManagerAvatar
            avatar={managerAvatar}
            clubPrimaryColor={primary}
            clubSecondaryColor={secondary}
            size={48}
            pose={avatarPose}
          />
        </div>
        <div className="pb-0.5">
          <div className="text-[10px] font-bold text-amber-300/90 uppercase tracking-wider">
            MANAGER DIARY
          </div>
          <div className="text-xs sm:text-sm font-black text-white drop-shadow">
            {managerName} 감독
          </div>
        </div>
      </div>
    </div>
  );
}
