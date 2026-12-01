import type {
  ManagerEventSceneId,
  PositionGroupId,
} from '../../types/condition';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { Position, SubPosition } from '../../types/player';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { PixelStatusIcon } from './PixelStatusIcon';

export const SCENE_META: Record<
  ManagerEventSceneId,
  { label: string; icon: string; accentClass: string }
> = {
  press_official: {
    label: '공식 기자회견장',
    icon: '🎙️',
    accentClass: 'border-sky-400/40 bg-sky-950/80 text-sky-200',
  },
  press_ucl_night: {
    label: '빅매치 야간 기자회견장',
    icon: '⭐',
    accentClass: 'border-indigo-400/45 bg-indigo-950/85 text-indigo-200',
  },
  press_mixed_zone: {
    label: '믹스트존 플래시 인터뷰',
    icon: '🏟️',
    accentClass: 'border-emerald-400/40 bg-emerald-950/80 text-emerald-200',
  },
  tv_broadcast_studio: {
    label: 'TV 전술 분석 스튜디오',
    icon: '📺',
    accentClass: 'border-cyan-400/45 bg-cyan-950/85 text-cyan-200',
  },
  press_rainy_pitch: {
    label: '우중 터치라인 인터뷰',
    icon: '🌧️',
    accentClass: 'border-slate-400/45 bg-slate-900/90 text-sky-200',
  },
  club_boardroom: {
    label: '구단 보드진 라운지',
    icon: '🏛️',
    accentClass: 'border-amber-400/45 bg-stone-900/90 text-amber-200',
  },
  locker_home: {
    label: '홈 라커룸 전체 미팅',
    icon: '👕',
    accentClass: 'border-amber-400/40 bg-amber-950/80 text-amber-200',
  },
  stadium_tunnel: {
    label: '경기장 출전 터널',
    icon: '🚪',
    accentClass: 'border-rose-400/45 bg-rose-950/80 text-rose-200',
  },
  manager_office: {
    label: '감독실 1:1 면담실',
    icon: '💼',
    accentClass: 'border-amber-300/40 bg-slate-900/90 text-amber-200',
  },
  training_pitch: {
    label: '훈련장 피치',
    icon: '⚽',
    accentClass: 'border-emerald-400/45 bg-emerald-950/80 text-emerald-200',
  },
  celebration_locker: {
    label: '승리 환호 라커룸',
    icon: '🎉',
    accentClass: 'border-yellow-400/50 bg-amber-950/85 text-yellow-200',
  },
  team_bus_away: {
    label: '원정 구단 버스',
    icon: '🚌',
    accentClass: 'border-indigo-400/40 bg-slate-950/90 text-indigo-200',
  },
  video_analysis_room: {
    label: '전술 비디오 분석실',
    icon: '🎬',
    accentClass: 'border-violet-400/45 bg-violet-950/85 text-violet-200',
  },
  medical_rehab_room: {
    label: '구단 메디컬·회복실',
    icon: '🩺',
    accentClass: 'border-teal-400/45 bg-teal-950/85 text-teal-200',
  },
  // v11.4.0: 8 high-density (360×144) Club Commercial / Sponsor / Investment scenes
  commercial_boardroom: {
    label: '구단 이사회 계약실',
    icon: '🏛️',
    accentClass: 'border-amber-400/50 bg-amber-950/85 text-amber-200',
  },
  commercial_sponsor_wall: {
    label: '스폰서 공식 조인식',
    icon: '🤝',
    accentClass: 'border-sky-400/50 bg-sky-950/85 text-sky-200',
  },
  commercial_stadium_vip: {
    label: '스타디움 VIP 스카이박스',
    icon: '🏟️',
    accentClass: 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200',
  },
  commercial_megastore: {
    label: '구단 공식 메가스토어',
    icon: '👕',
    accentClass: 'border-amber-300/50 bg-slate-900/90 text-amber-200',
  },
  commercial_ott_studio: {
    label: '글로벌 미디어·OTT 촬영장',
    icon: '🎬',
    accentClass: 'border-violet-400/50 bg-violet-950/85 text-violet-200',
  },
  commercial_finance_desk: {
    label: '구단 재무·투자 오피스',
    icon: '📈',
    accentClass: 'border-cyan-400/50 bg-cyan-950/85 text-cyan-200',
  },
  commercial_concert_pitch: {
    label: '스타디움 콘서트 특설무대',
    icon: '🎵',
    accentClass: 'border-fuchsia-400/50 bg-fuchsia-950/85 text-fuchsia-200',
  },
  commercial_tour_stage: {
    label: '해외 프리시즌 투어 무대',
    icon: '✈️',
    accentClass: 'border-indigo-400/50 bg-indigo-950/85 text-indigo-200',
  },
};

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
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  targetScope?: 'team' | 'position_group' | 'player';
  positionGroup?: PositionGroupId;
  targetPlayer?: {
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
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Night stadium sky */}
          <rect x="0" y="0" width="160" height="24" fill="#070e1c" />
          {/* Stadium floodlight towers */}
          <rect x="14" y="4" width="14" height="7" fill="#e2e8f0" opacity="0.9" />
          <rect x="16" y="5" width="10" height="5" fill="#ffffff" />
          <rect x="19" y="11" width="3" height="14" fill="#1e293b" />
          <polygon points="14,11 28,11 48,64 0,64" fill="#bae6fd" opacity="0.08" />

          <rect x="132" y="4" width="14" height="7" fill="#e2e8f0" opacity="0.9" />
          <rect x="134" y="5" width="10" height="5" fill="#ffffff" />
          <rect x="138" y="11" width="3" height="14" fill="#1e293b" />
          <polygon points="132,11 146,11 160,64 112,64" fill="#bae6fd" opacity="0.08" />

          {/* Stadium stands & blurred crowd pixels */}
          <rect x="0" y="18" width="160" height="20" fill="#111a2b" />
          <rect x="0" y="22" width="160" height="1" fill="#1e293b" />
          <rect x="0" y="28" width="160" height="1" fill="#1e293b" />
          {[6, 14, 22, 34, 42, 54, 66, 78, 90, 102, 114, 124, 138, 148].map((cx, idx) => (
            <g key={`crowd-${idx}`}>
              <rect x={cx} y={20 + (idx % 3) * 4} width="3" height="3" fill={idx % 3 === 0 ? primary : idx % 2 === 0 ? '#94a3b8' : secondary} opacity="0.65" />
              <rect x={cx + 5} y={24 + ((idx + 1) % 3) * 3} width="2" height="2" fill="#e2e8f0" opacity="0.4" />
            </g>
          ))}
          {/* LED Touchline advertising board */}
          <rect x="0" y="38" width="160" height="7" fill="#0f172a" />
          <rect x="0" y="39" width="160" height="5" fill={primary} opacity="0.85" />
          <rect x="8" y="41" width="22" height="1" fill={secondary} />
          <rect x="46" y="41" width="26" height="1" fill="#ffffff" />
          <rect x="92" y="41" width="20" height="1" fill={secondary} />
          <rect x="128" y="41" width="24" height="1" fill="#ffffff" />

          {/* Stadium pitch turf */}
          <rect x="0" y="45" width="160" height="19" fill="#14532d" />
          <rect x="0" y="45" width="160" height="3" fill="#166534" />
          <rect x="0" y="52" width="160" height="4" fill="#15803d" opacity="0.45" />
          {/* Touchline chalk line */}
          <rect x="0" y="47" width="160" height="1" fill="#f8fafc" opacity="0.85" />
          {/* Flash interview backdrop board behind manager */}
          <rect x="52" y="16" width="56" height="30" fill="#0f1829" />
          <rect x="52" y="16" width="56" height="2" fill={primary} />
          <rect x="56" y="22" width="14" height="4" fill="#1e293b" />
          <rect x="74" y="22" width="14" height="4" fill="#1e293b" />
          <rect x="92" y="22" width="12" height="4" fill="#1e293b" />
          <rect x="60" y="31" width="14" height="4" fill="#1e293b" />
          <rect x="80" y="31" width="14" height="4" fill="#1e293b" />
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

    case 'stadium_tunnel':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Dark concrete tunnel outer walls */}
          <rect x="0" y="0" width="160" height="64" fill="#090d16" />
          {/* Perspective tunnel walls */}
          <polygon points="0,0 56,12 56,50 0,64" fill="#141c2c" />
          <polygon points="160,0 104,12 104,50 160,64" fill="#141c2c" />
          {/* Club color accent stripes along tunnel walls */}
          <polygon points="0,24 56,26 56,30 0,32" fill={primary} opacity="0.8" />
          <polygon points="160,24 104,26 104,30 160,32" fill={primary} opacity="0.8" />
          <polygon points="0,33 56,31 56,32 0,35" fill={secondary} opacity="0.7" />
          <polygon points="160,33 104,31 104,32 160,35" fill={secondary} opacity="0.7" />

          {/* Bright stadium opening at tunnel end */}
          <rect x="56" y="12" width="48" height="38" fill="#1e3a5f" />
          <rect x="56" y="12" width="48" height="14" fill="#38bdf8" opacity="0.35" />
          {/* Blinding stadium floodlight glow */}
          <rect x="64" y="14" width="32" height="8" fill="#e0f2fe" opacity="0.85" />
          <rect x="70" y="15" width="20" height="5" fill="#ffffff" />
          {/* Distant stands & green pitch */}
          <rect x="56" y="26" width="48" height="10" fill="#1e293b" />
          <rect x="56" y="36" width="48" height="14" fill="#15803d" />
          <rect x="56" y="42" width="48" height="2" fill="#22c55e" opacity="0.5" />

          {/* Light cone spilling onto tunnel floor */}
          <polygon points="56,50 104,50 132,64 28,64" fill="#bae6fd" opacity="0.18" />

          {/* MATCHDAY neon header sign above tunnel */}
          <rect x="60" y="3" width="40" height="7" fill="#0f172a" />
          <rect x="61" y="4" width="38" height="5" fill={primary} opacity="0.9" />
          <rect x="66" y="6" width="28" height="1" fill="#ffffff" />

          {/* Tunnel ribbed ceiling lights */}
          <rect x="18" y="4" width="12" height="2" fill="#f8fafc" opacity="0.5" />
          <rect x="130" y="4" width="12" height="2" fill="#f8fafc" opacity="0.5" />
          {/* Concrete floor */}
          <rect x="0" y="50" width="160" height="14" fill="#111827" opacity="0.65" />
        </svg>
      );

    case 'manager_office':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="pixel-crisp h-full w-full"
          aria-hidden="true"
        >
          {/* Warm Executive Walnut-Paneled Office */}
          <rect x="0" y="0" width="360" height="114" fill="#1a1614" />
          <rect x="0" y="0" width="360" height="10" fill="#0d0b0a" />
          <BayerDitherBand x={0} y={10} width={360} height={16} fill="#120f0e" density={1} />
          {[22, 46, 70, 94, 274, 298, 322, 346].map((wx) => (
            <rect key={`wd360-${wx}`} x={wx} y="10" width="2" height="104" fill="#26201d" />
          ))}

          {/* Left Illuminated Trophy Cabinet */}
          <rect x="16" y="20" width="76" height="84" fill="#29221e" />
          <rect x="20" y="24" width="68" height="34" fill="#120f0d" />
          <rect x="20" y="62" width="68" height="36" fill="#120f0d" />
          <rect x="20" y="24" width="68" height="2" fill="#facc15" opacity="0.28" />
          {/* Golden & Silver Pixel Trophies */}
          <rect x="32" y="34" width="10" height="14" fill="#facc15" />
          <rect x="34" y="36" width="3" height="8" fill="#fef08a" />
          <rect x="29" y="48" width="16" height="4" fill="#b45309" />
          <rect x="60" y="32" width="12" height="16" fill="#cbd5e1" />
          <rect x="62" y="34" width="4" height="10" fill="#f8fafc" />
          <rect x="57" y="48" width="18" height="4" fill="#475569" />
          {/* Color-Coded Tactical Binders */}
          {[
            [26, 72, 9, 22, primary],
            [37, 75, 9, 19, '#38bdf8'],
            [48, 72, 9, 22, '#22c55e'],
            [59, 77, 9, 17, '#f59e0b'],
            [70, 74, 9, 20, '#94a3b8'],
          ].map(([bx, by, bw, bh, bc], i) => (
            <g key={`bind-${i}`}>
              <rect x={bx as number} y={by as number} width={bw as number} height={bh as number} fill={bc as string} />
              <rect x={(bx as number) + 2} y={(by as number) + 4} width={(bw as number) - 4} height="2" fill="#ffffff" opacity="0.45" />
            </g>
          ))}

          {/* Panoramic Window Overlooking Training Pitch */}
          <rect x="114" y="18" width="152" height="74" fill="#0d1524" />
          <rect x="118" y="22" width="144" height="36" fill="#162842" />
          <rect x="118" y="58" width="144" height="30" fill="#0f4c2b" />
          <rect x="118" y="68" width="144" height="2" fill="#dcfce7" opacity="0.45" />
          <rect x="230" y="28" width="14" height="5" fill="#fef08a" opacity="0.88" />
          <rect x="188" y="18" width="4" height="74" fill="#2b2522" />
          <rect x="114" y="18" width="152" height="4" fill="#3f3732" />
          <rect x="114" y="88" width="152" height="4" fill="#3f3732" />

          {/* Right Framed Club Shirt */}
          <rect x="286" y="24" width="56" height="66" fill="#2b2522" />
          <rect x="290" y="28" width="48" height="58" fill="#0d1524" />
          <rect x="304" y="40" width="20" height="28" fill={primary} />
          <rect x="298" y="40" width="6" height="12" fill={primary} />
          <rect x="324" y="40" width="6" height="12" fill={primary} />
          <rect x="309" y="46" width="10" height="14" fill={secondary} />

          {/* Warm Desk Lamp Glow & Dark Hardwood Floor */}
          <g shapeRendering="auto">
            <polygon points="104,46 256,46 286,144 74,144" fill="#fbbf24" opacity="0.055" />
          </g>
          <rect x="0" y="114" width="360" height="30" fill="#110e0d" />
          <rect x="0" y="114" width="360" height="2" fill="#3a2f2a" />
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
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Warm festive locker room */}
          <rect x="0" y="0" width="160" height="50" fill="#1a1f2e" />
          <rect x="0" y="0" width="160" height="7" fill="#121420" />
          {/* Golden celebratory spotlights */}
          <polygon points="26,5 38,5 58,64 6,64" fill="#facc15" opacity="0.12" />
          <polygon points="74,5 86,5 110,64 50,64" fill="#fde047" opacity="0.14" />
          <polygon points="122,5 134,5 154,64 102,64" fill="#facc15" opacity="0.12" />

          {/* Left & Right Lockers with Team Jerseys */}
          {[10, 30, 114, 134].map((lx, idx) => (
            <g key={`cel-lk-${idx}`}>
              <rect x={lx} y="11" width="16" height="37" fill="#262e42" />
              <rect x={lx + 1} y="12" width="14" height="35" fill="#111827" />
              <rect x={lx + 1} y="12" width="14" height="4" fill={primary} />
              <rect x={lx + 4} y="19" width="8" height="10" fill={primary} />
              <rect x={lx + 6} y="21" width="4" height="6" fill={secondary} />
              <rect x={lx} y="43" width="16" height="4" fill="#92400e" />
            </g>
          ))}

          {/* Victory Banner Board in Center */}
          <rect x="54" y="13" width="52" height="24" fill="#0f172a" />
          <rect x="54" y="13" width="52" height="2" fill="#facc15" />
          <rect x="54" y="35" width="52" height="2" fill="#facc15" />
          <rect x="62" y="19" width="36" height="3" fill={primary} />
          <rect x="68" y="25" width="24" height="2" fill="#fde047" />
          <rect x="74" y="30" width="12" height="2" fill="#34d399" />

          {/* Pixel Confetti & Sparkles */}
          {[
            [18, 14, '#facc15'], [42, 20, '#34d399'], [58, 10, '#f472b6'],
            [70, 12, '#38bdf8'], [92, 9, '#facc15'], [108, 18, '#34d399'],
            [126, 12, '#facc15'], [144, 22, '#38bdf8'], [26, 30, '#fb7185'],
            [138, 32, '#fde047'], [48, 34, '#facc15'], [110, 32, '#f472b6'],
          ].map(([cx, cy, col], idx) => (
            <rect
              key={`conf-${idx}`}
              x={cx as number}
              y={cy as number}
              width="2"
              height="2"
              fill={col as string}
              opacity="0.9"
            />
          ))}

          {/* Floor */}
          <rect x="0" y="48" width="160" height="16" fill="#121622" />
          <rect x="0" y="48" width="160" height="1" fill="#facc15" opacity="0.35" />
        </svg>
      );

    case 'tv_broadcast_studio':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Sleek dark studio wall */}
          <rect x="0" y="0" width="160" height="52" fill="#09101d" />
          {/* Studio ceiling lighting rig */}
          <rect x="0" y="0" width="160" height="6" fill="#060a14" />
          <rect x="16" y="2" width="22" height="2" fill="#22d3ee" opacity="0.85" />
          <rect x="68" y="2" width="24" height="2" fill="#f8fafc" opacity="0.85" />
          <rect x="122" y="2" width="22" height="2" fill="#22d3ee" opacity="0.85" />
          {/* Vertical studio neon pillars */}
          <rect x="10" y="8" width="2" height="44" fill="#06b6d4" opacity="0.7" />
          <rect x="148" y="8" width="2" height="44" fill="#06b6d4" opacity="0.7" />
          <rect x="16" y="10" width="1" height="42" fill={primary} opacity="0.75" />
          <rect x="143" y="10" width="1" height="42" fill={primary} opacity="0.75" />
          {/* Giant LED Tactical Analysis Screen */}
          <rect x="24" y="10" width="112" height="36" fill="#0f1b2e" />
          <rect x="24" y="10" width="112" height="1" fill="#38bdf8" opacity="0.85" />
          <rect x="24" y="45" width="112" height="1" fill="#38bdf8" opacity="0.6" />
          {/* Mini Live Pitch Tactical Graphic on Screen (Left) */}
          <rect x="28" y="14" width="44" height="27" fill="#0f3d28" />
          <rect x="49" y="14" width="1" height="27" fill="#dcfce7" opacity="0.45" />
          <rect x="28" y="22" width="6" height="11" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.4" />
          <rect x="66" y="22" width="6" height="11" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.4" />
          <rect x="36" y="20" width="2" height="2" fill="#38bdf8" />
          <rect x="36" y="32" width="2" height="2" fill="#38bdf8" />
          <rect x="45" y="26" width="2" height="2" fill="#38bdf8" />
          <rect x="55" y="19" width="2" height="2" fill="#facc15" />
          <rect x="55" y="33" width="2" height="2" fill="#facc15" />
          <rect x="62" y="26" width="2" height="2" fill="#fb7185" />
          {/* Bar Chart & xG Telemetry on Screen (Right) */}
          <rect x="88" y="14" width="44" height="27" fill="#0b1424" />
          <rect x="92" y="17" width="14" height="2" fill="#22d3ee" opacity="0.8" />
          <rect x="92" y="22" width="28" height="2" fill={primary} />
          <rect x="92" y="26" width="20" height="2" fill="#38bdf8" />
          <rect x="92" y="30" width="34" height="2" fill="#f59e0b" />
          <rect x="92" y="34" width="24" height="2" fill="#34d399" />
          {/* LIVE ON AIR Badge */}
          <rect x="114" y="16" width="14" height="4" fill="#dc2626" />
          <rect x="116" y="17" width="10" height="2" fill="#ffffff" opacity="0.9" />
          {/* Glossy studio floor */}
          <rect x="0" y="52" width="160" height="12" fill="#060b16" />
          <rect x="24" y="52" width="112" height="1" fill="#22d3ee" opacity="0.3" />
        </svg>
      );

    case 'press_rainy_pitch':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Stormy overcast matchnight sky */}
          <rect x="0" y="0" width="160" height="28" fill="#0b1322" />
          <rect x="0" y="14" width="160" height="14" fill="#132136" opacity="0.7" />
          {/* Misty floodlight halos */}
          <rect x="16" y="4" width="12" height="5" fill="#e2e8f0" opacity="0.75" />
          <polygon points="16,9 28,9 52,58 0,58" fill="#94a3b8" opacity="0.1" />
          <rect x="132" y="4" width="12" height="5" fill="#e2e8f0" opacity="0.75" />
          <polygon points="132,9 144,9 160,58 108,58" fill="#94a3b8" opacity="0.1" />
          {/* Rainy stadium stands */}
          <rect x="0" y="22" width="160" height="16" fill="#111a29" />
          {[8, 20, 32, 46, 60, 74, 88, 102, 116, 130, 144].map((rx, idx) => (
            <rect
              key={`rseat-${idx}`}
              x={rx}
              y={25 + (idx % 2) * 4}
              width="6"
              height="3"
              fill={idx % 3 === 0 ? primary : '#334155'}
              opacity="0.55"
            />
          ))}
          {/* Wet LED Perimeter Board */}
          <rect x="0" y="38" width="160" height="6" fill="#0b1220" />
          <rect x="0" y="39" width="160" height="4" fill={primary} opacity="0.75" />
          <rect x="14" y="40" width="24" height="1" fill={secondary} opacity="0.85" />
          <rect x="64" y="40" width="32" height="1" fill="#e2e8f0" opacity="0.85" />
          <rect x="122" y="40" width="24" height="1" fill={secondary} opacity="0.85" />
          {/* Rain-soaked dark pitch */}
          <rect x="0" y="44" width="160" height="20" fill="#0f3f26" />
          <rect x="0" y="47" width="160" height="1" fill="#e2e8f0" opacity="0.6" />
          {/* Puddle sheen highlights on turf */}
          <rect x="18" y="52" width="20" height="2" fill="#bae6fd" opacity="0.18" />
          <rect x="116" y="54" width="24" height="2" fill="#bae6fd" opacity="0.18" />
          {/* Crisp Diagonal Pixel Rain Streaks */}
          {[
            [10, 6], [26, 18], [40, 8], [54, 22], [68, 10], [86, 16],
            [102, 6], [118, 20], [134, 10], [148, 24], [18, 36], [48, 40],
            [94, 38], [126, 36], [142, 46], [34, 48],
          ].map(([rx, ry], idx) => (
            <g key={`rain-${idx}`}>
              <rect x={rx} y={ry} width="1" height="4" fill="#bae6fd" opacity="0.5" />
              <rect x={rx - 1} y={ry + 4} width="1" height="4" fill="#7dd3fc" opacity="0.38" />
            </g>
          ))}
        </svg>
      );

    case 'club_boardroom':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Prestigious dark marble & mahogany executive lounge */}
          <rect x="0" y="0" width="160" height="52" fill="#181412" />
          <rect x="0" y="0" width="160" height="5" fill="#0c0a09" />
          {/* Recessed golden ceiling lights */}
          <rect x="26" y="2" width="14" height="2" fill="#fde68a" opacity="0.8" />
          <rect x="73" y="2" width="14" height="2" fill="#fde68a" opacity="0.8" />
          <rect x="120" y="2" width="14" height="2" fill="#fde68a" opacity="0.8" />
          {/* Panoramic Night Stadium Window (center) */}
          <rect x="38" y="8" width="84" height="34" fill="#0b1324" />
          <rect x="40" y="10" width="80" height="16" fill="#111d36" />
          {/* Distant illuminated stadium bowl & lights */}
          <rect x="48" y="14" width="8" height="2" fill="#fef08a" opacity="0.85" />
          <rect x="104" y="14" width="8" height="2" fill="#fef08a" opacity="0.85" />
          <rect x="40" y="26" width="80" height="14" fill="#14532d" opacity="0.85" />
          <rect x="40" y="32" width="80" height="1" fill="#dcfce7" opacity="0.4" />
          {/* Window frame gold trim */}
          <rect x="38" y="8" width="84" height="1" fill="#b45309" />
          <rect x="38" y="41" width="84" height="1" fill="#b45309" />
          <rect x="79" y="8" width="2" height="34" fill="#292524" />
          {/* Left & Right Club Crest Tapestry Banners */}
          <rect x="10" y="10" width="20" height="32" fill="#261f1b" />
          <rect x="12" y="12" width="16" height="26" fill={primary} opacity="0.85" />
          <rect x="16" y="18" width="8" height="10" fill={secondary} opacity="0.85" />
          <rect x="130" y="10" width="20" height="32" fill="#261f1b" />
          <rect x="132" y="12" width="16" height="26" fill="#1c1917" />
          <rect x="137" y="18" width="6" height="9" fill="#facc15" />
          <rect x="136" y="27" width="8" height="3" fill="#b45309" />
          {/* Floor */}
          <rect x="0" y="50" width="160" height="14" fill="#120f0d" />
        </svg>
      );

    case 'team_bus_away':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Bus interior roof & luggage racks */}
          <rect x="0" y="0" width="160" height="64" fill="#0d1320" />
          <rect x="0" y="0" width="160" height="10" fill="#161f33" />
          {/* Overhead reading LED strip */}
          <rect x="14" y="7" width="42" height="2" fill="#818cf8" opacity="0.7" />
          <rect x="104" y="7" width="42" height="2" fill="#818cf8" opacity="0.7" />
          <rect x="64" y="3" width="32" height="4" fill="#090d16" />
          <rect x="68" y="4" width="24" height="2" fill={primary} opacity="0.85" />
          {/* Wide Tinted Bus Windows showing night highway city lights */}
          <rect x="6" y="12" width="54" height="24" fill="#070d1c" />
          <rect x="100" y="12" width="54" height="24" fill="#070d1c" />
          {/* Night skyline & passing highway streetlights */}
          {[10, 22, 36, 48, 106, 118, 132, 144].map((bx, idx) => (
            <g key={`city-${idx}`}>
              <rect x={bx} y={18 + (idx % 3) * 3} width="8" height={18 - (idx % 3) * 3} fill="#172554" opacity="0.75" />
              <rect x={bx + 2} y={22 + (idx % 2) * 3} width="2" height="2" fill="#fde047" opacity="0.8" />
            </g>
          ))}
          {/* Highway light streaks */}
          <rect x="8" y="32" width="14" height="1" fill="#fbbf24" opacity="0.65" />
          <rect x="34" y="33" width="18" height="1" fill="#f87171" opacity="0.6" />
          <rect x="106" y="32" width="18" height="1" fill="#fbbf24" opacity="0.65" />
          <rect x="132" y="33" width="16" height="1" fill="#38bdf8" opacity="0.6" />
          {/* Club-trimmed leather bus seats on left & right */}
          {[8, 30, 112, 134].map((sx, idx) => (
            <g key={`seat-${idx}`}>
              <rect x={sx} y="32" width="18" height="22" fill="#1e293b" />
              <rect x={sx + 2} y="34" width="14" height="6" fill={primary} opacity="0.85" />
              <rect x={sx + 5} y="36" width="8" height="2" fill={secondary} opacity="0.8" />
              <rect x={sx + 1} y="42" width="16" height="10" fill="#111827" />
            </g>
          ))}
          {/* Center bus aisle perspective */}
          <polygon points="64,34 96,34 110,64 50,64" fill="#111827" />
          <rect x="78" y="38" width="4" height="26" fill={primary} opacity="0.25" />
        </svg>
      );

    case 'video_analysis_room':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Dim theater-style tactical briefing room */}
          <rect x="0" y="0" width="160" height="64" fill="#090a14" />
          {/* Ceiling projector & faint light cone */}
          <rect x="74" y="2" width="12" height="4" fill="#334155" />
          <rect x="78" y="5" width="4" height="2" fill="#a78bfa" />
          <polygon points="76,7 84,7 132,46 28,46" fill="#8b5cf6" opacity="0.08" />
          {/* Giant Wall Projector Screen */}
          <rect x="20" y="9" width="120" height="37" fill="#111827" />
          <rect x="20" y="9" width="120" height="1" fill="#a78bfa" opacity="0.7" />
          <rect x="20" y="45" width="120" height="1" fill="#a78bfa" opacity="0.5" />
          {/* Projected Pitch Frame + Pressing Heatmap & Tactical Vectors */}
          <rect x="24" y="12" width="112" height="30" fill="#0f3a25" />
          <rect x="79" y="12" width="1" height="30" fill="#dcfce7" opacity="0.5" />
          <rect x="24" y="19" width="10" height="16" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.45" />
          <rect x="126" y="19" width="10" height="16" fill="none" stroke="#dcfce7" strokeWidth="1" opacity="0.45" />
          {/* Glowing Tactical Pressing Zones */}
          <rect x="46" y="16" width="22" height="10" fill="#ef4444" opacity="0.28" />
          <rect x="92" y="24" width="24" height="12" fill="#38bdf8" opacity="0.26" />
          {/* Video Replay Vectors & Markers */}
          <rect x="38" y="26" width="3" height="3" fill="#facc15" />
          <rect x="56" y="20" width="3" height="3" fill="#fb7185" />
          <rect x="100" y="28" width="3" height="3" fill="#38bdf8" />
          <rect x="116" y="20" width="3" height="3" fill="#34d399" />
          {/* Timeline Scrubber Bar on Screen Bottom */}
          <rect x="28" y="39" width="104" height="2" fill="#0f172a" />
          <rect x="28" y="39" width="64" height="2" fill="#a78bfa" />
          <rect x="91" y="38" width="2" height="4" fill="#ffffff" />
          {/* Tiered dark briefing seats */}
          <rect x="0" y="50" width="160" height="14" fill="#0d0f1a" />
          {[14, 34, 114, 134].map((vx) => (
            <rect key={`vseat-${vx}`} x={vx} y="49" width="14" height="8" fill="#1e1b4b" opacity="0.85" />
          ))}
        </svg>
      );

    case 'medical_rehab_room':
      return (
        <svg
          viewBox="0 0 160 64"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Clean modern sports-science lab & medical room */}
          <rect x="0" y="0" width="160" height="50" fill="#0f1c24" />
          <rect x="0" y="0" width="160" height="6" fill="#0a131a" />
          <rect x="24" y="2" width="28" height="2" fill="#5eead4" opacity="0.8" />
          <rect x="108" y="2" width="28" height="2" fill="#5eead4" opacity="0.8" />
          {/* Left Sports Science ECG / Stamina Monitor */}
          <rect x="10" y="12" width="38" height="24" fill="#1e293b" />
          <rect x="12" y="14" width="34" height="20" fill="#08131a" />
          {/* Crisp Pixel ECG Heartbeat Line */}
          <rect x="14" y="24" width="8" height="1" fill="#2dd4bf" />
          <rect x="22" y="19" width="2" height="6" fill="#2dd4bf" />
          <rect x="24" y="24" width="2" height="4" fill="#2dd4bf" />
          <rect x="26" y="24" width="18" height="1" fill="#2dd4bf" />
          <rect x="14" y="16" width="12" height="2" fill="#38bdf8" opacity="0.7" />
          <rect x="32" y="16" width="10" height="2" fill="#34d399" />
          {/* Center Club Medical Emblem Wall */}
          <rect x="64" y="10" width="32" height="22" fill="#132630" />
          <rect x="78" y="14" width="4" height="12" fill="#14b8a6" />
          <rect x="74" y="18" width="12" height="4" fill="#14b8a6" />
          {/* Right Physio / Recovery Bed & Cryo Unit */}
          <rect x="112" y="12" width="38" height="24" fill="#132630" />
          <rect x="116" y="15" width="30" height="3" fill={primary} opacity="0.8" />
          <rect x="116" y="21" width="10" height="12" fill="#38bdf8" opacity="0.28" />
          <rect x="130" y="21" width="16" height="12" fill="#0f172a" />
          <rect x="132" y="24" width="12" height="2" fill="#5eead4" opacity="0.8" />
          <rect x="132" y="28" width="8" height="2" fill="#facc15" opacity="0.8" />
          {/* Physio table silhouettes */}
          <rect x="12" y="42" width="34" height="5" fill="#0d9488" />
          <rect x="114" y="42" width="34" height="5" fill="#0d9488" />
          {/* Clean clinical floor */}
          <rect x="0" y="48" width="160" height="16" fill="#0a151c" />
          <rect x="0" y="48" width="160" height="1" fill="#2dd4bf" opacity="0.35" />
        </svg>
      );

    // ═══════════════════════════════════════════════════════════════════════════
    // v11.4.0: 8 High-Density Native 360×144 1px Pixel-Art Commercial Scenes
    // (crispEdges · Bayer ordered dithering · zero fractional scaling · club colors)
    // ═══════════════════════════════════════════════════════════════════════════

    case 'commercial_boardroom':
      return (
        <svg
          viewBox="0 0 360 144"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="h-full w-full"
          aria-hidden="true"
        >
          {/* Mahogany executive walls + Bayer ambient shading */}
          <rect x="0" y="0" width="360" height="114" fill="#171210" />
          <rect x="0" y="0" width="360" height="22" fill="#0f0b0a" />
          <BayerDitherBand y={22} height={10} fill="#1f1713" density={2} />
          {/* Vertical oak panelling */}
          {[14, 30, 46, 62, 78, 282, 298, 314, 330, 346].map((wx) => (
            <g key={`bw-${wx}`}>
              <rect x={wx} y="16" width="1" height="96" fill="#29201b" />
              <rect x={wx + 1} y="16" width="1" height="96" fill="#0e0a09" />
            </g>
          ))}
          {/* Brass ceiling chandelier bar & warm lights */}
          <rect x="74" y="6" width="212" height="3" fill="#78350f" />
          <rect x="74" y="9" width="212" height="1" fill="#f59e0b" />
          {[96, 146, 214, 264].map((lx) => (
            <g key={`ch-${lx}`}>
              <rect x={lx} y="10" width="10" height="4" fill="#fef08a" />
              <rect x={lx + 2} y="11" width="6" height="2" fill="#ffffff" />
              <polygon
                points={`${lx - 4},14 ${lx + 14},14 ${lx + 30},114 ${lx - 20},114`}
                fill="#fbbf24"
                opacity="0.06"
              />
            </g>
          ))}
          {/* Panoramic Night Stadium Glass Window */}
          <rect x="92" y="20" width="176" height="74" fill="#09101f" />
          <rect x="94" y="22" width="172" height="36" fill="#0d1930" />
          <BayerDitherBand x={94} y={22} width={172} height={14} fill="#070d1a" density={2} />
          {/* Distant stadium bowl & floodlights */}
          <rect x="108" y="34" width="18" height="4" fill="#fef9c3" />
          <rect x="234" y="34" width="18" height="4" fill="#fef9c3" />
          <rect x="94" y="54" width="172" height="14" fill="#17233a" />
          <rect x="94" y="68" width="172" height="24" fill="#14532d" />
          <rect x="94" y="76" width="172" height="1" fill="#dcfce7" opacity="0.45" />
          <rect x="179" y="68" width="2" height="24" fill="#dcfce7" opacity="0.3" />
          {/* Gold brass window mullions */}
          <rect x="92" y="20" width="176" height="2" fill="#b45309" />
          <rect x="92" y="92" width="176" height="2" fill="#b45309" />
          <rect x="150" y="20" width="3" height="74" fill="#29201b" />
          <rect x="207" y="20" width="3" height="74" fill="#29201b" />
          {/* Left Club Crest Banner & Right Golden Trophy Alcove */}
          <rect x="20" y="26" width="52" height="66" fill="#221915" />
          <rect x="22" y="28" width="48" height="62" fill="#120e0c" />
          <rect x="28" y="34" width="36" height="46" fill={primary} />
          <rect x="34" y="42" width="24" height="26" fill={secondary} opacity="0.9" />
          <rect x="40" y="48" width="12" height="14" fill={primary} />
          <rect x="288" y="26" width="52" height="66" fill="#221915" />
          <rect x="290" y="28" width="48" height="62" fill="#120e0c" />
          {/* Pixel trophy & contract ledger shelves */}
          <rect x="307" y="40" width="14" height="16" fill="#facc15" />
          <rect x="304" y="43" width="3" height="8" fill="#eab308" />
          <rect x="321" y="43" width="3" height="8" fill="#eab308" />
          <rect x="309" y="56" width="10" height="5" fill="#b45309" />
          <rect x="304" y="61" width="20" height="4" fill="#78350f" />
          <rect x="296" y="72" width="36" height="2" fill="#44403c" />
          <rect x="298" y="76" width="8" height="10" fill={primary} />
          <rect x="308" y="77" width="8" height="9" fill="#38bdf8" />
          <rect x="318" y="75" width="8" height="11" fill="#f59e0b" />
          {/* Floor */}
          <rect x="0" y="112" width="360" height="32" fill="#0d0a08" />
          <rect x="0" y="112" width="360" height="1" fill="#92400e" opacity="0.6" />
        </svg>
      );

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

