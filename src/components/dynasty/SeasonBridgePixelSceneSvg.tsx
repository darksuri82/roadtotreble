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
        viewBox="0 0 280 120"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        {/* ═══ MOOD 1: TREBLE / UCL NIGHT PARADE & FIREWORKS ═══ */}
        {mood === 'treble_ucl' && (
          <>
            <rect x="0" y="0" width="280" height="72" fill="#070c1c" />
            <rect x="0" y="34" width="280" height="38" fill="#0e1936" opacity="0.8" />
            {/* Starfield */}
            {[16, 44, 78, 112, 154, 188, 224, 258, 32, 96, 170, 240].map((sx, i) => (
              <rect
                key={`st-${i}`}
                x={sx}
                y={6 + ((i * 11) % 24)}
                width={i % 3 === 0 ? 2 : 1}
                height={i % 3 === 0 ? 2 : 1}
                fill={i % 2 === 0 ? '#fef08a' : '#e0f2fe'}
                opacity="0.85"
              />
            ))}
            {/* Golden fireworks bursts */}
            {[56, 218].map((fx, fi) => (
              <g key={`fw-${fi}`}>
                <rect x={fx} y={16 + fi * 4} width="2" height="2" fill="#ffffff" />
                <rect x={fx - 6} y={14 + fi * 4} width="2" height="2" fill="#fde047" />
                <rect x={fx + 6} y={14 + fi * 4} width="2" height="2" fill="#fde047" />
                <rect x={fx - 4} y={22 + fi * 4} width="2" height="2" fill="#fbbf24" />
                <rect x={fx + 4} y={22 + fi * 4} width="2" height="2" fill="#38bdf8" />
                <rect x={fx} y={9 + fi * 4} width="2" height="2" fill="#fef08a" />
                <rect x={fx - 9} y={19 + fi * 4} width="2" height="2" fill={primary} />
                <rect x={fx + 9} y={19 + fi * 4} width="2" height="2" fill={primary} />
              </g>
            ))}
            {/* Stadium Upper Bowl + Floodlights */}
            <rect x="0" y="44" width="280" height="28" fill="#111a2e" />
            <rect x="0" y="46" width="280" height="3" fill={primary} opacity="0.6" />
            {[14, 256].map((lx) => (
              <g key={`fl-${lx}`}>
                <rect x={lx + 4} y="16" width="2" height="30" fill="#475569" />
                <rect x={lx} y="13" width="10" height="4" fill="#f8fafc" />
                <polygon
                  points={`${lx},17 ${lx + 10},17 ${lx + 42},88 ${lx - 30},88`}
                  fill="#fef08a"
                  opacity="0.08"
                />
              </g>
            ))}
            {/* Glowing Center Pitch & Golden Podium */}
            <rect x="0" y="72" width="280" height="48" fill="#0d4f2b" />
            {[0, 40, 80, 120, 160, 200, 240].map((gx) => (
              <rect key={`gr-${gx}`} x={gx} y="72" width="20" height="48" fill="#126337" opacity="0.5" />
            ))}
            {/* Golden Championship Stage */}
            <rect x="76" y="78" width="128" height="16" fill="#1e293b" />
            <rect x="76" y="78" width="128" height="2" fill="#fbbf24" />
            <rect x="86" y="82" width="108" height="6" fill={primary} />
            <rect x="86" y="88" width="108" height="2" fill={secondary} />
            {/* Confetti */}
            {[28, 64, 92, 118, 148, 174, 204, 232, 260, 46, 134, 192].map((cx, i) => (
              <rect
                key={`cf-${i}`}
                x={cx}
                y={30 + ((i * 17) % 52)}
                width="2"
                height="2"
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? primary : '#ffffff'}
                opacity="0.85"
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 2: LEAGUE CHAMPION / DOUBLE HOME STADIUM ═══ */}
        {mood === 'league_double' && (
          <>
            <rect x="0" y="0" width="280" height="68" fill="#0b182c" />
            <rect x="0" y="34" width="280" height="34" fill="#152b47" opacity="0.7" />
            {/* Stadium Stands with Club Color Banners */}
            <rect x="0" y="42" width="280" height="26" fill="#172033" />
            {[10, 42, 74, 106, 138, 170, 202, 234].map((bx, i) => (
              <g key={`bn-${i}`}>
                <rect x={bx} y="46" width="24" height="8" fill={i % 2 === 0 ? primary : secondary} opacity="0.8" />
                <rect x={bx + 4} y="56" width="16" height="3" fill="#fef08a" opacity="0.35" />
              </g>
            ))}
            {/* Floodlight beams */}
            <polygon points="34,12 46,12 104,96 0,96" fill="#fef9c3" opacity="0.07" />
            <polygon points="234,12 246,12 280,96 176,96" fill="#fef9c3" opacity="0.07" />
            <rect x="34" y="10" width="12" height="3" fill="#f8fafc" />
            <rect x="234" y="10" width="12" height="3" fill="#f8fafc" />
            {/* Emerald Pitch + Trophy Podium */}
            <rect x="0" y="68" width="280" height="52" fill="#145c34" />
            {[0, 36, 72, 108, 144, 180, 216, 252].map((gx) => (
              <rect key={`lg-${gx}`} x={gx} y="68" width="18" height="52" fill="#176d3d" opacity="0.55" />
            ))}
            <rect x="0" y="74" width="280" height="1" fill="#ffffff" opacity="0.35" />
            <rect x="92" y="80" width="96" height="14" fill="#1e293b" />
            <rect x="92" y="80" width="96" height="2" fill="#facc15" />
            <rect x="102" y="84" width="76" height="5" fill={primary} />
            {/* Ticker tape */}
            {[42, 76, 114, 152, 198, 236, 62, 176].map((tx, i) => (
              <rect
                key={`tk-${i}`}
                x={tx}
                y={26 + ((i * 19) % 44)}
                width="2"
                height="3"
                fill={i % 2 === 0 ? '#facc15' : '#f8fafc'}
                opacity="0.75"
              />
            ))}
          </>
        )}

        {/* ═══ MOOD 3: THREE-PEAT GOLDEN TUNNEL (LAST DANCE S3) ═══ */}
        {mood === 'threepeat_tunnel' && (
          <>
            <rect x="0" y="0" width="280" height="120" fill="#090c14" />
            {/* Perspective dark tunnel walls */}
            <polygon points="0,0 84,22 84,96 0,120" fill="#121826" />
            <polygon points="280,0 196,22 196,96 280,120" fill="#121826" />
            <rect x="20" y="14" width="4" height="92" fill={primary} opacity="0.5" />
            <rect x="256" y="14" width="4" height="92" fill={primary} opacity="0.5" />
            {/* Golden pitch archway opening */}
            <rect x="84" y="22" width="112" height="74" fill="#1a160c" />
            <rect x="90" y="26" width="100" height="44" fill="#fef08a" opacity="0.22" />
            <rect x="98" y="32" width="84" height="36" fill="#facc15" opacity="0.26" />
            {/* Bright emerald pitch visible through the tunnel */}
            <rect x="90" y="70" width="100" height="26" fill="#15803d" />
            <rect x="90" y="76" width="100" height="1" fill="#ffffff" opacity="0.6" />
            {/* Golden floor light reflection */}
            <polygon points="90,96 190,96 232,120 48,120" fill="#facc15" opacity="0.14" />
            <rect x="84" y="22" width="112" height="2" fill="#facc15" opacity="0.8" />
            {/* Twin gold stars overhead representing 2 consecutive titles */}
            <rect x="126" y="10" width="4" height="4" fill="#fde047" />
            <rect x="150" y="10" width="4" height="4" fill="#fde047" />
          </>
        )}

        {/* ═══ MOOD 4: NEAR MISS / SUNSET RESOLVE ═══ */}
        {mood === 'near_miss' && (
          <>
            <rect x="0" y="0" width="280" height="24" fill="#1b1430" />
            <rect x="0" y="24" width="280" height="22" fill="#4c1d3d" />
            <rect x="0" y="46" width="280" height="16" fill="#9a3412" opacity="0.85" />
            <rect x="0" y="62" width="280" height="10" fill="#d97706" opacity="0.7" />
            {/* Setting sun pixel disk */}
            <rect x="128" y="48" width="24" height="14" fill="#fde047" opacity="0.85" />
            <rect x="132" y="44" width="16" height="4" fill="#fef08a" opacity="0.7" />
            {/* Stadium silhouette */}
            <rect x="0" y="60" width="90" height="14" fill="#0f172a" />
            <rect x="190" y="60" width="90" height="14" fill="#0f172a" />
            {/* Quiet dusk training pitch */}
            <rect x="0" y="72" width="280" height="48" fill="#0f3d28" />
            {[0, 48, 96, 144, 192, 240].map((gx) => (
              <rect key={`nm-${gx}`} x={gx} y="72" width="24" height="48" fill="#145335" opacity="0.5" />
            ))}
            <rect x="0" y="80" width="280" height="1" fill="#fde68a" opacity="0.28" />
            {/* Mini goal silhouette */}
            <rect x="26" y="68" width="28" height="1" fill="#e2e8f0" opacity="0.6" />
            <rect x="26" y="68" width="1" height="14" fill="#e2e8f0" opacity="0.6" />
            <rect x="53" y="68" width="1" height="14" fill="#e2e8f0" opacity="0.6" />
          </>
        )}

        {/* ═══ MOOD 5: REBUILD / RAINY NIGHT TACTICS ROOM ═══ */}
        {mood === 'rebuild' && (
          <>
            <rect x="0" y="0" width="280" height="72" fill="#08101c" />
            <rect x="0" y="40" width="280" height="32" fill="#0f1c2e" />
            {/* Warm dawn tactics-room window on left */}
            <rect x="16" y="24" width="64" height="44" fill="#172030" />
            <rect x="16" y="24" width="64" height="2" fill={primary} />
            <rect x="24" y="34" width="20" height="16" fill="#fbbf24" opacity="0.35" />
            <rect x="50" y="34" width="20" height="16" fill="#38bdf8" opacity="0.25" />
            {/* Tactics board glow */}
            <rect x="206" y="38" width="38" height="26" fill="#1e293b" />
            <rect x="208" y="40" width="34" height="22" fill="#0f4c2a" />
            <rect x="214" y="46" width="3" height="3" fill="#facc15" />
            <rect x="226" y="50" width="3" height="3" fill="#38bdf8" />
            <rect x="234" y="45" width="3" height="3" fill="#f43f5e" />
            {/* Rainy wet pitch */}
            <rect x="0" y="72" width="280" height="48" fill="#0a2e22" />
            <rect x="0" y="76" width="280" height="1" fill="#94a3b8" opacity="0.3" />
            {/* Crisp diagonal rain pixels */}
            {[18, 42, 68, 94, 122, 148, 174, 202, 230, 258, 32, 84, 136, 188, 244].map((rx, i) => (
              <rect
                key={`rn-${i}`}
                x={rx}
                y={10 + ((i * 23) % 78)}
                width="1"
                height="6"
                fill="#93c5fd"
                opacity="0.38"
              />
            ))}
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
