import { Settings2, Shield, Target, Users } from 'lucide-react';
import type {
  ManagerEventSceneId,
  PositionGroupId,
} from '../../types/condition';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { Position, SubPosition } from '../../types/player';
import { CountryFlagSvg } from './CountryFlagSvg';
import { guardClubKitContrast, PixelManagerAvatar } from './PixelManagerAvatar';
import type { ManagerExpressionId, ManagerPoseId } from './PixelManagerAvatar';
import { PixelStatusIcon } from './PixelStatusIcon';
import { formatManagerTitle } from '../../utils/managerTitle';
import { toMatchSpritePlayer } from '../../engine/matchSpriteArt';
import { resolveMeetingKits, type ClubKitColors, type MatchKit } from '../../engine/playerArtIdentity';
import { PixelEventScene } from './pixelEventScenes/PixelEventScene';
import { SCENE_ARTS } from './pixelEventScenes/sceneArts';
import { SceneStaging, StudioDoorPlates } from './pixelEventScenes/SceneStaging';
import type { SceneMood } from './pixelEventScenes/sceneTypes';

export const SCENE_META: Record<ManagerEventSceneId, { label: string }> = {
  press_official: { label: '공식 기자회견장' },
  press_ucl_night: { label: '빅매치 기자회견장' },
  press_mixed_zone: { label: '믹스트존 인터뷰' },
  tv_broadcast_studio: { label: 'TV 전술 스튜디오' },
  press_rainy_pitch: { label: '빗속 터치라인' },
  club_boardroom: { label: '이사회 회의실' },
  locker_home: { label: '라커룸' },
  stadium_tunnel: { label: '선수 입장 터널' },
  manager_office: { label: '감독실' },
  training_pitch: { label: '훈련장' },
  celebration_locker: { label: '들뜬 라커룸' },
  team_bus_away: { label: '구단 버스' },
  video_analysis_room: { label: '영상 분석실' },
  medical_rehab_room: { label: '의무실' },
  press_hostile_away: { label: '원정 기자회견장' },
  press_night_flash: { label: '붐비는 기자회견장' },
  locker_prematch_tactics: { label: '경기 직전 라커룸' },
  locker_defeat_silence: { label: '조용한 라커룸' },
  training_rainy_ground: { label: '비 오는 밤 훈련장' },
  team_charter_lounge: { label: '전세기 라운지' },
  club_trophy_corridor: { label: '트로피 복도' },
  fan_open_training: { label: '팬 공개 훈련' },
  commercial_boardroom: { label: '계약 회의실' },
  commercial_sponsor_wall: { label: '스폰서 조인식' },
  commercial_stadium_vip: { label: 'VIP 스카이박스' },
  commercial_megastore: { label: '구단 메가스토어' },
  commercial_ott_studio: { label: '촬영 스튜디오' },
  commercial_finance_desk: { label: '구단 재무실' },
  commercial_concert_pitch: { label: '경기장 콘서트 무대' },
  commercial_tour_stage: { label: '구단 행사 무대' },
};

/** Scenes with a board, a screen or a showcase in the middle: the manager stands beside it (0..360 scene grid). */
const MANAGER_X: Partial<Record<ManagerEventSceneId, number>> = {
  tv_broadcast_studio: 262,
  locker_home: 133,
  celebration_locker: 98,
  video_analysis_room: 330,
  locker_prematch_tactics: 281,
  team_charter_lounge: 145,
  club_trophy_corridor: 139,
  commercial_megastore: 230,
  commercial_finance_desk: 262,
  commercial_concert_pitch: 298,
  commercial_tour_stage: 128,
};

export interface ManagerSceneLook {
  expression: ManagerExpressionId;
  pose: ManagerPoseId;
}

/** Face and stance the scene asks for. A lost match wins over the place it is talked about in. */
export function getManagerSceneLook(sceneId: ManagerEventSceneId, matchOutcome?: 'W' | 'D' | 'L'): ManagerSceneLook {
  if (matchOutcome === 'L' || sceneId === 'locker_defeat_silence' || sceneId === 'press_night_flash') {
    return { expression: 'grim', pose: 'arms_crossed_smug' };
  }
  if (sceneId === 'celebration_locker') return { expression: 'cheer_grin', pose: 'fist_pump' };
  return { expression: 'default', pose: 'default' };
}

/** 4x4 Bayer ordered dithering band for native 360x144 crispEdges pixel gradients */
function BayerDitherBand({
  x = 0,
  y,
  width = 360,
  height,
  fill,
  density = 1,
}: {
  x?: number;
  y: number;
  width?: number;
  height: number;
  fill: string;
  density?: 1 | 2 | 3;
}) {
  const stepX = density === 3 ? 2 : density === 2 ? 3 : 4;
  const rects: { rx: number; ry: number }[] = [];
  for (let row = 0; row < height; row += 2) {
    const offset = (row % 4 === 0 ? 0 : Math.floor(stepX / 2));
    for (let col = offset; col < width; col += stepX) {
      rects.push({ rx: x + col, ry: y + row });
    }
  }
  return (
    <g>
      {rects.map((r, i) => (
        <rect
          key={`${y}-${i}`}
          x={r.rx}
          y={r.ry}
          width="1"
          height="1"
          fill={fill}
        />
      ))}
    </g>
  );
}

interface PixelEventSceneBannerProps {
  sceneId: ManagerEventSceneId;
  /** the event told in this place: whoever and whatever its text points at is drawn in */
  eventId?: string;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  targetScope?: 'team' | 'position_group' | 'player';
  positionGroup?: PositionGroupId;
  targetPlayer?: {
    id?: string;
    age?: number;
    name: string;
    nationality?: string;
    nationalityCode?: string;
    ovr?: number;
    position?: Position;
    mainPosition?: SubPosition;
    morale?: number;
    injured?: boolean;
  } | null;
  compact?: boolean;
  /** time of day for the repainted scenes that have one; each scene keeps its own default */
  mood?: SceneMood;
  /** result of the match the scene follows: it decides the manager's face */
  matchOutcome?: 'W' | 'D' | 'L';
  /** v13.1.0 the manager of the other bench, face to face with ours */
  rival?: ManagerAvatarConfig;
  /** `away`: the match is on their ground, so they keep their own shirt and we change when it clashes */
  rivalColors?: ClubKitColors & { readonly away?: true };
  /** the picture alone, without the place and player strips (attached to a phone message) */
  bare?: boolean;
}