function ForegroundDeskOverlay({
  sceneId,
  primary,
  secondary,
}: {
  sceneId: ManagerEventSceneId;
  primary: string;
  secondary: string;
}) {
  if (sceneId === 'press_official' || sceneId === 'press_ucl_night') {
    const isUcl = sceneId === 'press_ucl_night';
    return (
      <svg
        viewBox="0 0 160 28"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] w-full"
        aria-hidden="true"
      >
        {/* Microphones sticking up from podium */}
        <rect x="64" y="2" width="1" height="9" fill="#94a3b8" />
        <rect x="62" y="0" width="5" height="4" fill={isUcl ? '#38bdf8' : primary} />
        <rect x="63" y="1" width="3" height="2" fill="#f8fafc" />

        <rect x="80" y="1" width="1" height="10" fill="#cbd5e1" />
        <rect x="78" y="0" width="5" height="4" fill="#1e293b" />
        <rect x="79" y="1" width="3" height="2" fill="#facc15" />

        <rect x="95" y="2" width="1" height="9" fill="#94a3b8" />
        <rect x="93" y="0" width="5" height="4" fill="#ef4444" />
        <rect x="94" y="1" width="3" height="2" fill="#ffffff" />

        {/* Water bottle on desk */}
        <rect x="108" y="4" width="3" height="7" fill="#bae6fd" opacity="0.8" />
        <rect x="108" y="3" width="3" height="1" fill="#38bdf8" />

        {/* Press Conference Table Front */}
        <rect x="34" y="11" width="92" height="17" fill={isUcl ? '#0b173d' : '#162032'} />
        <rect x="32" y="10" width="96" height="3" fill={isUcl ? '#1e3a8a' : '#263449'} />
        <rect x="34" y="13" width="92" height="2" fill={isUcl ? '#38bdf8' : primary} />
        <rect x="68" y="18" width="24" height="5" fill="#0f172a" opacity="0.7" />
        <rect x="71" y="20" width="18" height="1" fill={isUcl ? '#fbbf24' : secondary} />
      </svg>
    );
  }

  if (sceneId === 'tv_broadcast_studio') {
    return (
      <svg
        viewBox="0 0 160 26"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%] w-full"
        aria-hidden="true"
      >
        {/* Studio tablet & broadcast mug */}
        <rect x="52" y="4" width="10" height="5" fill="#1e293b" />
        <rect x="53" y="5" width="8" height="3" fill="#22d3ee" opacity="0.7" />
        <rect x="102" y="4" width="4" height="5" fill="#f8fafc" />
        <rect x="103" y="5" width="2" height="2" fill={primary} />
        {/* Sleek glass broadcast anchor desk */}
        <rect x="30" y="9" width="100" height="17" fill="#0d1829" />
        <rect x="28" y="8" width="104" height="2" fill="#38bdf8" opacity="0.85" />
        <rect x="34" y="14" width="92" height="2" fill={primary} opacity="0.9" />
        <rect x="64" y="18" width="32" height="4" fill="#060c18" />
        <rect x="68" y="19" width="24" height="2" fill="#22d3ee" opacity="0.8" />
      </svg>
    );
  }

  if (sceneId === 'club_boardroom' || sceneId === 'commercial_boardroom') {
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] w-full"
        aria-hidden="true"
      >
        {/* Executive Contract Dossier & Fountain Pen */}
        <rect x="114" y="10" width="32" height="9" fill="#f8fafc" />
        <rect x="116" y="12" width="20" height="2" fill="#334155" />
        <rect x="116" y="16" width="14" height="1" fill="#94a3b8" />
        <rect x="148" y="14" width="14" height="2" fill="#facc15" />
        <rect x="220" y="9" width="24" height="10" fill={primary} />
        <rect x="224" y="12" width="16" height="3" fill={secondary} />
        {/* Polished Mahogany Boardroom Contract Table */}
        <rect x="64" y="19" width="232" height="37" fill="#3b1808" />
        <rect x="60" y="17" width="240" height="4" fill="#78350f" />
        <rect x="64" y="21" width="232" height="2" fill="#d97706" opacity="0.65" />
        <rect x="150" y="30" width="60" height="10" fill="#1c0d05" />
        <rect x="158" y="34" width="44" height="2" fill="#facc15" opacity="0.85" />
      </svg>
    );
  }

  if (sceneId === 'commercial_sponsor_wall') {
    return (
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] w-full"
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
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] w-full"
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

  if (sceneId === 'manager_office') {
    return (
      <svg
        viewBox="0 0 160 24"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%] w-full"
        aria-hidden="true"
      >
        {/* Coffee mug & tactical notebook on desk */}
        <rect x="52" y="3" width="4" height="5" fill="#f8fafc" />
        <rect x="56" y="4" width="2" height="3" fill="#cbd5e1" />
        <rect x="96" y="5" width="14" height="3" fill="#15803d" />
        <rect x="98" y="6" width="10" height="1" fill="#dcfce7" />
        {/* Wooden Manager Desk */}
        <rect x="36" y="8" width="88" height="16" fill="#451a03" />
        <rect x="34" y="7" width="92" height="3" fill="#78350f" />
        <rect x="36" y="10" width="88" height="1" fill="#92400e" />
      </svg>
    );
  }

  return null;
}

