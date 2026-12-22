import { useMemo } from 'react';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import { ManagerFigure } from '../common/MatchFigures';
import { guardClubKitContrast, type ManagerPoseId } from '../common/PixelManagerAvatar';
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

/** window glass of the tactics room: rain is drawn inside this box only */
const PANE = { x: 18, y: 22, w: 92, h: 56 };
const FAR_BLOCKS = [
  { x: 18, w: 14, top: 58 },
  { x: 32, w: 10, top: 50 },
  { x: 42, w: 16, top: 62 },
  { x: 58, w: 11, top: 46 },
  { x: 69, w: 17, top: 56 },
  { x: 86, w: 10, top: 51 },
  { x: 96, w: 14, top: 60 },
];
const LIT_WINDOWS = [[35, 54], [37, 60], [61, 50], [64, 56], [61, 63], [74, 60], [80, 65], [89, 55], [22, 63], [101, 66]];
const PAPERS = [[238, 107], [252, 108], [268, 106]];
const BALLED_PAPER = [[214, 133], [146, 124], [206, 144]];

/** The office after hours: lamp on, rain outside the glass, wooden floor, next year's changes ringed on the board. */
function TacticsRoomAtNight({ primary, shade }: { primary: string; shade: string }) {
  return (
    <>
      {/* wall, ceiling, skirting */}
      <rect x={0} y={0} width={W} height={100} fill="#121c2e" />
      <rect x={0} y={0} width={W} height={7} fill="#090e18" />
      <rect x={0} y={7} width={W} height={1} fill="#24324a" />
      {/* lamp light on the wall, stepped so it stays on the pixel grid */}
      {Array.from({ length: 34 }, (_, i) => (
        <rect key={`lw-${i}`} x={168 - i} y={28 + i * 2} width={22 + i * 2} height={2} fill="#17243a" />
      ))}
      <rect x={0} y={96} width={W} height={4} fill="#0c1423" />
      <rect x={0} y={96} width={W} height={1} fill="#2c3b55" />
      {/* wooden floor */}
      <rect x={0} y={100} width={W} height={52} fill="#2e231b" />
      {[[146, 100, 66], [134, 103, 90], [126, 107, 106], [120, 112, 118], [116, 118, 126], [120, 132, 118], [126, 138, 106], [134, 143, 90], [146, 147, 66]].map(([lx, ly, lw], i) => (
        <rect key={`lf-${ly}`} x={lx} y={ly} width={lw} height={[3, 4, 5, 6, 14, 6, 5, 4, 3][i]} fill="#392b20" />
      ))}
      {[107, 116, 127, 139].map((fy) => (
        <rect key={`fb-${fy}`} x={0} y={fy} width={W} height={1} fill="#1e1610" />
      ))}
      {[[40, 100, 7], [118, 100, 7], [201, 100, 7], [292, 100, 7], [76, 108, 8], [160, 108, 8], [334, 108, 8], [24, 117, 10], [112, 117, 10], [220, 117, 10], [66, 128, 11], [186, 128, 11], [344, 128, 11], [30, 140, 12], [134, 140, 12], [250, 140, 12]].map(([fx, fy, fh]) => (
        <rect key={`fj-${fx}-${fy}`} x={fx} y={fy} width={1} height={fh} fill="#1e1610" />
      ))}
      {/* window: night city and rain behind the glass */}
      <rect x={14} y={18} width={100} height={64} fill="#060a12" />
      <rect x={15} y={19} width={98} height={62} fill="#3b4b66" />
      <rect x={PANE.x} y={PANE.y} width={PANE.w} height={PANE.h} fill="#0b1629" />
      {FAR_BLOCKS.map((bl) => (
        <rect key={`cb-${bl.x}`} x={bl.x} y={bl.top} width={bl.w} height={PANE.y + PANE.h - bl.top} fill="#14233d" />
      ))}
      {LIT_WINDOWS.map(([lx, ly]) => (
        <rect key={`cl-${lx}-${ly}`} x={lx} y={ly} width={2} height={2} fill="#d6a548" />
      ))}
      <g data-rain="window">
        {Array.from({ length: 26 }, (_, i) => {
          const rx = PANE.x + 2 + ((i * 37) % (PANE.w - 3));
          const ry = PANE.y + ((i * 17) % (PANE.h - 7));
          return (
            <g key={`rn-${i}`}>
              <rect x={rx} y={ry} width={1} height={4} fill="#6d8fbd" />
              <rect x={rx - 1} y={ry + 4} width={1} height={3} fill="#48658f" />
            </g>
          );
        })}
      </g>
      <rect x={63} y={PANE.y} width={2} height={PANE.h} fill="#3b4b66" />
      <rect x={12} y={81} width={104} height={3} fill="#52647f" />
      <rect x={12} y={84} width={104} height={1} fill="#060a12" />
      {/* low shelf under the window */}
      <rect x={20} y={88} width={88} height={24} fill="#0a0d14" />
      <rect x={21} y={89} width={86} height={2} fill="#6b4e37" />
      <rect x={21} y={91} width={86} height={19} fill="#4a3526" />
      <rect x={24} y={93} width={80} height={14} fill="#1a1310" />
      {Array.from({ length: 15 }, (_, i) => {
        const tall = 8 + ((i * 5) % 5);
        return (
          <rect key={`bk-${i}`} x={26 + i * 5} y={107 - tall} width={4} height={tall} fill={i % 4 === 0 ? primary : i % 4 === 2 ? '#8ea3bf' : '#3f5373'} />
        );
      })}
      {/* chalkboard: more places ringed than kept */}
      <rect x={242} y={20} width={104} height={64} fill="#060a12" />
      <rect x={243} y={21} width={102} height={62} fill="#6b4e37" />
      <rect x={246} y={24} width={96} height={56} fill="#17382b" />
      <rect x={250} y={28} width={88} height={48} fill="#a8c4b2" />
      <rect x={251} y={29} width={86} height={46} fill="#17382b" />
      <rect x={293} y={28} width={1} height={48} fill="#a8c4b2" />
      <rect x={250} y={41} width={12} height={1} fill="#a8c4b2" />
      <rect x={250} y={62} width={12} height={1} fill="#a8c4b2" />
      <rect x={262} y={41} width={1} height={22} fill="#a8c4b2" />
      <rect x={326} y={41} width={12} height={1} fill="#a8c4b2" />
      <rect x={326} y={62} width={12} height={1} fill="#a8c4b2" />
      <rect x={325} y={41} width={1} height={22} fill="#a8c4b2" />
      {[[255, 50], [272, 35], [272, 65], [302, 50]].map(([mx, my]) => (
        <rect key={`mg-${mx}-${my}`} x={mx} y={my} width={4} height={4} fill="#e8eef5" />
      ))}
      {[[270, 49], [285, 38], [285, 60], [304, 35], [304, 65]].map(([mx, my]) => (
        <g key={`mr-${mx}-${my}`}>
          <rect x={mx - 1} y={my - 3} width={6} height={1} fill="#e4705f" />
          <rect x={mx - 1} y={my + 6} width={6} height={1} fill="#e4705f" />
          <rect x={mx - 3} y={my - 1} width={1} height={6} fill="#e4705f" />
          <rect x={mx + 6} y={my - 1} width={1} height={6} fill="#e4705f" />
          <rect x={mx} y={my} width={4} height={4} fill={primary} />
        </g>
      ))}
      <rect x={258} y={82} width={26} height={2} fill="#8a6748" />
      <rect x={262} y={81} width={5} height={1} fill="#e8eef5" />
      {/* hanging lamp */}
      <rect x={178} y={7} width={2} height={11} fill="#3b4b66" />
      <rect x={174} y={17} width={10} height={1} fill="#060a12" />
      {[[174, 10], [172, 14], [170, 18], [168, 22]].map(([lx, lw], i) => (
        <g key={`lp-${lx}`}>
          <rect x={lx - 1} y={18 + i * 2} width={lw + 2} height={2} fill="#060a12" />
          <rect x={lx} y={18 + i * 2} width={lw} height={2} fill={primary} />
          <rect x={lx + lw - 5} y={18 + i * 2} width={5} height={2} fill={shade} />
        </g>
      ))}
      <rect x={173} y={26} width={12} height={2} fill="#f7e3a1" />
      {/* desk with the squad papers */}
      <rect x={224} y={109} width={112} height={33} fill="#0a0d14" />
      <rect x={222} y={106} width={116} height={6} fill="#0a0d14" />
      <rect x={223} y={107} width={114} height={4} fill="#7a5a3e" />
      <rect x={223} y={107} width={114} height={1} fill="#9c7650" />
      <rect x={225} y={112} width={110} height={29} fill="#4a3526" />
      <rect x={229} y={116} width={32} height={21} fill="#3a291d" />
      <rect x={299} y={116} width={32} height={21} fill="#3a291d" />
      <rect x={242} y={125} width={6} height={2} fill="#c79a5b" />
      <rect x={312} y={125} width={6} height={2} fill="#c79a5b" />
      {PAPERS.map(([px, py], i) => (
        <g key={`pp-${px}`}>
          <rect x={px} y={py - 3} width={12} height={4} fill="#dfe5ec" />
          <rect x={px + 2} y={py - 2} width={7} height={1} fill={i === 1 ? '#e4705f' : '#8ea3bf'} />
        </g>
      ))}
      <rect x={296} y={97} width={22} height={10} fill="#0a0d14" />
      <rect x={297} y={98} width={20} height={8} fill="#24405f" />
      <rect x={299} y={100} width={9} height={1} fill="#9ec3e6" />
      <rect x={299} y={103} width={13} height={1} fill="#9ec3e6" />
      <rect x={324} y={101} width={7} height={6} fill="#0a0d14" />
      <rect x={325} y={102} width={5} height={5} fill="#dfe5ec" />
      <rect x={325} y={102} width={5} height={1} fill="#5b3b26" />
      {/* balled-up drafts on the floor */}
      {BALLED_PAPER.map(([bx, by]) => (
        <g key={`bp-${bx}`}>
          <rect x={bx - 1} y={by + 3} width={7} height={2} fill="#17110c" />
          <rect x={bx + 1} y={by - 1} width={3} height={1} fill="#dfe5ec" />
          <rect x={bx} y={by} width={5} height={3} fill="#dfe5ec" />
          <rect x={bx + 2} y={by + 1} width={3} height={2} fill="#93a3b8" />
        </g>
      ))}
    </>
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

  // a season without a trophy: no smile under the raised or folded arms
  const isLostSeason = mood === 'rebuild' || (mood === 'near_miss' && heartbreak);

  const uclTrophy = useMemo(() => getPixelTrophyRects('ucl'), []);
  const leagueTrophy = useMemo(() => getPixelTrophyRects('league'), []);

  // Where the manager stands: the middle of him and the ground line, inside the 360x152 stage
  const mgrX = mood === 'rebuild' ? 178 : 180;
  const mgrFootY = mood === 'treble_ucl' || mood === 'league_double' ? 122 : 130;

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
            {/* Balls left where training stopped, long evening shadows on the grass */}
            {[[88, 108], [104, 121], [262, 114], [291, 131]].map(([bx, by]) => (
              <g key={`bl-${bx}`}>
                <rect x={bx} y={by + 5} width={13} height={1} fill="#07210f" />
                <rect x={bx + 1} y={by} width={4} height={6} fill="#e8edf3" />
                <rect x={bx} y={by + 1} width={6} height={4} fill="#e8edf3" />
                <rect x={bx + 2} y={by + 2} width={2} height={2} fill="#1b2638" />
                <rect x={bx + 1} y={by + 5} width={4} height={1} fill="#94a3b8" />
              </g>
            ))}
          </>
        )}

        {/* ═══ MOOD 5: REBUILD / RAINY NIGHT TACTICS ROOM ═══ */}
        {mood === 'rebuild' && <TacticsRoomAtNight primary={kit.primary} shade={kit.shade} />}

        {/* The manager, the same head coach as on every other screen */}
        <ManagerFigure
          x={mgrX}
          footY={mgrFootY}
          avatar={managerAvatar}
          clubPrimaryColor={rawPrimary}
          clubSecondaryColor={rawSecondary}
          expression={isLostSeason ? 'grim' : undefined}
          pose={avatarPose}
        />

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