function SceneBackgroundSvg({
  sceneId,
  primary,
  secondary,
}: {
  sceneId: ManagerEventSceneId;
  primary: string;
  secondary: string;
}) {
  switch (sceneId) {
    case 'press_official':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Ceiling, Truss & Recessed Spotlights */}
          <rect x="0" y="0" width="360" height="22" fill="#070c16" />
          <rect x="0" y="20" width="360" height="2" fill="#162033" />
          {[46, 168, 290].map((lx, idx) => (
            <g key={`po-l-${lx}`}>
              <rect x={lx} y="5" width="24" height="5" fill="#1e293b" />
              <rect x={lx + 2} y="6" width="20" height="3" fill={idx === 1 ? '#f8fafc' : '#7dd3fc'} opacity="0.9" />
              <g shapeRendering="auto">
                <polygon
                  points={`${lx},10 ${lx + 24},10 ${lx + 58},144 ${lx - 34},144`}
                  fill={idx === 1 ? '#e2e8f0' : '#38bdf8'}
                  opacity={idx === 1 ? '0.075' : '0.055'}
                />
              </g>
            </g>
          ))}

          {/* High-Density Sponsor Backdrop Wall */}
          <rect x="18" y="22" width="324" height="94" fill="#10192b" />
          <BayerDitherBand x={18} y={22} width={324} height={20} fill="#0b1322" density={1} />
          <rect x="18" y="22" width="324" height="5" fill={primary} />
          <rect x="18" y="27" width="324" height="2" fill={secondary} opacity="0.82" />
          {/* Crisp Repeating Press Sponsor Wall Tiles */}
          {[28, 76, 124, 172, 220, 268, 304].map((x, idx) => (
            <g key={`sp360-${x}`}>
              <rect x={x} y="38" width="34" height="12" fill="#17243b" />
              <rect x={x} y="38" width="34" height="1" fill="#253654" />
              <rect x={x + 4} y="43" width="12" height="2" fill={idx % 2 === 0 ? primary : '#38bdf8'} opacity="0.9" />
              <rect x={x + 19} y="43" width="11" height="2" fill="#94a3b8" opacity="0.65" />

              <rect x={Math.max(22, x - 12)} y="62" width="34" height="12" fill="#142036" />
              <rect x={Math.max(22, x - 12) + 4} y="67" width="24" height="2" fill={secondary} opacity="0.52" />

              <rect x={x} y="86" width="34" height="12" fill="#17243b" />
              <rect x={x + 5} y="91" width="18" height="2" fill="#38bdf8" opacity="0.55" />
              <rect x={x + 25} y="91" width="5" height="2" fill={primary} opacity="0.7" />
            </g>
          ))}
          {/* Draped Side Acoustic Curtains */}
          <rect x="0" y="22" width="18" height="122" fill="#0a111d" />
          <rect x="4" y="22" width="2" height="122" fill="#131e30" />
          <rect x="11" y="22" width="2" height="122" fill="#131e30" />
          <rect x="342" y="22" width="18" height="122" fill="#0a111d" />
          <rect x="347" y="22" width="2" height="122" fill="#131e30" />
          <rect x="354" y="22" width="2" height="122" fill="#131e30" />
          {/* Broadcast Studio Floor */}
          <rect x="0" y="116" width="360" height="28" fill="#080d17" />
          <rect x="0" y="116" width="360" height="1" fill="#1e293b" />
          {/* Subtle Camera Flash Starbursts */}
          <rect x="38" y="54" width="4" height="4" fill="#ffffff" opacity="0.92" />
          <rect x="39" y="50" width="2" height="12" fill="#e0f2fe" opacity="0.55" />
          <rect x="34" y="55" width="12" height="2" fill="#e0f2fe" opacity="0.55" />
          <rect x="314" y="42" width="3" height="3" fill="#ffffff" opacity="0.85" />
          <rect x="312" y="43" width="7" height="1" fill="#bae6fd" opacity="0.5" />
          <rect x="315" y="40" width="1" height="7" fill="#bae6fd" opacity="0.5" />
        </svg>
      );

    case 'press_ucl_night':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Deep UCL Midnight Backdrop with Bayer Dithering */}
          <rect x="0" y="0" width="360" height="144" fill="#050a1e" />
          <rect x="0" y="0" width="360" height="116" fill="#091334" />
          <BayerDitherBand x={0} y={0} width={360} height={32} fill="#050a1e" density={2} />
          <g shapeRendering="auto">
            <polygon points="0,0 112,0 52,116 0,116" fill="#11245c" opacity="0.58" />
            <polygon points="248,0 360,0 360,116 304,116" fill="#11245c" opacity="0.58" />
            <polygon points="24,0 50,0 124,144 64,144" fill="#38bdf8" opacity="0.07" />
            <polygon points="310,0 336,0 296,144 236,144" fill="#fbbf24" opacity="0.065" />
          </g>
          <rect x="0" y="16" width="360" height="2" fill="#38bdf8" opacity="0.6" />
          <rect x="0" y="19" width="360" height="1" fill="#fbbf24" opacity="0.55" />
          {/* Crisp UCL Pixel Starfield */}
          {[
            [36, 36], [72, 54], [48, 82], [98, 34], [118, 68],
            [236, 38], [268, 64], [302, 34], [322, 60], [284, 86],
          ].map(([sx, sy], idx) => (
            <g key={`ustar-${idx}`}>
              <rect x={sx} y={sy} width="2" height="2" fill="#e0f2fe" opacity="0.9" />
              <rect x={sx - 2} y={sy} width="6" height="1" fill="#38bdf8" opacity="0.45" />
              <rect x={sx} y={sy - 2} width="1" height="6" fill="#38bdf8" opacity="0.45" />
            </g>
          ))}
          {/* Center UCL Crest Medallion */}
          <rect x="142" y="28" width="76" height="54" fill="#0d1d4d" />
          <rect x="142" y="28" width="76" height="2" fill="#60a5fa" opacity="0.6" />
          <rect x="142" y="80" width="76" height="1" fill="#1e3a8a" />
          <rect x="168" y="42" width="24" height="24" fill="#162e6e" />
          <rect x="174" y="48" width="12" height="12" fill="#f8fafc" opacity="0.72" />
          <rect x="177" y="51" width="6" height="6" fill="#1e3a8a" />
          {/* Broadcast Camera Silhouette (right) */}
          <rect x="306" y="74" width="26" height="16" fill="#050812" />
          <rect x="298" y="78" width="8" height="8" fill="#1e293b" />
          <rect x="326" y="76" width="3" height="3" fill="#ef4444" />
          <rect x="317" y="90" width="4" height="32" fill="#050812" />
          {/* Floor */}
          <rect x="0" y="116" width="360" height="28" fill="#050918" />
          <rect x="0" y="116" width="360" height="1" fill="#1e3a8a" opacity="0.55" />
        </svg>
      );

    case 'press_mixed_zone':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Bayer-dithered Matchnight Sky */}
          <rect x="0" y="0" width="360" height="22" fill="#060c1a" />
          <rect x="0" y="22" width="360" height="26" fill="#0c1830" />
          <BayerDitherBand x={0} y={20} width={360} height={6} fill="#0c1830" density={2} />
          {/* Twin Stadium Floodlight Towers + Soft Volumetric Cones */}
          {[24, 312].map((fx) => (
            <g key={`mz-fl-${fx}`}>
              <rect x={fx + 10} y="16" width="4" height="32" fill="#1e293b" />
              <rect x={fx} y="7" width="24" height="9" fill="#090d13" />
              <rect x={fx + 2} y="9" width="20" height="5" fill="#1e293b" />
              {[4, 9, 14, 19].map((lx) => (
                <rect key={`mzl-${lx}`} x={fx + lx} y="10" width="3" height="3" fill="#fef9c3" />
              ))}
              <g shapeRendering="auto">
                <polygon points={`${fx},16 ${fx + 24},16 ${fx + 78},144 ${fx - 54},144`} fill="#bae6fd" opacity="0.06" />
              </g>
            </g>
          ))}
          {/* Tiered Night Stands + Dense 1px Crowd */}
          <rect x="0" y="42" width="360" height="3" fill="#25344d" />
          <rect x="0" y="45" width="360" height="18" fill="#0e1628" />
          <rect x="0" y="63" width="360" height="1" fill="#25344d" />
          <rect x="0" y="64" width="360" height="22" fill="#131e34" />
          {Array.from({ length: 76 }, (_, i) => (
            <rect
              key={`mzcr-${i}`}
              x={8 + ((i * 17) % 344)}
              y={48 + (i % 6) * 6}
              width="2"
              height="2"
              fill={i % 4 === 0 ? primary : i % 3 === 0 ? secondary : '#94a3b8'}
              opacity="0.7"
            />
          ))}
          {/* LED Touchline Advertising Hoarding */}
          <rect x="0" y="86" width="360" height="12" fill="#090d13" />
          <rect x="0" y="88" width="360" height="8" fill={primary} opacity="0.88" />
          {[18, 86, 158, 232, 302].map((lx, i) => (
            <rect key={`mzled-${lx}`} x={lx} y="91" width="44" height="2" fill={i % 2 === 0 ? secondary : '#ffffff'} opacity="0.88" />
          ))}
          {/* Mowed Emerald Touchline Pitch */}
          <rect x="0" y="98" width="360" height="46" fill="#0e4527" />
          {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((gx) => (
            <rect key={`mzg-${gx}`} x={gx} y="98" width="20" height="46" fill="#125832" />
          ))}
          <rect x="0" y="103" width="360" height="2" fill="#f8fafc" opacity="0.75" />
          {/* Mixed-Zone Flash Interview Backdrop Wall behind Manager */}
          <rect x="108" y="34" width="144" height="68" fill="#090d13" />
          <rect x="110" y="36" width="140" height="64" fill="#101a2e" />
          <rect x="110" y="36" width="140" height="4" fill={primary} />
          <rect x="110" y="40" width="140" height="2" fill={secondary} opacity="0.85" />
          {[120, 162, 204].map((bx, i) => (
            <g key={`mzbd-${bx}`}>
              <rect x={bx} y="50" width="32" height="10" fill="#17243b" />
              <rect x={bx + 4} y="54" width="24" height="2" fill={i % 2 === 0 ? primary : secondary} opacity="0.8" />
              <rect x={bx} y="68" width="32" height="10" fill="#142036" />
              <rect x={bx + 6} y="72" width="20" height="2" fill="#94a3b8" opacity="0.65" />
            </g>
          ))}
        </svg>
      );

    case 'locker_home':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Architectural Locker Room Wall & Warm Ceiling */}
          <rect x="0" y="0" width="360" height="110" fill="#131b29" />
          <rect x="0" y="0" width="360" height="15" fill="#0a101b" />
          <rect x="0" y="15" width="360" height="2" fill="#1e293b" />
          <BayerDitherBand x={0} y={17} width={360} height={18} fill="#0e1522" density={1} />
          {/* Warm LED Ceiling Strip Lights */}
          {[56, 256].map((lx) => (
            <g key={`lk-lt-${lx}`}>
              <rect x={lx} y="6" width="48" height="4" fill="#fde68a" opacity="0.88" />
              <g shapeRendering="auto">
                <polygon
                  points={`${lx},10 ${lx + 48},10 ${lx + 72},112 ${lx - 24},112`}
                  fill="#fde68a"
                  opacity="0.055"
                />
              </g>
            </g>
          ))}

          {/* Left Luxury Cubby Lockers with Outlined Hanging Jerseys */}
          {[14, 58, 102].map((lx, idx) => (
            <g key={`lkl360-${idx}`}>
              <rect x={lx} y="22" width="38" height="86" fill="#202a3d" />
              <rect x={lx + 2} y="24" width="34" height="82" fill="#0d1421" />
              <rect x={lx + 2} y="24" width="34" height="8" fill={primary} opacity="0.9" />
              <rect x={lx + 10} y="27" width="18" height="2" fill={secondary} opacity="0.85" />
              {/* Outlined Hanging Jersey */}
              <rect x={lx + 10} y="40" width="18" height="22" fill="#070b12" />
              <rect x={lx + 11} y="41" width="16" height="20" fill={primary} />
              <rect x={lx + 6} y="41" width="5" height="9" fill={primary} />
              <rect x={lx + 27} y="41" width="5" height="9" fill={primary} />
              <rect x={lx + 15} y="44" width="8" height="12" fill={secondary} opacity="0.88" />
              {/* Boot Shelf & Warm Walnut Bench */}
              <rect x={lx + 6} y="82" width="8" height="4" fill="#334155" />
              <rect x={lx + 22} y="82" width="8" height="4" fill="#334155" />
              <rect x={lx} y="96" width="38" height="9" fill="#6b3410" />
              <rect x={lx} y="96" width="38" height="2" fill="#b45309" />
            </g>
          ))}

          {/* Center Tactical Pitch Whiteboard */}
          <rect x="152" y="26" width="106" height="62" fill="#334155" />
          <rect x="155" y="29" width="100" height="56" fill="#0f3d26" />
          <rect x="159" y="33" width="92" height="48" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.48" />
          <rect x="205" y="33" width="1" height="48" fill="#86efac" opacity="0.48" />
          <rect x="159" y="47" width="12" height="20" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.4" />
          <rect x="239" y="47" width="12" height="20" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.4" />
          {/* Tactical Magnets */}
          {[
            [168, 55, '#facc15'], [182, 41, '#38bdf8'], [182, 55, '#38bdf8'], [182, 69, '#38bdf8'],
            [212, 45, '#fb7185'], [212, 65, '#fb7185'], [228, 55, '#fb7185'],
          ].map(([mx, my, mc], i) => (
            <rect key={`mg-${i}`} x={mx as number} y={my as number} width="4" height="4" fill={mc as string} />
          ))}
          <rect x="152" y="88" width="106" height="4" fill="#475569" />

          {/* Right Cubby Lockers */}
          {[272, 314].map((lx, idx) => (
            <g key={`lkr360-${idx}`}>
              <rect x={lx} y="22" width="36" height="86" fill="#202a3d" />
              <rect x={lx + 2} y="24" width="32" height="82" fill="#0d1421" />
              <rect x={lx + 2} y="24" width="32" height="8" fill={primary} opacity="0.9" />
              <rect x={lx + 10} y="41" width="16" height="20" fill={primary} />
              <rect x={lx + 6} y="41" width="4" height="9" fill={primary} />
              <rect x={lx + 26} y="41" width="4" height="9" fill={primary} />
              <rect x={lx + 14} y="44" width="8" height="12" fill={secondary} opacity="0.88" />
              <rect x={lx} y="96" width="36" height="9" fill="#6b3410" />
              <rect x={lx} y="96" width="36" height="2" fill="#b45309" />
            </g>
          ))}

          {/* Polished Dark Slate Floor */}
          <rect x="0" y="108" width="360" height="36" fill="#0a101b" />
          <rect x="0" y="108" width="360" height="2" fill="#25344d" />
        </svg>
      );

    case 'training_pitch':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Dusk Sky with Bayer Dither */}
          <rect x="0" y="0" width="360" height="26" fill="#0a1b30" />
          <rect x="0" y="26" width="360" height="24" fill="#102f47" />
          <rect x="0" y="50" width="360" height="14" fill="#16465c" />
          <BayerDitherBand x={0} y={24} width={360} height={6} fill="#102f47" density={2} />
          <BayerDitherBand x={0} y={48} width={360} height={6} fill="#16465c" density={2} />

          {/* Soft Layered Clouds & Floodlights */}
          <rect x="36" y="12" width="42" height="5" fill="#e0f2fe" opacity="0.16" />
          <rect x="46" y="9" width="22" height="3" fill="#e0f2fe" opacity="0.12" />
          <rect x="242" y="16" width="48" height="5" fill="#e0f2fe" opacity="0.14" />
          {[96, 268].map((fx) => (
            <g key={`tp-fl-${fx}`}>
              <rect x={fx} y="12" width="3" height="52" fill="#334155" />
              <rect x={fx - 8} y="7" width="19" height="6" fill="#1e293b" />
              <rect x={fx - 6} y="9" width="15" height="3" fill="#fef9c3" />
              <g shapeRendering="auto">
                <polygon points={`${fx - 8},13 ${fx + 11},13 ${fx + 56},98 ${fx - 52},98`} fill="#fef08a" opacity="0.06" />
              </g>
            </g>
          ))}

          {/* Training Clubhouse & Pine Treeline */}
          <rect x="14" y="34" width="76" height="30" fill="#162133" />
          <rect x="14" y="34" width="76" height="3" fill={primary} />
          <rect x="14" y="37" width="76" height="1" fill={secondary} opacity="0.75" />
          {[22, 42, 62].map((wx) => (
            <rect key={`tpcw-${wx}`} x={wx} y="44" width="14" height="9" fill="#38bdf8" opacity="0.38" />
          ))}
          {[112, 134, 158, 182, 206, 230, 290, 314, 336].map((tx, idx) => (
            <g key={`tpt-${tx}`}>
              <rect x={tx} y={46 + (idx % 2) * 4} width="20" height={18 - (idx % 2) * 4} fill={idx % 2 === 0 ? '#06402f' : '#08523c'} />
              <rect x={tx + 4} y={43 + (idx % 2) * 4} width="12" height="4" fill="#0b664b" />
            </g>
          ))}

          {/* Mowed Striped Training Pitch */}
          <rect x="0" y="64" width="360" height="80" fill="#105931" />
          {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((sx) => (
            <rect key={`tps-${sx}`} x={sx} y="64" width="20" height="80" fill="#156e3d" opacity="0.6" />
          ))}
          <rect x="0" y="72" width="360" height="2" fill="#f8fafc" opacity="0.58" />
          <rect x="0" y="120" width="360" height="1" fill="#f8fafc" opacity="0.35" />

          {/* Mini Goal with Net Mesh */}
          <rect x="28" y="74" width="48" height="24" fill="#ffffff" opacity="0.06" />
          <rect x="28" y="74" width="48" height="2" fill="#f8fafc" />
          <rect x="28" y="74" width="2" height="24" fill="#f8fafc" />
          <rect x="74" y="74" width="2" height="24" fill="#f8fafc" />
          {[36, 44, 52, 60, 68].map((nx) => (
            <rect key={`tpnx-${nx}`} x={nx} y="76" width="1" height="22" fill="#e2e8f0" opacity="0.22" />
          ))}

          {/* Cones, Ball & Tactics Board */}
          {[104, 244, 276].map((cx, i) => (
            <g key={`tpcn-${cx}`}>
              <rect x={cx} y={108 + (i % 2) * 6} width="7" height="2" fill="#c2410c" />
              <rect x={cx + 2} y={104 + (i % 2) * 6} width="3" height="4" fill="#f97316" />
            </g>
          ))}
          <rect x="128" y="106" width="6" height="6" fill="#ffffff" />
          <rect x="130" y="108" width="2" height="2" fill="#0f172a" />

          <rect x="302" y="74" width="36" height="26" fill="#334155" />
          <rect x="304" y="76" width="32" height="22" fill="#14532d" />
          <rect x="310" y="83" width="4" height="4" fill="#facc15" />
          <rect x="322" y="89" width="4" height="4" fill="#38bdf8" />
          <rect x="312" y="100" width="3" height="16" fill="#64748b" />
          <rect x="325" y="100" width="3" height="16" fill="#64748b" />
        </svg>
      );

    case 'celebration_locker':
    default:
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Warm Festive Championship Locker Room */}
          <rect x="0" y="0" width="360" height="112" fill="#181c2b" />
          <rect x="0" y="0" width="360" height="14" fill="#0d101c" />
          <BayerDitherBand x={0} y={14} width={360} height={18} fill="#121624" density={1} />
          {/* Golden Celebratory Spotlight Cones */}
          {[54, 156, 258].map((lx) => (
            <g key={`cel-sp-${lx}`}>
              <rect x={lx} y="5" width="48" height="4" fill="#fde68a" opacity="0.9" />
              <g shapeRendering="auto">
                <polygon points={`${lx},9 ${lx + 48},9 ${lx + 76},144 ${lx - 28},144`} fill="#facc15" opacity="0.09" />
              </g>
            </g>
          ))}
          {/* Left & Right Festive Cubby Lockers with Hanging Kits */}
          {[14, 58, 264, 308].map((lx, idx) => (
            <g key={`cel-lk360-${idx}`}>
              <rect x={lx} y="22" width="38" height="86" fill="#232c40" />
              <rect x={lx + 2} y="24" width="34" height="82" fill="#0f1522" />
              <rect x={lx + 2} y="24" width="34" height="8" fill={primary} />
              <rect x={lx + 10} y="40" width="18" height="22" fill="#070b12" />
              <rect x={lx + 11} y="41" width="16" height="20" fill={primary} />
              <rect x={lx + 15} y="45" width="8" height="12" fill={secondary} />
              <rect x={lx} y="96" width="38" height="9" fill="#78350f" />
              <rect x={lx} y="96" width="38" height="2" fill="#d97706" />
            </g>
          ))}
          {/* Center Golden Victory Banner Board + Champagne Bottles */}
          <rect x="114" y="26" width="132" height="58" fill="#090d13" />
          <rect x="116" y="28" width="128" height="54" fill="#10182a" />
          <rect x="116" y="28" width="128" height="4" fill="#facc15" />
          <rect x="116" y="78" width="128" height="4" fill="#facc15" />
          <rect x="136" y="42" width="88" height="8" fill={primary} />
          <rect x="150" y="54" width="60" height="5" fill="#fde047" />
          <rect x="166" y="64" width="28" height="4" fill="#34d399" />
          {/* Champagne Spray & Dense Confetti */}
          {Array.from({ length: 34 }, (_, i) => (
            <rect
              key={`conf360-${i}`}
              x={14 + ((i * 23) % 332)}
              y={16 + ((i * 19) % 86)}
              width={i % 3 === 0 ? 3 : 2}
              height="2"
              fill={i % 4 === 0 ? '#facc15' : i % 4 === 1 ? '#34d399' : i % 4 === 2 ? '#38bdf8' : '#f472b6'}
              opacity="0.92"
            />
          ))}
          {/* Glossy Slate Floor */}
          <rect x="0" y="108" width="360" height="36" fill="#0d111e" />
          <rect x="0" y="108" width="360" height="2" fill="#facc15" opacity="0.45" />
        </svg>
      );

    case 'tv_broadcast_studio':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Sleek Dark Broadcast Wall + Bayer Gradient */}
          <rect x="0" y="0" width="360" height="114" fill="#080f1d" />
          <rect x="0" y="0" width="360" height="14" fill="#050912" />
          <BayerDitherBand x={0} y={14} width={360} height={18} fill="#0b1528" density={1} />
          {/* Overhead Studio LED Light Truss */}
          {[32, 152, 276].map((lx, i) => (
            <rect key={`tvl-${lx}`} x={lx} y="5" width="52" height="4" fill={i === 1 ? '#f8fafc' : '#22d3ee'} opacity="0.88" />
          ))}
          {/* Vertical Cyan & Club Accent Neon Pillars */}
          <rect x="18" y="18" width="4" height="96" fill="#06b6d4" opacity="0.75" />
          <rect x="338" y="18" width="4" height="96" fill="#06b6d4" opacity="0.75" />
          <rect x="30" y="22" width="2" height="92" fill={primary} opacity="0.85" />
          <rect x="328" y="22" width="2" height="92" fill={primary} opacity="0.85" />
          {/* Giant Panoramic Studio LED Analysis Wall */}
          <rect x="46" y="20" width="268" height="84" fill="#090d13" />
          <rect x="48" y="22" width="264" height="80" fill="#0e1b30" />
          <rect x="48" y="22" width="264" height="2" fill="#38bdf8" />
          <rect x="48" y="100" width="264" height="2" fill="#38bdf8" opacity="0.65" />
          {/* Left Panel: Live Tactical Pitch Formation Screen */}
          <rect x="58" y="30" width="108" height="62" fill="#0e3c26" />
          <rect x="111" y="30" width="2" height="62" fill="#dcfce7" opacity="0.45" />
          <rect x="58" y="47" width="14" height="28" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.42" />
          <rect x="152" y="47" width="14" height="28" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.42" />
          {[
            [74, 42, '#38bdf8'], [74, 72, '#38bdf8'], [96, 58, '#38bdf8'],
            [122, 40, '#facc15'], [122, 74, '#facc15'], [140, 58, '#fb7185'],
          ].map(([px, py, pc], idx) => (
            <rect key={`tvp-${idx}`} x={px as number} y={py as number} width="5" height="5" fill={pc as string} />
          ))}
          {/* Right Panel: Telemetry xG & Possession Bars */}
          <rect x="188" y="30" width="114" height="62" fill="#0a1324" />
          <rect x="196" y="36" width="34" height="4" fill="#22d3ee" opacity="0.85" />
          <rect x="266" y="35" width="28" height="7" fill="#dc2626" />
          <rect x="270" y="37" width="20" height="3" fill="#ffffff" />
          <rect x="196" y="48" width="66" height="5" fill={primary} />
          <rect x="196" y="58" width="48" height="5" fill="#38bdf8" />
          <rect x="196" y="68" width="84" height="5" fill="#f59e0b" />
          <rect x="196" y="78" width="58" height="5" fill="#34d399" />
          {/* Glossy Broadcast Studio Floor */}
          <rect x="0" y="114" width="360" height="30" fill="#050a14" />
          <rect x="46" y="114" width="268" height="2" fill="#22d3ee" opacity="0.35" />
        </svg>
      );

    case 'press_rainy_pitch':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Stormy Overcast Matchnight Sky with Bayer Dithering */}
          <rect x="0" y="0" width="360" height="26" fill="#070e1b" />
          <rect x="0" y="26" width="360" height="28" fill="#101c30" />
          <BayerDitherBand x={0} y={24} width={360} height={8} fill="#101c30" density={2} />
          {/* Misty Floodlight Towers & Rain Halos */}
          {[26, 310].map((fx) => (
            <g key={`prp-fl-${fx}`}>
              <rect x={fx + 10} y="16" width="4" height="34" fill="#1e293b" />
              <rect x={fx} y="8" width="24" height="8" fill="#090d13" />
              <rect x={fx + 2} y="10" width="20" height="4" fill="#cbd5e1" opacity="0.85" />
              <g shapeRendering="auto">
                <polygon points={`${fx},16 ${fx + 24},16 ${fx + 84},136 ${fx - 56},136`} fill="#94a3b8" opacity="0.09" />
              </g>
            </g>
          ))}
          {/* Wet Dark Stands & Rain-Slicked LED Hoarding */}
          <rect x="0" y="48" width="360" height="36" fill="#0f1726" />
          <rect x="0" y="64" width="360" height="1" fill="#25344d" />
          {Array.from({ length: 48 }, (_, i) => (
            <rect
              key={`prps-${i}`}
              x={10 + ((i * 19) % 340)}
              y={52 + (i % 5) * 6}
              width="8"
              height="3"
              fill={i % 3 === 0 ? primary : '#27344a'}
              opacity="0.58"
            />
          ))}
          <rect x="0" y="84" width="360" height="12" fill="#090d13" />
          <rect x="0" y="86" width="360" height="8" fill={primary} opacity="0.78" />
          {[28, 128, 248].map((lx) => (
            <rect key={`prpl-${lx}`} x={lx} y="89" width="64" height="2" fill={secondary} opacity="0.82" />
          ))}
          {/* Rain-Soaked Emerald Pitch with Puddle Sheen */}
          <rect x="0" y="96" width="360" height="48" fill="#0c3a22" />
          <rect x="0" y="102" width="360" height="2" fill="#e2e8f0" opacity="0.6" />
          <rect x="34" y="114" width="48" height="4" fill="#bae6fd" opacity="0.2" />
          <rect x="256" y="120" width="58" height="4" fill="#bae6fd" opacity="0.2" />
          {/* Crisp 1px Diagonal Rain Streaks */}
          {Array.from({ length: 34 }, (_, i) => {
            const rx = 10 + ((i * 11) % 344);
            const ry = 6 + ((i * 23) % 124);
            return (
              <g key={`prprn-${i}`}>
                <rect x={rx} y={ry} width="1" height="5" fill="#bae6fd" opacity="0.55" />
                <rect x={rx - 1} y={ry + 5} width="1" height="5" fill="#7dd3fc" opacity="0.4" />
              </g>
            );
          })}
        </svg>
      );

    case 'team_bus_away':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Team Coach Interior Ceiling & Overhead Luggage Racks */}
          <rect x="0" y="0" width="360" height="144" fill="#0b111e" />
          <rect x="0" y="0" width="360" height="22" fill="#151f33" />
          <BayerDitherBand x={0} y={22} width={360} height={10} fill="#101829" density={1} />
          <rect x="26" y="14" width="96" height="4" fill="#818cf8" opacity="0.72" />
          <rect x="238" y="14" width="96" height="4" fill="#818cf8" opacity="0.72" />
          <rect x="142" y="6" width="76" height="10" fill="#070b13" />
          <rect x="150" y="9" width="60" height="4" fill={primary} />
          {/* Panoramic Tinted Night Highway Windows */}
          {[14, 224].map((wx, side) => (
            <g key={`busw-${wx}`}>
              <rect x={wx} y="28" width="122" height="54" fill="#060c1a" />
              <rect x={wx} y="28" width="122" height="2" fill="#334155" />
              {[8, 30, 56, 82, 102].map((bx, i) => (
                <g key={`bc-${side}-${bx}`}>
                  <rect x={wx + bx} y={40 + (i % 3) * 8} width="16" height={42 - (i % 3) * 8} fill="#14234a" />
                  <rect x={wx + bx + 4} y={48 + (i % 2) * 8} width="4" height="4" fill="#fde047" opacity="0.82" />
                </g>
              ))}
              {/* Passing Highway Light Streaks */}
              <rect x={wx + 12} y="72" width="34" height="2" fill="#fbbf24" opacity="0.7" />
              <rect x={wx + 66} y="75" width="42" height="2" fill={side === 0 ? '#f87171' : '#38bdf8'} opacity="0.65" />
            </g>
          ))}
          {/* Club-Trimmed Leather Bus Seats */}
          {[18, 66, 250, 298].map((sx) => (
            <g key={`bseat-${sx}`}>
              <rect x={sx} y="72" width="40" height="52" fill="#1e293b" />
              <rect x={sx + 4} y="76" width="32" height="14" fill={primary} />
              <rect x={sx + 12} y="81" width="16" height="4" fill={secondary} />
              <rect x={sx + 2} y="94" width="36" height="26" fill="#0f172a" />
            </g>
          ))}
          {/* Center Aisle Perspective */}
          <g shapeRendering="auto">
            <polygon points="142,76 218,76 248,144 112,144" fill="#0f1625" />
          </g>
          <rect x="176" y="84" width="8" height="60" fill={primary} opacity="0.28" />
        </svg>
      );

    case 'video_analysis_room':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Dim Theater Tactical Analysis Suite */}
          <rect x="0" y="0" width="360" height="144" fill="#080913" />
          <BayerDitherBand x={0} y={0} width={360} height={18} fill="#0e1021" density={1} />
          {/* Ceiling Projector + Volumetric Violet Beam */}
          <rect x="166" y="4" width="28" height="9" fill="#334155" />
          <rect x="175" y="11" width="10" height="3" fill="#a78bfa" />
          <g shapeRendering="auto">
            <polygon points="172,14 188,14 304,104 56,104" fill="#8b5cf6" opacity="0.08" />
          </g>
          {/* Giant Wall Projector Screen */}
          <rect x="44" y="18" width="272" height="84" fill="#090d13" />
          <rect x="46" y="20" width="268" height="80" fill="#111827" />
          <rect x="46" y="20" width="268" height="2" fill="#a78bfa" />
          <rect x="46" y="98" width="268" height="2" fill="#a78bfa" opacity="0.6" />
          {/* Projected Pitch Frame + Pressing Heatmap + Vectors */}
          <rect x="54" y="26" width="252" height="64" fill="#0e3823" />
          <rect x="179" y="26" width="2" height="64" fill="#dcfce7" opacity="0.48" />
          <rect x="54" y="42" width="24" height="32" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.45" />
          <rect x="282" y="42" width="24" height="32" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.45" />
          <rect x="104" y="34" width="52" height="22" fill="#ef4444" opacity="0.28" />
          <rect x="206" y="54" width="56" height="24" fill="#38bdf8" opacity="0.26" />
          {[
            [86, 56, '#facc15'], [126, 42, '#fb7185'], [224, 62, '#38bdf8'], [262, 42, '#34d399'],
          ].map(([vx, vy, vc], i) => (
            <rect key={`vidm-${i}`} x={vx as number} y={vy as number} width="6" height="6" fill={vc as string} />
          ))}
          {/* Video Timeline Scrubber */}
          <rect x="64" y="92" width="232" height="4" fill="#0f172a" />
          <rect x="64" y="92" width="144" height="4" fill="#a78bfa" />
          <rect x="206" y="90" width="4" height="8" fill="#ffffff" />
          {/* Tiered Briefing Seats */}
          <rect x="0" y="112" width="360" height="32" fill="#0c0e1a" />
          {[28, 72, 252, 296].map((vx) => (
            <rect key={`vseat360-${vx}`} x={vx} y="108" width="34" height="18" fill="#1e1b4b" />
          ))}
        </svg>
      );

    // ═══════════════════════════════════════════════════════════════════════════
    // v11.8.4 (1-B-2): 8 Brand-New High-Density 360×144 Press / Locker / Club Scenes
    // ═══════════════════════════════════════════════════════════════════════════

    case 'press_hostile_away':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Cold Hostile Concrete Away Mixed Zone Corridor */}
          <rect x="0" y="0" width="360" height="110" fill="#151319" />
          <rect x="0" y="0" width="360" height="16" fill="#0b090e" />
          <BayerDitherBand x={0} y={16} width={360} height={22} fill="#1d141c" density={2} />
          {/* Harsh Flickering Overhead Fluorescent Tube */}
          <rect x="116" y="6" width="128" height="4" fill="#fda4af" opacity="0.8" />
          <g shapeRendering="auto">
            <polygon points="116,10 244,10 288,144 72,144" fill="#f43f5e" opacity="0.065" />
          </g>
          {/* Hostile Rival Home Banners Behind Steel Mesh Barrier */}
          <rect x="16" y="24" width="94" height="68" fill="#231218" />
          <rect x="250" y="24" width="94" height="68" fill="#231218" />
          <rect x="16" y="34" width="94" height="10" fill="#be123c" opacity="0.82" />
          <rect x="250" y="34" width="94" height="10" fill="#be123c" opacity="0.82" />
          {/* Steel Chain-Link Security Fence Columns */}
          {[28, 44, 60, 76, 92, 262, 278, 294, 310, 326].map((fx) => (
            <rect key={`haf-${fx}`} x={fx} y="24" width="1" height="68" fill="#475569" opacity="0.45" />
          ))}
          {[38, 54, 70, 86].map((fy) => (
            <g key={`hafy-${fy}`}>
              <rect x="16" y={fy} width="94" height="1" fill="#475569" opacity="0.4" />
              <rect x="250" y={fy} width="94" height="1" fill="#475569" opacity="0.4" />
            </g>
          ))}
          {/* Center Away Press Backdrop with Rival Red Warning Band */}
          <rect x="122" y="24" width="116" height="78" fill="#0d0b11" />
          <rect x="124" y="26" width="112" height="6" fill="#e11d48" />
          {[134, 170, 206].map((bx) => (
            <g key={`hab-${bx}`}>
              <rect x={bx} y="42" width="24" height="8" fill="#1e1b26" />
              <rect x={bx} y="58" width="24" height="8" fill="#1e1b26" />
              <rect x={bx} y="74" width="24" height="8" fill="#1e1b26" />
            </g>
          ))}
          {/* Wet Concrete Mixed Zone Floor */}
          <rect x="0" y="108" width="360" height="36" fill="#0d0c12" />
          <rect x="0" y="108" width="360" height="2" fill="#e11d48" opacity="0.4" />
        </svg>
      );

    case 'locker_prematch_tactics':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Pre-Match Tactical Huddle Room */}
          <rect x="0" y="0" width="360" height="112" fill="#0d1624" />
          <rect x="0" y="0" width="360" height="16" fill="#070c16" />
          <BayerDitherBand x={0} y={16} width={360} height={16} fill="#111e30" density={1} />
          {/* Kickoff Countdown LED Bar Overhead */}
          <rect x="130" y="4" width="100" height="9" fill="#090d13" />
          <rect x="132" y="6" width="96" height="5" fill="#10b981" opacity="0.28" />
          {[140, 152, 164, 176, 188, 200, 212].map((bx, i) => (
            <rect key={`kcb-${bx}`} x={bx} y="7" width="8" height="3" fill={i < 5 ? '#34d399' : '#facc15'} />
          ))}
          {/* Oversized Illuminated Tactical Pitch Board Centered Behind Manager */}
          <rect x="92" y="22" width="176" height="78" fill="#090d13" />
          <rect x="94" y="24" width="172" height="74" fill="#334155" />
          <rect x="98" y="28" width="164" height="66" fill="#0d3d24" />
          <rect x="179" y="28" width="2" height="66" fill="#86efac" opacity="0.45" />
          <rect x="98" y="45" width="18" height="32" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.45" />
          <rect x="244" y="45" width="18" height="32" fill="none" stroke="#86efac" strokeWidth="1" opacity="0.45" />
          {/* Attacking Arrow Lines & Formation Magnets */}
          <rect x="136" y="42" width="66" height="2" fill="#fde047" opacity="0.85" />
          <rect x="136" y="76" width="76" height="2" fill="#38bdf8" opacity="0.85" />
          {[
            [114, 59, '#facc15'], [134, 40, primary], [134, 74, primary],
            [164, 58, primary], [204, 40, '#f43f5e'], [214, 74, '#f43f5e'],
          ].map(([mx, my, mc], i) => (
            <rect key={`pmm-${i}`} x={mx as number} y={my as number} width="5" height="5" fill={mc as string} />
          ))}
          {/* Flanking Matchday Ready Jerseys + Captain Armband */}
          {[20, 290].map((jx) => (
            <g key={`pmj-${jx}`}>
              <rect x={jx} y="24" width="50" height="84" fill="#182336" />
              <rect x={jx + 4} y="28" width="42" height="76" fill="#0c121f" />
              <rect x={jx + 14} y="40" width="22" height="26" fill={primary} />
              <rect x={jx + 18} y="45" width="14" height="14" fill={secondary} />
              <rect x={jx + 34} y="47" width="4" height="5" fill="#facc15" />
              <rect x={jx} y="96" width="50" height="8" fill="#78350f" />
            </g>
          ))}
          <rect x="0" y="110" width="360" height="34" fill="#090f1a" />
          <rect x="0" y="110" width="360" height="2" fill="#34d399" opacity="0.45" />
        </svg>
      );

    case 'team_charter_lounge':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Private European Away Charter Terminal Lounge */}
          <rect x="0" y="0" width="360" height="114" fill="#101829" />
          <rect x="0" y="0" width="360" height="14" fill="#080d18" />
          {/* Panoramic Airport Terminal Window Overlooking Twilight Tarmac */}
          <rect x="20" y="18" width="320" height="74" fill="#0a1630" />
          <rect x="20" y="18" width="320" height="24" fill="#0d1b3d" />
          <rect x="20" y="42" width="320" height="20" fill="#1e2b4d" />
          <BayerDitherBand x={20} y={40} width={320} height={6} fill="#1e2b4d" density={2} />
          {/* Tarmac Runway + Blue Taxiway Edge Lights */}
          <rect x="20" y="62" width="320" height="30" fill="#111827" />
          {[36, 76, 116, 156, 196, 236, 276, 316].map((rx) => (
            <rect key={`rwl-${rx}`} x={rx} y="78" width="6" height="2" fill="#38bdf8" opacity="0.8" />
          ))}
          {/* Club-Livery Private Charter Jet Silhouette on Tarmac */}
          <rect x="210" y="54" width="96" height="12" fill="#e2e8f0" />
          <rect x="214" y="59" width="88" height="3" fill={primary} />
          <rect x="284" y="38" width="16" height="18" fill={primary} />
          <rect x="288" y="42" width="8" height="8" fill={secondary} />
          <rect x="226" y="56" width="44" height="2" fill="#0f172a" />
          {/* Terminal Structural Window Mullions */}
          {[126, 234].map((mx) => (
            <rect key={`tm-${mx}`} x={mx} y="18" width="4" height="74" fill="#1e293b" />
          ))}
          {/* Flight Departure Board on Left Pillar */}
          <rect x="30" y="26" width="64" height="32" fill="#070b14" />
          <rect x="30" y="26" width="64" height="3" fill="#6366f1" />
          <rect x="36" y="34" width="34" height="3" fill="#fde047" />
          <rect x="36" y="41" width="48" height="2" fill="#38bdf8" />
          <rect x="36" y="47" width="40" height="2" fill="#34d399" />
          {/* Plush Executive Lounge Carpet & Seats */}
          <rect x="0" y="106" width="360" height="38" fill="#0c1220" />
          <rect x="24" y="94" width="46" height="16" fill="#1e293b" />
          <rect x="290" y="94" width="46" height="16" fill="#1e293b" />
          <rect x="0" y="106" width="360" height="2" fill={primary} opacity="0.5" />
        </svg>
      );

    case 'club_trophy_corridor':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Vaulted Dark-Oak Club Museum & Trophy Hallway */}
          <rect x="0" y="0" width="360" height="110" fill="#16110e" />
          <rect x="0" y="0" width="360" height="14" fill="#0b0807" />
          <BayerDitherBand x={0} y={14} width={360} height={18} fill="#110d0b" density={1} />
          {/* Perspective Recessed Museum Arches */}
          {[32, 92, 232, 292].map((ax, i) => (
            <g key={`tc-ar-${ax}`}>
              <rect x={ax} y="20" width="36" height="84" fill="#231a14" />
              <rect x={ax + 3} y="24" width="30" height="76" fill="#0d0a08" />
              <rect x={ax + 3} y="24" width="30" height="2" fill="#facc15" opacity="0.65" />
              {/* Glowing Trophy Plinth inside Glass Case */}
              <rect x={ax + 12} y="44" width="12" height="18" fill={i % 2 === 0 ? '#facc15' : '#e2e8f0'} />
              <rect x={ax + 14} y="46" width="4" height="12" fill="#ffffff" opacity="0.7" />
              <rect x={ax + 9} y="62" width="18" height="36" fill="#1f1712" />
              <rect x={ax + 9} y="62" width="18" height="2" fill="#d97706" />
            </g>
          ))}
          {/* Center Club Crest Honor Plaque */}
          <rect x="144" y="22" width="72" height="76" fill="#231a14" />
          <rect x="148" y="26" width="64" height="68" fill="#100d0b" />
          <rect x="148" y="26" width="64" height="3" fill="#facc15" />
          <rect x="166" y="40" width="28" height="34" fill={primary} />
          <rect x="172" y="46" width="16" height="20" fill={secondary} />
          {/* Plush Crimson Honor Carpet Runner */}
          <rect x="0" y="108" width="360" height="36" fill="#120d0b" />
          <g shapeRendering="auto">
            <polygon points="124,108 236,108 278,144 82,144" fill="#7f1d1d" />
          </g>
          <rect x="124" y="108" width="112" height="2" fill="#facc15" opacity="0.8" />
        </svg>
      );

    case 'fan_open_training':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Bright Daytime Azure Sky with Bayer Dither & Crisp Clouds */}
          <rect x="0" y="0" width="360" height="18" fill="#164e7a" />
          <rect x="0" y="18" width="360" height="18" fill="#1e6b9e" />
          <rect x="0" y="36" width="360" height="14" fill="#2b86bc" />
          <BayerDitherBand x={0} y={16} width={360} height={6} fill="#1e6b9e" density={2} />
          <BayerDitherBand x={0} y={34} width={360} height={6} fill="#2b86bc" density={2} />
          <rect x="38" y="10" width="46" height="6" fill="#f0f9ff" opacity="0.7" />
          <rect x="48" y="6" width="24" height="4" fill="#ffffff" opacity="0.7" />
          <rect x="252" y="14" width="54" height="6" fill="#f0f9ff" opacity="0.65" />
          {/* Packed Daytime Family Stand Waving Club Scarves */}
          <rect x="0" y="48" width="360" height="3" fill="#e2e8f0" />
          <rect x="0" y="51" width="360" height="27" fill="#162235" />
          {Array.from({ length: 82 }, (_, i) => (
            <rect
              key={`fotc-${i}`}
              x={8 + ((i * 13) % 344)}
              y={54 + (i % 5) * 4}
              width="3"
              height="2"
              fill={i % 3 === 0 ? primary : i % 3 === 1 ? secondary : '#fde047'}
              opacity="0.88"
            />
          ))}
          {/* Autograph Fencing & Club Welcome Banner along Touchline */}
          <rect x="0" y="78" width="360" height="10" fill="#0f172a" />
          <rect x="0" y="80" width="360" height="6" fill={primary} />
          {[24, 96, 168, 240, 312].map((fx) => (
            <rect key={`fotb-${fx}`} x={fx} y="82" width="36" height="2" fill={secondary} />
          ))}
          {/* Sunlit Mowed Pitch with Training Mannequins & Flags */}
          <rect x="0" y="88" width="360" height="56" fill="#15803d" />
          {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((gx) => (
            <rect key={`fotg-${gx}`} x={gx} y="88" width="20" height="56" fill="#16a34a" opacity="0.55" />
          ))}
          <rect x="0" y="94" width="360" height="2" fill="#ffffff" opacity="0.7" />
          {[62, 294].map((mx) => (
            <g key={`manq-${mx}`}>
              <rect x={mx} y="92" width="2" height="24" fill="#f8fafc" />
              <rect x={mx + 2} y="92" width="12" height="7" fill={primary} />
            </g>
          ))}
        </svg>
      );

    // ═══════════════════════════════════════════════════════════════════════════
    // v11.4.0: 8 High-Density Native 360×144 1px Pixel-Art Commercial Scenes
    // (crispEdges · Bayer ordered dithering · zero fractional scaling · club colors)
    // ═══════════════════════════════════════════════════════════════════════════

    case 'commercial_sponsor_wall':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Press ceremony backdrop */}
          <rect x="0" y="0" width="360" height="144" fill="#0a101d" />
          <rect x="0" y="0" width="360" height="20" fill="#060a14" />
          {/* Overhead light rig */}
          {[42, 118, 180, 242, 318].map((lx) => (
            <g key={`sw-l-${lx}`}>
              <rect x={lx - 10} y="4" width="20" height="4" fill="#e0f2fe" />
              <rect x={lx - 8} y="5" width="16" height="2" fill="#ffffff" />
              <polygon
                points={`${lx - 8},8 ${lx + 8},8 ${lx + 28},144 ${lx - 28},144`}
                fill="#38bdf8"
                opacity="0.06"
              />
            </g>
          ))}
          {/* Giant Branded Step-and-Repeat Sponsor Wall */}
          <rect x="18" y="20" width="324" height="96" fill="#121d30" />
          <BayerDitherBand x={18} y={20} width={324} height={12} fill="#0c1524" density={2} />
          <rect x="18" y="20" width="324" height="5" fill={primary} />
          <rect x="18" y="25" width="324" height="2" fill={secondary} />
          <rect x="18" y="112" width="324" height="4" fill={primary} />
          {/* Repeating 1px outlined sponsor logo tiles */}
          {[32, 88, 144, 200, 256, 308].map((tx, colIdx) => (
            <g key={`tile-${tx}`}>
              {[34, 58, 82].map((ty, rowIdx) => {
                const ox = rowIdx % 2 === 1 ? -12 : 0;
                const xPos = tx + ox;
                if (xPos < 22 || xPos + 40 > 338) return null;
                return (
                  <g key={`t-${colIdx}-${rowIdx}`}>
                    <rect x={xPos} y={ty} width="40" height="15" fill="#0b1322" />
                    <rect x={xPos + 1} y={ty + 1} width="38" height="13" fill="#182740" />
                    <rect
                      x={xPos + 4}
                      y={ty + 5}
                      width="10"
                      height="5"
                      fill={(colIdx + rowIdx) % 2 === 0 ? primary : '#f59e0b'}
                    />
                    <rect x={xPos + 17} y={ty + 5} width="18" height="2" fill="#e2e8f0" opacity="0.8" />
                    <rect x={xPos + 17} y={ty + 9} width="12" height="2" fill={secondary} opacity="0.6" />
                  </g>
                );
              })}
            </g>
          ))}
          {/* Side velvet stanchions & cameras */}
          <rect x="0" y="20" width="18" height="124" fill="#090e18" />
          <rect x="342" y="20" width="18" height="124" fill="#090e18" />
          {/* Crisp 1px Cross Camera Flashes */}
          {[
            [44, 46, '#ffffff'],
            [316, 42, '#e0f2fe'],
            [74, 78, '#fef08a'],
            [288, 72, '#ffffff'],
          ].map(([fx, fy, col], i) => (
            <g key={`fl-${i}`}>
              <rect x={(fx as number) - 1} y={(fy as number) - 1} width="3" height="3" fill={col as string} />
              <rect x={(fx as number) - 7} y={fy as number} width="15" height="1" fill={col as string} opacity="0.7" />
              <rect x={fx as number} y={(fy as number) - 7} width="1" height="15" fill={col as string} opacity="0.7" />
            </g>
          ))}
          {/* Red carpet floor */}
          <rect x="0" y="116" width="360" height="28" fill="#141a28" />
          <rect x="44" y="116" width="272" height="28" fill="#450a0a" opacity="0.65" />
          <rect x="44" y="116" width="272" height="2" fill="#facc15" opacity="0.75" />
        </svg>
      );

    case 'commercial_stadium_vip':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Night Stadium Sky + Bayer Dithering */}
          <rect x="0" y="0" width="360" height="56" fill="#060c1a" />
          <BayerDitherBand y={16} height={16} fill="#0c1830" density={1} />
          <BayerDitherBand y={32} height={18} fill="#122444" density={2} />
          {/* Twin Stadium Floodlight Towers */}
          {[32, 304].map((fx) => (
            <g key={`vip-fl-${fx}`}>
              <rect x={fx} y="10" width="24" height="12" fill="#cbd5e1" />
              <rect x={fx + 2} y="12" width="20" height="8" fill="#ffffff" />
              <rect x={fx + 10} y="22" width="4" height="26" fill="#334155" />
              <polygon
                points={`${fx},22 ${fx + 24},22 ${fx + 62},120 ${fx - 38},120`}
                fill="#bae6fd"
                opacity="0.08"
              />
            </g>
          ))}
          {/* Giant Stadium Roof + Illuminated LED Naming Board */}
          <rect x="64" y="18" width="232" height="24" fill="#0f172a" />
          <rect x="66" y="20" width="228" height="20" fill="#1e293b" />
          <rect x="70" y="23" width="220" height="14" fill={primary} />
          <rect x="70" y="23" width="220" height="2" fill={secondary} />
          <rect x="92" y="28" width="54" height="4" fill="#ffffff" opacity="0.9" />
          <rect x="156" y="28" width="48" height="4" fill="#facc15" />
          <rect x="214" y="28" width="54" height="4" fill="#ffffff" opacity="0.9" />
          {/* Packed 2-Tier Stadium Stands with Micro Crowd Pixels */}
          <rect x="0" y="46" width="360" height="46" fill="#111a2c" />
          <rect x="0" y="68" width="360" height="3" fill={primary} opacity="0.85" />
          <rect x="0" y="71" width="360" height="1" fill="#facc15" opacity="0.7" />
          {Array.from({ length: 44 }).map((_, i) => {
            const cx = 6 + i * 8;
            const c1 = i % 3 === 0 ? primary : i % 2 === 0 ? secondary : '#94a3b8';
            const c2 = i % 4 === 0 ? '#facc15' : i % 2 === 0 ? primary : '#cbd5e1';
            return (
              <g key={`vc-${i}`}>
                <rect x={cx} y={50 + (i % 3) * 5} width="4" height="3" fill={c1} opacity="0.8" />
                <rect x={cx + 2} y={75 + ((i + 1) % 3) * 4} width="4" height="3" fill={c2} opacity="0.75" />
              </g>
            );
          })}
          {/* Pitch visible below stands */}
          <rect x="0" y="92" width="360" height="26" fill="#14532d" />
          <rect x="0" y="96" width="360" height="6" fill="#166534" />
          <rect x="0" y="100" width="360" height="1" fill="#f8fafc" opacity="0.65" />
          {/* VIP Skybox Framing Pillars & Glass Balcony */}
          <rect x="0" y="0" width="16" height="144" fill="#181412" />
          <rect x="344" y="0" width="16" height="144" fill="#181412" />
          <rect x="16" y="0" width="2" height="144" fill="#b45309" />
          <rect x="342" y="0" width="2" height="144" fill="#b45309" />
          {/* Balcony Glass Rail & Lounge Floor */}
          <rect x="16" y="106" width="328" height="3" fill="#d97706" />
          <rect x="16" y="109" width="328" height="14" fill="#38bdf8" opacity="0.12" />
          <rect x="0" y="120" width="360" height="24" fill="#141110" />
          <rect x="0" y="120" width="360" height="2" fill="#78350f" />
        </svg>
      );

    case 'commercial_megastore':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Flagship Club Megastore Interior */}
          <rect x="0" y="0" width="360" height="116" fill="#111827" />
          <rect x="0" y="0" width="360" height="18" fill="#090d16" />
          <BayerDitherBand y={18} height={10} fill="#182234" density={2} />
          {/* Ceiling Track Spotlights */}
          {[54, 126, 234, 306].map((sx) => (
            <g key={`ms-l-${sx}`}>
              <rect x={sx - 6} y="6" width="12" height="4" fill="#fde68a" />
              <polygon
                points={`${sx - 4},10 ${sx + 4},10 ${sx + 26},116 ${sx - 26},116`}
                fill="#fef08a"
                opacity="0.07"
              />
            </g>
          ))}
          {/* Top Club Store Header Strip */}
          <rect x="116" y="14" width="128" height="18" fill="#0b1220" />
          <rect x="116" y="14" width="128" height="3" fill={primary} />
          <rect x="116" y="29" width="128" height="2" fill={secondary} />
          <rect x="136" y="21" width="88" height="4" fill="#f8fafc" opacity="0.9" />
          {/* Left & Right Illuminated Jersey Display Alcoves (4 Mannequin Kits!) */}
          {[22, 82, 240, 300].map((kx, idx) => (
            <g key={`kit-${kx}`}>
              <rect x={kx} y="24" width="44" height="82" fill="#1a2438" />
              <rect x={kx + 2} y="26" width="40" height="78" fill="#0d1422" />
              <rect x={kx + 2} y="26" width="40" height="4" fill={idx % 2 === 0 ? primary : '#f59e0b'} />
              {/* 1px Outlined Pixel Jersey on Display */}
              <rect x={kx + 11} y="40" width="22" height="30" fill="#0a0d14" />
              <rect x={kx + 7} y="41" width="5" height="11" fill={idx % 2 === 0 ? primary : secondary} />
              <rect x={kx + 32} y="41" width="5" height="11" fill={idx % 2 === 0 ? primary : secondary} />
              <rect x={kx + 12} y="41" width="20" height="28" fill={idx % 2 === 0 ? primary : secondary} />
              {/* Pattern stripe */}
              <rect x={kx + 18} y="41" width="8" height="28" fill={idx % 2 === 0 ? secondary : primary} opacity="0.85" />
              {/* Price/Edition plaque */}
              <rect x={kx + 10} y="78" width="24" height="6" fill="#1e293b" />
              <rect x={kx + 13} y="80" width="18" height="2" fill="#facc15" />
              {/* Folded scarves on lower shelf */}
              <rect x={kx + 6} y="92" width="32" height="3" fill="#334155" />
              <rect x={kx + 8} y="88" width="12" height="4" fill={primary} />
              <rect x={kx + 22} y="88" width="12" height="4" fill={secondary} />
            </g>
          ))}
          {/* Center Retro Heritage Showcase Wall */}
          <rect x="138" y="38" width="84" height="68" fill="#162033" />
          <rect x="140" y="40" width="80" height="64" fill="#0a101c" />
          <rect x="144" y="44" width="72" height="2" fill="#facc15" opacity="0.7" />
          <rect x="164" y="52" width="32" height="34" fill={primary} opacity="0.35" />
          <rect x="172" y="58" width="16" height="22" fill={primary} />
          <rect x="177" y="61" width="6" height="16" fill={secondary} />
          {/* Polished retail floor */}
          <rect x="0" y="114" width="360" height="30" fill="#0b101b" />
          <rect x="0" y="114" width="360" height="2" fill="#334155" />
          <BayerDitherBand y={118} height={14} fill="#131c2e" density={1} />
        </svg>
      );

    case 'commercial_ott_studio':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Dark Documentary / Commercial Film Set */}
          <rect x="0" y="0" width="360" height="114" fill="#0b0d17" />
          <BayerDitherBand y={10} height={24} fill="#14182b" density={2} />
          {/* Overhead Truss & Cinema Softbox Lights */}
          <rect x="0" y="6" width="360" height="4" fill="#1e293b" />
          {[62, 180, 298].map((lx) => (
            <g key={`ott-l-${lx}`}>
              <rect x={lx - 18} y="10" width="36" height="8" fill="#334155" />
              <rect x={lx - 15} y="12" width="30" height="5" fill="#f8fafc" />
              <polygon
                points={`${lx - 15},17 ${lx + 15},17 ${lx + 46},114 ${lx - 46},114`}
                fill="#c4b5fd"
                opacity="0.07"
              />
            </g>
          ))}
          {/* Illuminated Backstage Locker / Interview Backdrop */}
          <rect x="92" y="26" width="176" height="82" fill="#141b2d" />
          <rect x="92" y="26" width="176" height="3" fill={primary} />
          <rect x="92" y="29" width="176" height="1" fill="#a78bfa" />
          {/* Glowing Neon Club Bars */}
          <rect x="104" y="38" width="4" height="60" fill={primary} />
          <rect x="252" y="38" width="4" height="60" fill={primary} />
          <rect x="116" y="42" width="3" height="52" fill="#a78bfa" opacity="0.7" />
          <rect x="241" y="42" width="3" height="52" fill="#a78bfa" opacity="0.7" />
          {/* REC ● LIVE Indicator Monitor on Back Wall */}
          <rect x="150" y="34" width="60" height="14" fill="#090d16" />
          <rect x="156" y="38" width="6" height="6" fill="#ef4444" />
          <rect x="166" y="39" width="36" height="4" fill="#f8fafc" opacity="0.85" />
          {/* Left Cinema Camera Rig on Tripod */}
          <rect x="26" y="54" width="36" height="22" fill="#1e293b" />
          <rect x="28" y="56" width="32" height="18" fill="#0f172a" />
          <rect x="62" y="58" width="12" height="14" fill="#334155" />
          <rect x="74" y="60" width="4" height="10" fill="#38bdf8" opacity="0.8" />
          <rect x="34" y="46" width="18" height="8" fill="#334155" />
          <rect x="52" y="57" width="4" height="4" fill="#ef4444" />
          {/* Tripod legs */}
          <polygon points="42,76 46,76 30,126 26,126" fill="#334155" />
          <polygon points="44,76 48,76 62,126 58,126" fill="#334155" />
          <rect x="43" y="76" width="3" height="48" fill="#475569" />
          {/* Right Boom Mic & Clapboard Prop */}
          <polygon points="274,24 344,12 344,15 274,27" fill="#64748b" />
          <rect x="262" y="21" width="16" height="8" fill="#334155" />
          <rect x="264" y="23" width="12" height="4" fill="#94a3b8" />
          {/* Studio Monitor Stack Right */}
          <rect x="286" y="56" width="52" height="36" fill="#1e293b" />
          <rect x="290" y="60" width="44" height="26" fill="#0f2942" />
          <rect x="294" y="64" width="16" height="16" fill={primary} opacity="0.8" />
          <rect x="314" y="66" width="16" height="3" fill="#38bdf8" />
          <rect x="314" y="72" width="12" height="3" fill="#facc15" />
          <rect x="304" y="92" width="16" height="24" fill="#0f172a" />
          {/* Studio Floor with gaffer cables */}
          <rect x="0" y="114" width="360" height="30" fill="#070910" />
          <rect x="0" y="114" width="360" height="2" fill="#6d28d9" opacity="0.45" />
          <rect x="38" y="124" width="66" height="2" fill="#facc15" opacity="0.5" />
        </svg>
      );

    case 'commercial_finance_desk':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Modern Night Finance / CFO Office */}
          <rect x="0" y="0" width="360" height="114" fill="#0a1220" />
          <BayerDitherBand y={0} height={24} fill="#060b14" density={2} />
          {/* City Skyline Night Window Left & Right */}
          <rect x="14" y="16" width="96" height="82" fill="#070d1c" />
          <rect x="250" y="16" width="96" height="82" fill="#070d1c" />
          {[22, 42, 62, 84, 258, 278, 298, 320].map((bx, idx) => (
            <g key={`sky-${bx}`}>
              <rect
                x={bx}
                y={34 + (idx % 3) * 10}
                width="16"
                height={64 - (idx % 3) * 10}
                fill="#13223f"
              />
              <rect x={bx + 3} y={40 + (idx % 3) * 10} width="3" height="3" fill="#fde047" opacity="0.8" />
              <rect x={bx + 10} y={48 + (idx % 2) * 10} width="3" height="3" fill="#38bdf8" opacity="0.75" />
              <rect x={bx + 3} y={60 + (idx % 2) * 8} width="3" height="3" fill="#fde047" opacity="0.65" />
            </g>
          ))}
          <rect x="14" y="16" width="96" height="2" fill="#334155" />
          <rect x="250" y="16" width="96" height="2" fill="#334155" />
          {/* Center Giant Financial Telemetry & Candlestick Chart Wall */}
          <rect x="118" y="14" width="124" height="86" fill="#0f1b2e" />
          <rect x="120" y="16" width="120" height="82" fill="#08101c" />
          <rect x="120" y="16" width="120" height="3" fill="#22d3ee" />
          {/* Grid lines */}
          {[32, 48, 64, 80].map((gy) => (
            <rect key={`fg-${gy}`} x="124" y={gy} width="112" height="1" fill="#1e293b" />
          ))}
          {/* Pixel Candlestick Financial Bars */}
          {[
            [132, 64, 14, '#34d399'],
            [144, 58, 16, '#34d399'],
            [156, 62, 12, '#fb7185'],
            [168, 50, 18, '#34d399'],
            [180, 44, 20, '#34d399'],
            [192, 48, 14, '#fb7185'],
            [204, 38, 22, '#22d3ee'],
            [216, 32, 24, '#34d399'],
            [228, 28, 20, '#facc15'],
          ].map(([cx, cy, ch, col], i) => (
            <g key={`bar-${i}`}>
              <rect x={(cx as number) + 3} y={(cy as number) - 5} width="1" height={(ch as number) + 10} fill={col as string} opacity="0.7" />
              <rect x={cx as number} y={cy as number} width="7" height={ch as number} fill={col as string} />
            </g>
          ))}
          {/* Club Badge Accent Top-Left of Monitor */}
          <rect x="126" y="22" width="22" height="6" fill={primary} />
          <rect x="152" y="23" width="28" height="4" fill="#94a3b8" opacity="0.6" />
          {/* Floor */}
          <rect x="0" y="112" width="360" height="32" fill="#070d17" />
          <rect x="0" y="112" width="360" height="2" fill="#0e7490" opacity="0.55" />
        </svg>
      );

    case 'commercial_concert_pitch':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Deep Concert Night Sky + Bayer Gradient */}
          <rect x="0" y="0" width="360" height="66" fill="#09061a" />
          <BayerDitherBand y={18} height={18} fill="#180c36" density={1} />
          <BayerDitherBand y={36} height={24} fill="#26104a" density={2} />
          {/* Vibrant Concert Laser Beams */}
          <polygon points="48,14 58,14 148,144 96,144" fill="#ec4899" opacity="0.14" />
          <polygon points="302,14 312,14 264,144 212,144" fill="#38bdf8" opacity="0.14" />
          <polygon points="174,10 186,10 236,144 124,144" fill="#facc15" opacity="0.1" />
          {/* Stadium Bowl & Lightstick Crowd */}
          <rect x="0" y="54" width="360" height="36" fill="#120f24" />
          {Array.from({ length: 44 }).map((_, i) => (
            <g key={`glow-${i}`}>
              <rect
                x={6 + i * 8}
                y={58 + (i % 4) * 7}
                width="2"
                height="2"
                fill={i % 3 === 0 ? '#f472b6' : i % 2 === 0 ? '#38bdf8' : '#fde047'}
              />
            </g>
          ))}
          {/* Giant Center Concert Stage Truss */}
          <rect x="78" y="20" width="204" height="6" fill="#334155" />
          <rect x="78" y="20" width="6" height="84" fill="#334155" />
          <rect x="276" y="20" width="6" height="84" fill="#334155" />
          {/* Stage LED Giant Screen */}
          <rect x="92" y="30" width="176" height="58" fill="#0f0a24" />
          <rect x="94" y="32" width="172" height="54" fill="#1b1140" />
          <rect x="94" y="32" width="172" height="3" fill="#ec4899" />
          <rect x="94" y="83" width="172" height="3" fill="#38bdf8" />
          {/* Pixel Equalizer Bars on Stage Screen */}
          {[104, 118, 132, 146, 160, 174, 188, 202, 216, 230, 244].map((ex, i) => {
            const h = 14 + ((i * 11) % 30);
            return (
              <rect
                key={`eq-${ex}`}
                x={ex}
                y={80 - h}
                width="8"
                height={h}
                fill={i % 3 === 0 ? primary : i % 2 === 0 ? '#ec4899' : '#38bdf8'}
                opacity="0.85"
              />
            );
          })}
          {/* Pitch Floor & Stage Platform */}
          <rect x="0" y="90" width="360" height="54" fill="#0f3d26" />
          <rect x="64" y="96" width="232" height="20" fill="#1e1b2e" />
          <rect x="64" y="96" width="232" height="3" fill="#facc15" />
          <rect x="0" y="116" width="360" height="28" fill="#0a291a" />
          <BayerDitherBand y={116} height={12} fill="#14532d" density={2} />
        </svg>
      );

    case 'commercial_tour_stage':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Global Tour Twilight City Skyline + Bayer Dithering */}
          <rect x="0" y="0" width="360" height="72" fill="#091129" />
          <BayerDitherBand y={18} height={18} fill="#13224a" density={1} />
          <BayerDitherBand y={36} height={24} fill="#1d3266" density={2} />
          {/* Iconic Metropolis Skyline Silhouettes */}
          {[
            [12, 28, 22], [38, 18, 18], [62, 34, 24], [90, 22, 16],
            [254, 20, 20], [278, 32, 22], [304, 16, 18], [326, 26, 24],
          ].map(([bx, by, bw], idx) => (
            <g key={`ts-${idx}`}>
              <rect x={bx} y={by} width={bw} height={90 - by} fill="#0b1530" />
              <rect x={bx + 3} y={by + 6} width="3" height="3" fill="#fde047" opacity="0.85" />
              <rect x={bx + 10} y={by + 12} width="3" height="3" fill="#38bdf8" opacity="0.8" />
              <rect x={bx + 4} y={by + 22} width="3" height="3" fill="#fde047" opacity="0.65" />
            </g>
          ))}
          {/* Center Outdoor Global Fan Festival Stage Arch */}
          <rect x="104" y="18" width="152" height="84" fill="#0f172a" />
          <rect x="104" y="18" width="152" height="6" fill={primary} />
          <rect x="104" y="24" width="152" height="2" fill={secondary} />
          <rect x="110" y="30" width="140" height="66" fill="#132038" />
          {/* Globe & Club Banner Graphic on Tour Stage */}
          <rect x="122" y="38" width="116" height="12" fill={primary} opacity="0.9" />
          <rect x="136" y="42" width="88" height="4" fill={secondary} />
          <rect x="148" y="56" width="64" height="30" fill="#0b1322" />
          <rect x="166" y="61" width="28" height="20" fill="#1d4ed8" opacity="0.7" />
          <rect x="172" y="65" width="16" height="12" fill="#38bdf8" opacity="0.75" />
          {/* Side Festival Flags in Club Colors */}
          <rect x="86" y="28" width="3" height="76" fill="#94a3b8" />
          <rect x="66" y="30" width="20" height="28" fill={primary} />
          <rect x="70" y="36" width="12" height="14" fill={secondary} />
          <rect x="271" y="28" width="3" height="76" fill="#94a3b8" />
          <rect x="274" y="30" width="20" height="28" fill={primary} />
          <rect x="278" y="36" width="12" height="14" fill={secondary} />
          {/* Stage Deck & Cheering Overseas Fans */}
          <rect x="0" y="102" width="360" height="42" fill="#0c1220" />
          <rect x="84" y="102" width="192" height="8" fill={primary} opacity="0.8" />
          <rect x="84" y="110" width="192" height="2" fill="#facc15" />
          {Array.from({ length: 34 }).map((_, i) => (
            <rect
              key={`fan-${i}`}
              x={10 + i * 10}
              y={122 + (i % 3) * 5}
              width="6"
              height="6"
              fill={i % 3 === 0 ? primary : i % 2 === 0 ? '#64748b' : secondary}
              opacity="0.75"
            />
          ))}
        </svg>
      );
  }
}

