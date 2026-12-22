import { useMemo } from 'react';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import {
  getManagerAvatarRects,
  guardClubKitContrast,
  type ManagerPoseId,
} from '../common/PixelManagerAvatar';
import { getPixelTrophyRects } from '../common/PixelTrophySvg';
import { formatManagerTitle } from '../../utils/managerTitle';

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
  /** The near-miss picture: head in hands only when a final or the title just slipped away. */
  heartbreak?: boolean;
}

const W = 360;
const H = 152;

const MOOD_TAG: Record<SeasonBridgeSceneMood, string> = {
  treble_ucl: '우승한 날 밤, 폭죽이 터진 하늘',
  league_double: '홈구장 우승 시상식',
  threepeat_tunnel: '그라운드로 나가는 터널',
  near_miss: '해 질 녘 훈련장',
  rebuild: '비 오는 밤 전술실',
};

function DitherBand({ y, upper, lower }: { y: number; upper: string; lower: string }) {
  const cols: number[] = [];
  for (let x = 0; x < W; x += 4) cols.push(x);
  return (
    <g>
      {cols.map((x) => (
        <g key={x}>
          <rect x={x} y={y - 2} width={1} height={1} fill={lower} opacity={0.55} />
          <rect x={x} y={y - 1} width={2} height={1} fill={lower} />
          <rect x={x + 2} y={y} width={2} height={1} fill={upper} />
          <rect x={x + 3} y={y + 1} width={1} height={1} fill={upper} opacity={0.55} />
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
  heartbreak = true,
}: SeasonBridgePixelSceneSvgProps) {
  const rawPrimary = userClub.primaryColor || '#10b981';
  const rawSecondary = userClub.secondaryColor || '#f8fafc';
  const kit = guardClubKitContrast(rawPrimary, rawSecondary);

  const avatarPose: ManagerPoseId =
    mood === 'treble_ucl' || mood === 'league_double'
      ? 'arms_up_cheer'
      : mood === 'threepeat_tunnel'
        ? 'fist_pump'
        : mood === 'near_miss' && heartbreak
          ? 'hands_on_head_despair'
          : 'arms_crossed_smug';

  const avatarGeom = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: managerAvatar,
        clubPrimaryColor: rawPrimary,
        clubSecondaryColor: rawSecondary,
        pose: avatarPose,
      }),
    [managerAvatar, rawPrimary, rawSecondary, avatarPose],
  );

  const uclTrophy = useMemo(() => getPixelTrophyRects('ucl'), []);
  const leagueTrophy = useMemo(() => getPixelTrophyRects('league'), []);

  // Native integer placement inside 360x152 stage (no fractional scaling!)
  const mgrX = mood === 'rebuild' ? 164 : 166;
  const mgrY = mood === 'treble_ucl' || mood === 'league_double' ? 88 : 96;

  return (
    <div className="sheen-sweep overflow-hidden border-b border-line-strong bg-canvas">
      {/* Header bar; the right side is kept free for the window's close button */}
      <div className="flex min-h-9 items-center justify-between gap-2 border-b border-line bg-panel py-1.5 pl-3 pr-11">
        <span className="shrink-0 text-[10.5px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
          시즌 {seasonNumber} 끝 → 시즌 {seasonNumber + 1}
        </span>
        <span className="min-w-0 truncate text-[10.5px] font-bold text-slate-300">
          {userClub.name}
        </span>
      </div>

      {/* Native 1px Pixel Art Stage */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none bg-[#070b13]"
        role="img"
        aria-label={`시즌 ${seasonNumber} 마무리 장면: ${MOOD_TAG[mood]}`}
      >
        {/* ═══ MOOD 1: TREBLE / UCL NIGHT PARADE & FIREWORKS ═══ */}
        {mood === 'treble_ucl' && (
          <>
            <rect x={0} y={0} width={W} height={22} fill="#050914" />
            <rect x={0} y={22} width={W} height={24} fill="#0b152c" />
            <rect x={0} y={46} width={W} height={24} fill="#122244" />
            <DitherBand y={22} upper="#050914" lower="#0b152c" />
            <DitherBand y={46} upper="#0b152c" lower="#122244" />
            {/* Fine 1px starfield */}
            {Array.from({ length: 28 }, (_, i) => (
              <rect
                key={`st-${i}`}
                x={8 + ((i * 29) % (W - 16))}
                y={4 + ((i * 13) % 34)}
                width={1}
                height={1}
                fill={i % 2 === 0 ? '#fef08a' : '#e0f2fe'}
                opacity={0.82}
              />
            ))}
            {/* Multi-layered Pixel Fireworks */}
            {[68, 180, 292].map((fx, fi) => {
              const fy = 18 + (fi % 2) * 8;
              return (
                <g key={`fw-${fi}`}>
                  <rect x={fx} y={fy} width={2} height={2} fill="#ffffff" />
                  <rect x={fx} y={fy - 10} width={1} height={5} fill="#fde047" />
                  <rect x={fx} y={fy + 7} width={1} height={5} fill="#fde047" />
                  <rect x={fx - 10} y={fy} width={5} height={1} fill="#38bdf8" />
                  <rect x={fx + 7} y={fy} width={5} height={1} fill="#38bdf8" />
                  <rect x={fx - 7} y={fy - 7} width={2} height={2} fill={kit.primary} />
                  <rect x={fx + 7} y={fy - 7} width={2} height={2} fill="#fbbf24" />
                  <rect x={fx - 7} y={fy + 7} width={2} height={2} fill="#fbbf24" />
                  <rect x={fx + 7} y={fy + 7} width={2} height={2} fill={kit.primary} />
                  <rect x={fx - 4} y={fy - 4} width={1} height={1} fill="#ffffff" />
                  <rect x={fx + 5} y={fy + 5} width={1} height={1} fill="#ffffff" />
                </g>
              );
            })}
            {/* Stadium Roof, Twin Tiers & Dense Crowd */}
            <rect x={0} y={54} width={W} height={2} fill="#090d13" />
            <rect x={0} y={56} width={W} height={3} fill="#25344d" />
            <rect x={0} y={59} width={W} height={14} fill="#0c1526" />
            <rect x={0} y={73} width={W} height={1} fill="#334155" />
            <rect x={0} y={74} width={W} height={14} fill="#111d33" />
            <rect x={0} y={60} width={W} height={2} fill={kit.primary} opacity={0.78} />
            <rect x={0} y={62} width={W} height={1} fill={kit.secondary} opacity={0.55} />
            {Array.from({ length: 84 }, (_, i) => (
              <rect
                key={`cr-${i}`}
                x={6 + ((i * 11) % (W - 12))}
                y={64 + (i % 6) * 4}
                width={1}
                height={1}
                fill={i % 4 === 0 ? '#fde047' : i % 3 === 0 ? kit.primary : '#94a3b8'}
                opacity={0.82}
              />
            ))}
            {/* Floodlights */}
            {[16, 330].map((lx) => (
              <g key={`fl-${lx}`}>
                <rect x={lx + 6} y={18} width={2} height={38} fill="#334155" />
                <rect x={lx} y={13} width={14} height={6} fill="#090d13" />
                <rect x={lx + 1} y={14} width={12} height={4} fill="#1e293b" />
                <rect x={lx + 2} y={15} width={10} height={2} fill="#fef9c3" />
                <g shapeRendering="auto">
                  <polygon
                    points={`${lx},19 ${lx + 14},19 ${lx + 66},122 ${lx - 48},122`}
                    fill="#fef08a"
                    opacity={0.07}
                  />
                </g>
              </g>
            ))}
            {/* Pitch & Championship Podium */}
            <rect x={0} y={88} width={W} height={64} fill="#0b3b22" />
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx) => (
              <rect key={`gr-${gx}`} x={gx} y={88} width={18} height={64} fill="#104c2c" />
            ))}
            <rect x={0} y={92} width={W} height={1} fill="#e2e8f0" opacity={0.35} />
            {/* Stepped Championship Stage */}
            <rect x={96} y={118} width={168} height={24} fill="#090d13" />
            <rect x={98} y={120} width={164} height={20} fill="#172033" />
            <rect x={98} y={120} width={164} height={2} fill="#fbbf24" />
            <rect x={108} y={124} width={144} height={8} fill={kit.primary} />
            <rect x={108} y={132} width={144} height={2} fill={kit.secondary} />
            <rect x={108} y={134} width={144} height={1} fill={kit.outline} />
            {/* UCL Big Ears Trophy on right side of podium (integer 1:1) */}
            <g transform="translate(212 92)">
              {uclTrophy.rects.map((r, i) => (
                <rect key={`ut-${i}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
              ))}
            </g>
            {/* Confetti */}
            {Array.from({ length: 28 }, (_, i) => (
              <rect
                key={`cf-${i}`}
                x={14 + ((i * 17) % (W - 28))}
                y={26 + ((i * 23) % 86)}
                width={2}
                height={1}
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? kit.primary : '#ffffff'}
                opacity={0.88}
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 2: LEAGUE CHAMPION / DOUBLE HOME STADIUM ═══ */}
        {mood === 'league_double' && (
          <>
            <rect x={0} y={0} width={W} height={24} fill="#091324" />
            <rect x={0} y={24} width={W} height={32} fill="#122340" />
            <DitherBand y={24} upper="#091324" lower="#122340" />
            <rect x={0} y={50} width={W} height={2} fill="#090d13" />
            <rect x={0} y={52} width={W} height={3} fill="#25344d" />
            <rect x={0} y={55} width={W} height={31} fill="#141e30" />
            {/* Draped Champion Club Banners */}
            {[12, 54, 96, 138, 180, 222, 264, 306].map((bx, i) => (
              <g key={`bn-${i}`}>
                <rect x={bx - 1} y={59} width={34} height={13} fill="#090d13" />
                <rect x={bx} y={60} width={32} height={9} fill={i % 2 === 0 ? kit.primary : kit.secondary} />
                <rect x={bx} y={69} width={32} height={2} fill={i % 2 === 0 ? kit.shade : kit.outline} />
                <rect x={bx + 4} y={73} width={24} height={2} fill="#fef08a" opacity={0.45} />
              </g>
            ))}
            <g shapeRendering="auto">
              <polygon points="44,14 58,14 134,122 0,122" fill="#fef9c3" opacity={0.07} />
              <polygon points="302,14 316,14 360,122 226,122" fill="#fef9c3" opacity={0.07} />
            </g>
            <rect x={44} y={11} width={14} height={4} fill="#090d13" />
            <rect x={45} y={12} width={12} height={2} fill="#fef9c3" />
            <rect x={302} y={11} width={14} height={4} fill="#090d13" />
            <rect x={303} y={12} width={12} height={2} fill="#fef9c3" />
            {/* Pitch */}
            <rect x={0} y={86} width={W} height={66} fill="#0f4c2b" />
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx) => (
              <rect key={`lg-${gx}`} x={gx} y={86} width={18} height={66} fill="#145f36" />
            ))}
            <rect x={0} y={91} width={W} height={1} fill="#ffffff" opacity={0.35} />
            {/* Champion Podium */}
            <rect x={108} y={118} width={144} height={22} fill="#090d13" />
            <rect x={110} y={120} width={140} height={18} fill="#172033" />
            <rect x={110} y={120} width={140} height={2} fill="#facc15" />
            <rect x={120} y={124} width={120} height={7} fill={kit.primary} />
            <rect x={120} y={131} width={120} height={2} fill={kit.secondary} />
            {/* League Trophy on podium (integer 1:1) */}
            <g transform="translate(208 92)">
              {leagueTrophy.rects.map((r, i) => (
                <rect key={`lt-${i}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
              ))}
            </g>
            {Array.from({ length: 24 }, (_, i) => (
              <rect
                key={`tk-${i}`}
                x={20 + ((i * 19) % (W - 40))}
                y={24 + ((i * 21) % 72)}
                width={2}
                height={1}
                fill={i % 2 === 0 ? '#facc15' : '#f8fafc'}
                opacity={0.82}
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 3: THREE-PEAT GOLDEN TUNNEL (LAST DANCE S3) ═══ */}
        {mood === 'threepeat_tunnel' && (
          <>
            <rect x={0} y={0} width={W} height={H} fill="#070a12" />
            <g shapeRendering="auto">
              <polygon points="0,0 108,26 108,120 0,152" fill="#101828" />
              <polygon points="360,0 252,26 252,120 360,152" fill="#101828" />
              <polygon points="108,120 252,120 308,152 52,152" fill="#facc15" opacity={0.14} />
            </g>
            {/* Illuminated Tunnel Ribs */}
            {[20, 52, 82].map((tx, i) => (
              <g key={tx}>
                <rect x={tx} y={12 + i * 5} width={3} height={124 - i * 10} fill={kit.primary} opacity={0.62 - i * 0.12} />
                <rect x={tx + 3} y={12 + i * 5} width={1} height={124 - i * 10} fill="#fef08a" opacity={0.35} />
                <rect x={W - tx - 3} y={12 + i * 5} width={3} height={124 - i * 10} fill={kit.primary} opacity={0.62 - i * 0.12} />
                <rect x={W - tx - 4} y={12 + i * 5} width={1} height={124 - i * 10} fill="#fef08a" opacity={0.35} />
              </g>
            ))}
            {/* Blazing Pitch Opening Ahead */}
            <rect x={106} y={24} width={148} height={98} fill="#090d13" />
            <rect x={108} y={26} width={144} height={94} fill="#1b160c" />
            <rect x={114} y={30} width={132} height={28} fill="#fef08a" opacity={0.22} />
            <rect x={122} y={38} width={116} height={46} fill="#facc15" opacity={0.24} />
            <rect x={114} y={84} width={132} height={36} fill="#146c37" />
            <rect x={114} y={90} width={132} height={1} fill="#ffffff" opacity={0.55} />
            <rect x={108} y={26} width={144} height={2} fill="#facc15" />
            {/* Stepped tunnel floor carpet */}
            <rect x={122} y={126} width={116} height={26} fill="#141e30" />
            <rect x={136} y={126} width={88} height={26} fill={kit.primary} opacity={0.32} />
            {/* Three-peat Crown Stars Overhead */}
            {[156, 179, 202].map((sx, idx) => (
              <g key={sx}>
                <rect x={sx} y={idx === 1 ? 8 : 11} width={2} height={6} fill="#fde047" />
                <rect x={sx - 2} y={idx === 1 ? 10 : 13} width={6} height={2} fill="#fde047" />
              </g>
            ))}
          </>
        )}

        {/* ═══ MOOD 4: NEAR MISS / SUNSET RESOLVE ═══ */}
        {mood === 'near_miss' && (
          <>
            <rect x={0} y={0} width={W} height={24} fill="#161028" />
            <rect x={0} y={24} width={W} height={24} fill="#421937" />
            <rect x={0} y={48} width={W} height={22} fill="#8a2e14" />
            <rect x={0} y={70} width={W} height={18} fill="#c2650c" />
            <DitherBand y={24} upper="#161028" lower="#421937" />
            <DitherBand y={48} upper="#421937" lower="#8a2e14" />
            <DitherBand y={70} upper="#8a2e14" lower="#c2650c" />
            {/* Setting Pixel Sun */}
            <rect x={162} y={56} width={36} height={16} fill="#fde047" opacity={0.86} />
            <rect x={168} y={52} width={24} height={4} fill="#fef08a" opacity={0.78} />
            <rect x={156} y={70} width={48} height={4} fill="#fb923c" opacity={0.7} />
            {/* Dark Stadium Wing Silhouettes */}
            <rect x={0} y={70} width={118} height={18} fill="#0b1220" />
            <rect x={0} y={70} width={118} height={1} fill="#fb923c" opacity={0.45} />
            <rect x={242} y={70} width={118} height={18} fill="#0b1220" />
            <rect x={242} y={70} width={118} height={1} fill="#fb923c" opacity={0.45} />
            {/* Dusk Pitch */}
            <rect x={0} y={88} width={W} height={64} fill="#0c3420" />
            {[0, 48, 96, 144, 192, 240, 288, 336].map((gx) => (
              <rect key={`nm-${gx}`} x={gx} y={88} width={24} height={64} fill="#11482d" />
            ))}
            <rect x={0} y={96} width={W} height={1} fill="#fde68a" opacity={0.35} />
            {/* Distant Empty Goalpost on left */}
            <rect x={32} y={80} width={42} height={2} fill="#e2e8f0" opacity={0.75} />
            <rect x={32} y={80} width={2} height={22} fill="#e2e8f0" opacity={0.75} />
            <rect x={72} y={80} width={2} height={22} fill="#e2e8f0" opacity={0.75} />
            {[38, 44, 50, 56, 62, 68].map((nx) => (
              <rect key={`gn-${nx}`} x={nx} y={82} width={1} height={19} fill="#cbd5e1" opacity={0.2} />
            ))}
          </>
        )}

        {/* ═══ MOOD 5: REBUILD / RAINY NIGHT TACTICS ROOM ═══ */}
        {mood === 'rebuild' && (
          <>
            <rect x={0} y={0} width={W} height={42} fill="#070e19" />
            <rect x={0} y={42} width={W} height={48} fill="#0e1a2b" />
            <DitherBand y={42} upper="#070e19" lower="#0e1a2b" />
            {/* Rain-streaked Tactics Room Window */}
            <rect x={16} y={20} width={96} height={60} fill="#090d13" />
            <rect x={18} y={22} width={92} height={56} fill="#162133" />
            <rect x={18} y={22} width={92} height={2} fill={kit.primary} />
            <rect x={26} y={32} width={34} height={24} fill="#fbbf24" opacity={0.3} />
            <rect x={68} y={32} width={34} height={24} fill="#38bdf8" opacity={0.24} />
            <rect x={62} y={24} width={2} height={52} fill="#0b111c" />
            {/* Illuminated Magnet Tactics Board on right */}
            <rect x={246} y={28} width={96} height={54} fill="#090d13" />
            <rect x={248} y={30} width={92} height={50} fill="#1e293b" />
            <rect x={252} y={34} width={84} height={42} fill="#0d4225" />
            <rect x={293} y={34} width={1} height={42} fill="#cbd5e1" opacity={0.35} />
            <rect x={262} y={44} width={4} height={4} fill="#facc15" />
            <rect x={282} y={56} width={4} height={4} fill="#38bdf8" />
            <rect x={306} y={42} width={4} height={4} fill="#f43f5e" />
            <rect x={318} y={60} width={4} height={4} fill="#f43f5e" />
            {/* Wet Pitch / Floor */}
            <rect x={0} y={90} width={W} height={62} fill="#09281e" />
            <rect x={0} y={95} width={W} height={1} fill="#94a3b8" opacity={0.35} />
            {/* Driving Diagonal Pixel Rain */}
            {Array.from({ length: 30 }, (_, i) => {
              const rx = 10 + ((i * 13) % (W - 16));
              const ry = 8 + ((i * 23) % 108);
              return (
                <g key={`rn-${i}`} opacity={0.44}>
                  <rect x={rx} y={ry} width={1} height={4} fill="#93c5fd" />
                  <rect x={rx - 1} y={ry + 4} width={1} height={4} fill="#60a5fa" />
                </g>
              );
            })}
          </>
        )}

        {/* Native 1:1 Embedded Custom Pixel Manager Avatar (zero fractional scaling!) */}
        <rect x={mgrX + 3} y={mgrY + 33} width={22} height={2} fill="#04080f" opacity={0.7} />
        <g transform={`translate(${mgrX} ${mgrY})`}>
          {avatarGeom.rects.map((r, idx) => (
            <rect key={`mgr-${idx}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
          ))}
        </g>

        {/* Crisp Frame Edge Trim */}
        <rect x={0} y={0} width={W} height={1} fill="#02040a" opacity={0.65} />
        <rect x={0} y={H - 1} width={W} height={1} fill="#02040a" opacity={0.65} />
      </svg>

      {/* Non-overlapping Footer Caption Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-panel px-3 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-xs border border-white/25"
            style={{ backgroundColor: rawPrimary }}
            aria-hidden="true"
          />
          <span className="truncate text-xs font-black text-white">
            {formatManagerTitle(managerName)}
          </span>
        </div>
        <span className="shrink-0 text-[10.5px] font-bold text-slate-400 whitespace-nowrap">
          {MOOD_TAG[mood]}
        </span>
      </div>
    </div>
  );
}