export function PixelEventSceneBanner({
  sceneId,
  managerAvatar,
  managerName,
  userClub,
  targetScope = 'team',
  positionGroup,
  targetPlayer,
  compact = false,
}: PixelEventSceneBannerProps) {
  const meta = SCENE_META[sceneId] ?? SCENE_META.press_official;
  const primary = userClub?.primaryColor ?? '#10b981';
  const secondary = userClub?.secondaryColor ?? '#f8fafc';
  const avatar = managerAvatar ?? DEFAULT_MANAGER_AVATAR;

  const isDeskScene =
    sceneId === 'press_official' ||
    sceneId === 'press_ucl_night' ||
    sceneId === 'tv_broadcast_studio' ||
    sceneId === 'club_boardroom' ||
    sceneId === 'manager_office' ||
    sceneId === 'commercial_boardroom' ||
    sceneId === 'commercial_sponsor_wall' ||
    sceneId === 'commercial_finance_desk';

  const hasTargetPlayer = targetScope === 'player' && Boolean(targetPlayer?.name);

  return (
    <div
      className={`relative w-full overflow-hidden border-b border-slate-800 bg-[#090e16] ${
        compact ? 'h-24 sm:h-28' : 'h-36 sm:h-44'
      }`}
    >
      {/* Crisp Pixel Art Background Scene */}
      <div className="absolute inset-0">
        <SceneBackgroundSvg
          sceneId={sceneId}
          primary={primary}
          secondary={secondary}
        />
      </div>

      {/* Subtle Vignette for readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090e16]/85 via-transparent to-[#090e16]/45"
      />

      {/* Top-Left Scene Badge */}
      <div className="absolute top-2.5 left-3 z-20 flex items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold shadow-sm ${meta.accentClass}`}
        >
          <span>{meta.icon}</span>
          <span>{meta.label}</span>
        </span>
        {userClub?.shortName && (
          <span className="hidden sm:inline-flex items-center rounded-md border border-slate-700/80 bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
            {userClub.name}
          </span>
        )}
      </div>

      {/* Top-Right Scope Pill (if team or position group) */}
      {!hasTargetPlayer && (
        <div className="absolute top-2.5 right-3 z-20">
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold text-slate-200">
            {targetScope === 'position_group'
              ? positionGroup === 'FW'
                ? '🎯 공격진 미팅'
                : positionGroup === 'MF'
                  ? '⚙️ 미드필더진 미팅'
                  : '🛡️ 수비진·GK 미팅'
              : '👥 팀 전체'}
          </span>
        </div>
      )}

      {/* Custom User Manager Pixel Avatar standing/sitting inside the Scene */}
      <div
        className={`absolute z-10 flex flex-col items-center transition-all ${
          hasTargetPlayer
            ? 'left-[28%] sm:left-[34%] -translate-x-1/2'
            : 'left-1/2 -translate-x-1/2'
        } ${isDeskScene ? 'bottom-1.5 sm:bottom-2' : 'bottom-2 sm:bottom-2.5'}`}
      >
        <div className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
          <PixelManagerAvatar
            avatar={avatar}
            clubPrimaryColor={primary}
            clubSecondaryColor={secondary}
            size={compact ? 58 : 82}
          />
        </div>
      </div>

      {/* Foreground Desk / Press Podium & Microphones layered over Manager's lower body */}
      <div
        className={`pointer-events-none absolute inset-0 z-[15] ${
          hasTargetPlayer ? '-translate-x-[16%] sm:-translate-x-[13%]' : ''
        }`}
      >
        <ForegroundDeskOverlay
          sceneId={sceneId}
          primary={primary}
          secondary={secondary}
        />
      </div>

      {/* Manager Nameplate at bottom-left */}
      {managerName && (
        <div className="absolute bottom-2 left-3 z-20 rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold text-slate-200">
          {managerName} 감독
        </div>
      )}

      {/* Right-Side Target Player Mini Card for 1:1 / Individual Player Events */}
      {hasTargetPlayer && targetPlayer && (
        <div className="absolute right-3 bottom-2.5 z-20 flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-slate-950/90 px-2.5 py-2 shadow-xl max-w-[54%] sm:max-w-[230px]">
          <div className="flex flex-col items-center shrink-0 gap-1">
            <CountryFlagSvg
              code={targetPlayer.nationalityCode}
              nationality={targetPlayer.nationality}
              size="md"
            />
            {typeof targetPlayer.ovr === 'number' && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.2 font-mono text-[10px] font-black text-amber-300 border border-amber-400/35">
                {targetPlayer.ovr}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="rounded bg-slate-800 px-1 py-0.2 text-[9px] font-extrabold text-emerald-300">
                {targetPlayer.mainPosition ?? targetPlayer.position ?? 'PLY'}
              </span>
              {targetPlayer.injured && (
                <PixelStatusIcon variant="injury" size={12} />
              )}
              {typeof targetPlayer.morale === 'number' &&
                targetPlayer.morale >= 4 && (
                  <PixelStatusIcon variant="morale_high" size={12} />
                )}
              {typeof targetPlayer.morale === 'number' &&
                targetPlayer.morale <= -3 && (
                  <PixelStatusIcon variant="morale_low" size={12} />
                )}
            </div>
            <div className="truncate text-xs font-extrabold text-white mt-0.5">
              {targetPlayer.name}
            </div>
            <div className="text-[10px] text-slate-400">
              {typeof targetPlayer.morale === 'number'
                ? `현재 사기 ${targetPlayer.morale > 0 ? `+${targetPlayer.morale}` : targetPlayer.morale}`
                : '대상 선수'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