/** Desk in front of the manager. Same width fit as the backdrop, so both layers share one pixel size. */
function ForegroundDeskOverlay({
  sceneId,
  primary,
  secondary,
  eventId,
}: {
  sceneId: ManagerEventSceneId;
  primary: string;
  secondary: string;
  eventId?: string;
}) {
  if (
    sceneId === 'press_official' ||
    sceneId === 'press_ucl_night' ||
    sceneId === 'press_hostile_away'
  ) {
    const isUcl = sceneId === 'press_ucl_night';
    const isHostile = sceneId === 'press_hostile_away';
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMin slice"
        shapeRendering="crispEdges"
        className="pixel-crisp pointer-events-none absolute inset-x-0 bottom-0 h-[40%] sm:h-[46%] w-full"
        aria-hidden="true"
      >
        {/* Crisp 1px-outlined Broadcast Microphones */}
        {[
          { mx: 138, cap: isUcl ? '#38bdf8' : isHostile ? '#e11d48' : primary, core: '#f8fafc', h: 16 },
          { mx: 168, cap: '#1e293b', core: '#facc15', h: 19 },
          { mx: 196, cap: '#ef4444', core: '#ffffff', h: 17 },
          ...(isHostile ? [{ mx: 220, cap: '#f59e0b', core: '#fef08a', h: 15 }] : []),
        ].map((m) => (
          <g key={`pmic-${m.mx}`}>
            <rect x={m.mx} y={22 - m.h} width="2" height={m.h} fill="#94a3b8" />
            <rect x={m.mx - 4} y={16 - m.h} width="10" height="8" fill="#090d13" />
            <rect x={m.mx - 3} y={17 - m.h} width="8" height="6" fill={m.cap} />
            <rect x={m.mx - 1} y={19 - m.h} width="4" height="2" fill={m.core} />
          </g>
        ))}

        {/* Mineral Water Bottle on Desk */}
        <rect x="242" y="9" width="6" height="12" fill="#bae6fd" opacity="0.82" />
        <rect x="242" y="7" width="6" height="2" fill="#38bdf8" />
        <rect x="243" y="13" width="4" height="3" fill={primary} opacity="0.8" />

        {/* High-Density 360x56 Press Conference Table Front */}
        <rect x="66" y="21" width="228" height="35" fill={isUcl ? '#0b173d' : isHostile ? '#1a0d14' : '#151e30'} />
        <rect x="62" y="19" width="236" height="4" fill={isUcl ? '#1e3a8a' : isHostile ? '#3f1220' : '#263449'} />
        <rect x="66" y="23" width="228" height="3" fill={isUcl ? '#38bdf8' : isHostile ? '#e11d48' : primary} />
        <rect x="66" y="26" width="228" height="1" fill={secondary} opacity="0.7" />
        <rect x="144" y="34" width="72" height="10" fill="#090d13" opacity="0.82" />
        <rect x="152" y="38" width="56" height="2" fill={isUcl ? '#fbbf24' : secondary} />
      </svg>
    );
  }

  if (sceneId === 'tv_broadcast_studio') {
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMin slice"
        shapeRendering="crispEdges"
        className="pixel-crisp pointer-events-none absolute inset-x-0 bottom-0 h-[40%] sm:h-[46%] w-full"
        aria-hidden="true"
      >
        {/* Broadcast Tablet & Studio Mug */}
        <rect x="114" y="9" width="24" height="10" fill="#1e293b" />
        <rect x="116" y="11" width="20" height="6" fill="#22d3ee" opacity="0.78" />
        <rect x="228" y="9" width="9" height="10" fill="#f8fafc" />
        <rect x="230" y="11" width="5" height="4" fill={primary} />
        {/* Sleek Glass Broadcast Anchor Desk */}
        <rect x="64" y="19" width="232" height="37" fill="#0d1829" />
        <rect x="60" y="17" width="240" height="4" fill="#38bdf8" opacity="0.88" />
        <rect x="72" y="27" width="216" height="4" fill={primary} opacity="0.92" />
        <rect x="140" y="36" width="80" height="10" fill="#060c18" />
        <rect x="152" y="40" width="56" height="3" fill="#22d3ee" opacity="0.85" />
        {eventId === 'pc_team_25_defensive_wall_praise' && <StudioDoorPlates />}
      </svg>
    );
  }

  if (sceneId === 'commercial_sponsor_wall') {
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMin slice"
        shapeRendering="crispEdges"
        className="pixel-crisp pointer-events-none absolute inset-x-0 bottom-0 h-[40%] sm:h-[46%] w-full"
        aria-hidden="true"
      >
        {/* Signing contract folder & dual desk mics */}
        <rect x="118" y="11" width="28" height="8" fill={primary} />
        <rect x="122" y="13" width="20" height="2" fill="#ffffff" />
        <rect x="218" y="4" width="2" height="15" fill="#cbd5e1" />
        <rect x="214" y="1" width="10" height="6" fill="#0f172a" />
        <rect x="216" y="3" width="6" height="2" fill="#38bdf8" />
        {/* Sponsor Signing Table */}
        <rect x="68" y="19" width="224" height="37" fill="#111a2c" />
        <rect x="64" y="17" width="232" height="4" fill="#1e2d45" />
        <rect x="68" y="21" width="224" height="3" fill={primary} />
        <rect x="68" y="24" width="224" height="1" fill={secondary} />
        <rect x="140" y="32" width="80" height="12" fill="#09101d" />
        <rect x="152" y="37" width="56" height="3" fill="#facc15" />
      </svg>
    );
  }

  if (sceneId === 'commercial_finance_desk') {
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMin slice"
        shapeRendering="crispEdges"
        className="pixel-crisp pointer-events-none absolute inset-x-0 bottom-0 h-[40%] sm:h-[46%] w-full"
        aria-hidden="true"
      >
        {/* Laptop & Financial Ledger */}
        <rect x="108" y="6" width="34" height="13" fill="#1e293b" />
        <rect x="111" y="8" width="28" height="9" fill="#0e7490" />
        <rect x="114" y="12" width="8" height="3" fill="#34d399" />
        <rect x="124" y="10" width="10" height="5" fill="#22d3ee" />
        <rect x="220" y="11" width="26" height="8" fill="#f8fafc" />
        <rect x="223" y="13" width="18" height="2" fill="#0f172a" />
        {/* Sleek Slate CFO Desk */}
        <rect x="62" y="19" width="236" height="37" fill="#0d1626" />
        <rect x="58" y="17" width="244" height="3" fill="#38bdf8" opacity="0.8" />
        <rect x="62" y="24" width="236" height="2" fill={primary} opacity="0.7" />
      </svg>
    );
  }

  return null;
}

export function PixelEventSceneBanner({
  sceneId,
  eventId,
  managerAvatar,
  managerName,
  userClub,
  targetScope = 'team',
  positionGroup,
  targetPlayer,
  compact = false,
  mood,
  matchOutcome,
  rival,
  rivalColors,
  bare = false,
}: PixelEventSceneBannerProps) {
  const meta = SCENE_META[sceneId] ?? SCENE_META.press_official;
  const rawPrimary = userClub?.primaryColor ?? '#10b981';
  const rawSecondary = userClub?.secondaryColor ?? '#f8fafc';
  const guarded = guardClubKitContrast(rawPrimary, rawSecondary);
  const avatar = managerAvatar ?? DEFAULT_MANAGER_AVATAR;

  const isDeskScene =
    sceneId === 'press_official' ||
    sceneId === 'press_ucl_night' ||
    sceneId === 'press_night_flash' ||
    sceneId === 'press_hostile_away' ||
    sceneId === 'tv_broadcast_studio' ||
    sceneId === 'club_boardroom' ||
    sceneId === 'manager_office' ||
    sceneId === 'commercial_boardroom' ||
    sceneId === 'commercial_sponsor_wall' ||
    sceneId === 'commercial_finance_desk';

  const repainted = Boolean(SCENE_ARTS[sceneId]);
  const sceneProps = { sceneId, primary: guarded.primary, secondary: guarded.secondary };
  // one manager size for every scene, so he does not grow between two events
  const spriteFit = compact ? 'h-auto w-[52px] sm:w-[68px]' : 'h-auto w-16 sm:w-[90px]';
  const look = getManagerSceneLook(sceneId, matchOutcome);
  const x = MANAGER_X[sceneId] ?? 180;
  const ours = { avatar, primary: rawPrimary, secondary: rawSecondary, expression: look.expression, pose: look.pose };
  // the players wear what they will wear in that match, the two managers their club's colours
  const theirGround = rivalColors?.away === true;
  const kits = rivalColors && resolveMeetingKits({ primary: rawPrimary, secondary: rawSecondary }, rivalColors, theirGround);
  const worn = (kit: MatchKit) => ({ ...kit, secondary: guardClubKitContrast(kit.primary, kit.secondary).trim });
  const meeting = kits && { ours: worn(kits.ours), theirs: worn(kits.theirs), ground: theirGround ? ('theirs' as const) : ('ours' as const) };
  // two managers share the middle: each steps aside by half a man
  const bench =
    rival && rivalColors
      ? [
          { ...ours, x: x - 34 },
          { x: x + 34, avatar: rival, primary: rivalColors.primary, secondary: rivalColors.secondary, expression: 'smug_wink' as const, pose: 'default' as const },
        ]
      : [{ ...ours, x }];
  const hasTargetPlayer = targetScope === 'player' && Boolean(targetPlayer?.name);
  // the player named under the picture is the one drawn in it, as he looks in a match
  const subject =
    hasTargetPlayer && targetPlayer?.id && targetPlayer.position
      ? toMatchSpritePlayer({
          id: targetPlayer.id,
          nationalityCode: targetPlayer.nationalityCode ?? '',
          position: targetPlayer.position,
          mainPositions: targetPlayer.mainPosition ? [targetPlayer.mainPosition] : undefined,
          age: targetPlayer.age,
        })
      : undefined;

  return (
    <div className={`w-full overflow-hidden border-line bg-canvas ${bare ? 'rounded-lg border' : 'border-b'}`}>
      {/* Non-Overlapping Top Scene Header Bar */}
      {!bare && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-panel px-3 py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="shrink-0 rounded border border-line-strong bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-slate-100 whitespace-nowrap">
              {meta.label}
            </span>
            {userClub?.shortName && (
              <span className="hidden sm:inline-block truncate text-[11px] font-bold text-slate-400">
                {userClub.name}
              </span>
            )}
          </div>
          {!hasTargetPlayer && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-line-strong bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-slate-300 whitespace-nowrap">
              {targetScope === 'position_group' ? (
                positionGroup === 'FW' ? (
                  <>
                    <Target className="h-3 w-3 shrink-0" aria-hidden />
                    공격진 미팅
                  </>
                ) : positionGroup === 'MF' ? (
                  <>
                    <Settings2 className="h-3 w-3 shrink-0" aria-hidden />
                    미드필더진 미팅
                  </>
                ) : (
                  <>
                    <Shield className="h-3 w-3 shrink-0" aria-hidden />
                    수비진·GK 미팅
                  </>
                )
              ) : (
                <>
                  <Users className="h-3 w-3 shrink-0" aria-hidden />
                  팀 전체
                </>
              )}
            </span>
          )}
        </div>
      )}

      {/* Unobstructed 360×144 Native Pixel Art Stage + Custom User Manager Foreground */}
      <div
        className={`relative w-full overflow-hidden bg-canvas ${
          compact ? 'h-24 sm:h-28' : 'h-32 sm:h-40'
        }`}
      >
        <div className="absolute inset-0">
          {repainted ? (
            <PixelEventScene {...sceneProps} plane="back" mood={mood} subject={subject} eventId={eventId} meeting={meeting} />
          ) : (
            <SceneBackgroundSvg {...sceneProps} />
          )}
          <SceneStaging {...sceneProps} eventId={eventId} plane="back" subject={subject} />
        </div>

        {/* Custom User Manager Pixel Avatar: in the middle, or beside what the scene has to show there */}
        {bench.map((man) => (
          <div
            key={man.x}
            className={`absolute -translate-x-1/2 z-10 flex flex-col items-center ${
              isDeskScene ? (compact ? 'bottom-1 sm:bottom-1.5' : 'bottom-3.5 sm:bottom-1.5') : 'bottom-1.5 sm:bottom-2'
            }`}
            style={{ left: `${(man.x / 360) * 100}%` }}
          >
            {!isDeskScene && (
              <svg viewBox="0 0 28 4" shapeRendering="crispEdges" className="absolute -bottom-0.5 left-1/2 w-3/5 -translate-x-1/2" aria-hidden="true">
                <path d="M4 0h20v1h3v2h-3v1h-20v-1h-3v-2h3z" fill="#05080f" opacity="0.55" />
              </svg>
            )}
            <div className="relative">
              <PixelManagerAvatar
                avatar={man.avatar}
                clubPrimaryColor={man.primary}
                clubSecondaryColor={man.secondary}
                size={compact ? 56 : 80}
                className={spriteFit}
                expression={man.expression}
                pose={man.pose}
              />
            </div>
          </div>
        ))}

        {/* Foreground Desk / Press Podium & Microphones layered over Manager's lower body */}
        <div className="pointer-events-none absolute inset-0 z-[15]">
          {repainted ? (
            <PixelEventScene {...sceneProps} plane="front" mood={mood} subject={subject} eventId={eventId} />
          ) : (
            <ForegroundDeskOverlay {...sceneProps} eventId={eventId} />
          )}
          <SceneStaging {...sceneProps} eventId={eventId} plane="front" subject={subject} />
        </div>
      </div>

      {/* Non-Overlapping Footer Caption & Target Player Strip */}
      {!bare && (managerName || (hasTargetPlayer && targetPlayer)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel px-3 py-1.5">
          {managerName ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs border border-line-strong"
                style={{ backgroundColor: rawPrimary }}
                aria-hidden="true"
              />
              <span className="truncate text-[11px] font-bold text-slate-200">
                {formatManagerTitle(managerName)}
              </span>
            </div>
          ) : (
            <span />
          )}

          {hasTargetPlayer && targetPlayer && (
            <div className="flex items-center gap-2 rounded border border-line-strong bg-canvas px-2 py-1 min-w-0 max-w-full">
              <CountryFlagSvg
                code={targetPlayer.nationalityCode}
                nationality={targetPlayer.nationality}
                size="sm"
              />
              <span className="rounded bg-raised px-1 py-px text-[11px] font-bold text-slate-300 whitespace-nowrap">
                {targetPlayer.mainPosition ?? targetPlayer.position ?? '선수'}
              </span>
              <span className="truncate text-[11px] font-extrabold text-white">
                {targetPlayer.name}
              </span>
              {typeof targetPlayer.ovr === 'number' && (
                <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
                  {targetPlayer.ovr}
                </span>
              )}
              {targetPlayer.injured && <PixelStatusIcon variant="injury" size={12} />}
              {typeof targetPlayer.morale === 'number' && targetPlayer.morale >= 4 && (
                <PixelStatusIcon variant="morale_high" size={12} />
              )}
              {typeof targetPlayer.morale === 'number' && targetPlayer.morale <= -3 && (
                <PixelStatusIcon variant="morale_low" size={12} />
              )}
              {typeof targetPlayer.morale === 'number' && (
                <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap tabular-nums">
                  사기 {targetPlayer.morale > 0 ? `+${targetPlayer.morale}` : targetPlayer.morale}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
