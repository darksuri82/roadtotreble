import type { ReactNode } from 'react';
import {
  standInSpritePlayer,
  type MatchSpriteArtInput,
  type MatchSpritePlayer,
} from '../../../engine/matchSpriteArt';
import type { ManagerEventSceneId } from '../../../types/condition';
import { MatchPlayerFigure } from '../MatchFigures';
import { getPixelTrophyRects } from '../PixelTrophySvg';
import { FENCE_PALETTE, paintFanFence } from './fanFence';
import type { ScenePlane } from './sceneTypes';

/**
 * What one event needs to see in the room it takes place in. Its text points at people and things ("that child at
 * the front", "the space behind the defence"), so they stand in the picture: players as frames of the match
 * sprite, the rest as flat pixels on the 360x144 grid of the room. Rooms painted on a canvas have their own
 * variants in sceneArts.
 */
type Pose = Pick<MatchSpriteArtInput, 'action' | 'frame' | 'view' | 'faceMood'>;

interface CastMember {
  /** the player the event is about, or the number of a stand-in */
  who: 'subject' | number;
  x: number;
  footY: number;
  pose: Pose;
  flip?: boolean;
  isGk?: boolean;
  /** grey hair: one of the old hands */
  senior?: boolean;
}

interface Colours {
  primary: string;
  secondary: string;
}

interface Staging {
  /** in front of the manager instead of behind him */
  plane?: ScenePlane;
  behind?: (c: Colours) => ReactNode;
  cast?: readonly CastMember[];
  over?: (c: Colours) => ReactNode;
}

const SIDE: Pose = { action: 'idle', view: 0 };
const FRONT: Pose = { action: 'idle', view: 3 };
const BACK: Pose = { action: 'idle', view: 4 };
const DOWN: Pose = { action: 'idle', view: 3, faceMood: 'dejected' };
const SORRY: Pose = { action: 'mate_hand_raise_sorry', frame: 3, view: 1, faceMood: 'dejected' };
const PALMS: Pose = { action: 'react_innocent_palms', frame: 3, view: 3, faceMood: 'dejected' };
const PARTY: Pose = { action: 'celebrate', frame: 7, view: 3 };
const SLIDE: Pose = { action: 'celebrate_knee_slide', frame: 3, view: 1 };
const CLAP: Pose = { action: 'mate_clap_encourage', frame: 3, view: 3 };

const OURS = '#38bdf8';
const THEIRS = '#facc15';
const CHALK = '#dcfce7';

function Dots({ at, fill, size = 5 }: { at: readonly (readonly [number, number])[]; fill: string; size?: number }) {
  return at.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={size} height={size} fill={fill} />);
}

/** a stepped line of single pixels: arrows and runs on the screens */
function Trail({ from, to, fill, gap = 3 }: { from: readonly [number, number]; to: readonly [number, number]; fill: string; gap?: number }) {
  const steps = Math.floor(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) / gap);
  return Array.from({ length: steps + 1 }, (_, i) => (
    <rect
      key={i}
      x={Math.round(from[0] + ((to[0] - from[0]) * i) / Math.max(1, steps))}
      y={Math.round(from[1] + ((to[1] - from[1]) * i) / Math.max(1, steps))}
      width="2"
      height="2"
      fill={fill}
    />
  ));
}

const PlayBall = ({ x, y }: { x: number; y: number }) => (
  <g>
    <rect x={x - 1} y={y - 1} width="5" height="5" fill="#0b1020" />
    <rect x={x} y={y} width="3" height="3" fill="#ffffff" />
  </g>
);

/** the stretch of grass nobody is guarding, with an arrow as long as it is wide */
function EmptySpace({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const mid = y + Math.floor(h / 2);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#7f1d1d" />
      {Array.from({ length: Math.floor(w / 6) }, (_, i) => (
        <g key={i}>
          <rect x={x + 1 + i * 6} y={y} width="3" height="1" fill="#fb7185" />
          <rect x={x + 1 + i * 6} y={y + h - 1} width="3" height="1" fill="#fb7185" />
        </g>
      ))}
      <path
        fill="#ffffff"
        d={`M${x + 3} ${mid}h${w - 6}v2h-${w - 6}zM${x + 5} ${mid - 2}h2v6h-2zM${x + 7} ${mid - 3}h1v8h-1zM${x + w - 7} ${mid - 2}h2v6h-2zM${x + w - 8} ${mid - 3}h1v8h-1z`}
      />
    </g>
  );
}

/** the pitch on a screen: our goal on the left */
function ScreenPitch({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children?: ReactNode }) {
  const box = Math.round(h * 0.52);
  const boxY = y + Math.floor((h - box) / 2);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#0e3c26" />
      <rect x={x + w / 2 - 1} y={y} width="2" height={h} fill={CHALK} opacity="0.45" />
      {[x, x + w - 16].map((bx) => (
        <path key={bx} d={`M${bx} ${boxY}h16v1h-16zM${bx} ${boxY + box - 1}h16v1h-16zM${bx} ${boxY}h1v${box}h-1zM${bx + 15} ${boxY}h1v${box}h-1z`} fill={CHALK} opacity="0.45" />
      ))}
      {children}
    </g>
  );
}

const STUDIO = { x: 58, y: 30, w: 108, h: 62 };
/** wall behind the screen: hides the outline of the usual line-up board */
const StudioWall = () => <rect x="57" y="30" width="110" height="62" fill="#0e1b30" />;
const VIDEO = { x: 54, y: 26, w: 252, h: 64 };

function Seats({ at, y, w, h, fill, trim }: { at: readonly number[]; y: number; w: number; h: number; fill: string; trim: string }) {
  return at.map((cx) => (
    <g key={cx}>
      <rect x={cx - w / 2 - 1} y={y - 1} width={w + 2} height={h + 1} fill="#070a14" />
      <rect x={cx - w / 2} y={y} width={w} height={h} fill={fill} />
      <rect x={cx - w / 2} y={y} width={w} height="2" fill={trim} />
    </g>
  ));
}

/** the four seat backs of the coach, drawn again over whoever sits in them */
const busSeats = ({ primary, secondary }: Colours) =>
  [18, 66, 250, 298].map((x) => (
    <g key={x}>
      <rect x={x} y="72" width="40" height="52" fill="#1e293b" />
      <rect x={x + 4} y="76" width="32" height="14" fill={primary} />
      <rect x={x + 12} y="81" width="16" height="4" fill={secondary} />
      <rect x={x + 2} y="94" width="36" height="26" fill="#0f172a" />
    </g>
  ));
const BUS_X = [38, 86, 270, 318] as const;
const BUS_FOOT = 99;

const VIDEO_SEATS = [45, 89, 133, 225, 269] as const;
const videoSeats = () => <Seats at={VIDEO_SEATS} y={108} w={34} h={26} fill="#1e1b4b" trim="#312e6b" />;
const LOUNGE_FOOT = 116;

function Bottle({ x, y, lying = false }: { x: number; y: number; lying?: boolean }) {
  return lying ? (
    <path d={`M${x} ${y}h9v4h-9zM${x + 9} ${y + 1}h2v2h-2z`} fill="#7dd3fc" />
  ) : (
    <g>
      <path d={`M${x} ${y}h4v9h-4zM${x + 1} ${y - 2}h2v2h-2z`} fill="#7dd3fc" />
      <rect x={x} y={y + 3} width="4" height="3" fill="#f8fafc" />
    </g>
  );
}

const STAGINGS: Partial<Record<ManagerEventSceneId, Readonly<Record<string, Staging>>>> = {
  tv_broadcast_studio: {
    // the same move three times over
    pc_team_13_tactic_predictable: {
      behind: () => (
        <g>
          <StudioWall />
          {[58, 95, 132].map((x) => (
            <g key={x}>
              <rect x={x} y="30" width="34" height="62" fill="#0e3c26" />
              <path d={`M${x + 11} 30h12v2h-12zM${x + 7} 32h1v10h-1zM${x + 26} 32h1v10h-1zM${x + 7} 42h20v1h-20z`} fill={CHALK} opacity="0.6" />
              <Trail from={[x + 6, 80]} to={[x + 6, 52]} fill={THEIRS} />
              <Trail from={[x + 6, 52]} to={[x + 17, 36]} fill={THEIRS} />
              <Dots at={[[x + 4, 81]]} fill={OURS} />
              <Dots at={[[x + 15, 33]]} fill="#fb7185" />
            </g>
          ))}
        </g>
      ),
    },
    // everyone is up the pitch: if the ball is lost here, there is no one behind it
    pc_team_19_tv_tactics_debate: {
      behind: () => (
        <ScreenPitch {...STUDIO}>
          <EmptySpace x={75} y={36} w={42} h={50} />
          <Dots at={[[62, 58], [122, 38], [126, 52], [123, 66], [130, 80], [142, 44], [144, 72]]} fill={OURS} />
          <Dots at={[[119, 58], [137, 58], [151, 58]]} fill={THEIRS} />
          <PlayBall x={127} y={60} />
        </ScreenPitch>
      ),
    },
    // the goal frozen one pass before it: the line is up and their striker is through
    pc_group_11_df_high_line_risk: {
      behind: () => (
        <ScreenPitch {...STUDIO}>
          <EmptySpace x={75} y={36} w={38} h={50} />
          <Dots at={[[62, 58], [116, 37], [118, 50], [117, 65], [115, 79]]} fill={OURS} />
          <Dots at={[[104, 43], [138, 58], [144, 38]]} fill={THEIRS} />
          <PlayBall x={99} y={45} />
        </ScreenPitch>
      ),
    },
    // shots in red in front of the goal, the one that went in in green
    pc_team_23_xg_clinical_studio: {
      behind: () => (
        <g>
          <StudioWall />
          <rect x={STUDIO.x} y={STUDIO.y} width={STUDIO.w} height={STUDIO.h} fill="#0e3c26" />
          <path d="M106 34h60v1h-60zM106 87h60v1h-60zM106 34h1v54h-1zM144 46h22v1h-22zM144 75h22v1h-22zM144 46h1v30h-1z" fill={CHALK} opacity="0.55" />
          <rect x="163" y="51" width="3" height="20" fill="#ffffff" />
          <Dots
            at={[[112, 42], [118, 60], [122, 76], [127, 50], [131, 66], [134, 40], [137, 56], [138, 80], [147, 50], [148, 62], [153, 70], [155, 55]]}
            fill="#ef4444"
          />
          <Dots at={[[145, 68]]} fill="#4ade80" />
        </g>
      ),
    },
    // five experts, five ballots
    pc_group_10_mf_tempo_control: {
      behind: () => (
        <g>
          <StudioWall />
          <rect x={STUDIO.x} y={STUDIO.y} width={STUDIO.w} height={STUDIO.h} fill="#0a1324" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <rect x={62 + i * 21} y="38" width="16" height="22" fill={i < 4 ? THEIRS : OURS} />
              <path d={`M${65 + i * 21} 48h2v2h-2zM${67 + i * 21} 50h2v2h-2zM${69 + i * 21} 48h2v2h-2zM${71 + i * 21} 46h2v2h-2zM${73 + i * 21} 44h2v2h-2z`} fill="#0b1020" />
            </g>
          ))}
          <rect x="62" y="72" width="79" height="8" fill={THEIRS} />
          <rect x="142" y="72" width="20" height="8" fill={OURS} />
        </g>
      ),
    },
  },

  video_analysis_room: {
    // the ball is loose in front of our goal and there is a hole beside it
    lr_team_12_video_room_conceded: {
      behind: () => (
        <ScreenPitch {...VIDEO}>
          <EmptySpace x={88} y={42} w={34} h={18} />
          <Dots at={[[58, 54], [80, 36], [78, 66], [126, 44], [132, 62]]} fill={OURS} size={6} />
          <Dots at={[[94, 64], [112, 34], [150, 50]]} fill={THEIRS} size={6} />
          <PlayBall x={88} y={66} />
        </ScreenPitch>
      ),
      cast: VIDEO_SEATS.map((x, i) => ({ who: i, x, footY: 132, pose: BACK })),
      over: videoSeats,
    },
    // nothing is playing yet, and nobody faces the screen
    lr_team_18_heavy_loss_video_reset: {
      behind: () => (
        <g>
          <rect x={VIDEO.x} y={VIDEO.y} width={VIDEO.w} height={VIDEO.h} fill="#0b1020" />
          <path d="M172 46h4v24h-4zM176 48h4v20h-4zM180 51h4v14h-4zM184 54h4v8h-4zM188 56h3v4h-3z" fill="#e2e8f0" />
          <rect x="64" y="92" width="232" height="4" fill="#0f172a" />
          <rect x="62" y="90" width="4" height="8" fill="#ffffff" />
          <rect x="206" y="90" width="4" height="8" fill="#111827" />
          <rect x="206" y="92" width="4" height="4" fill="#0f172a" />
        </g>
      ),
      cast: VIDEO_SEATS.map((x, i) => ({ who: i, x, footY: 132, pose: DOWN })),
      over: videoSeats,
    },
    // ball lost up there, their men already at our box, our midfield still on the way back
    lr_pos_06_mf_transition_warning: {
      behind: () => (
        <ScreenPitch {...VIDEO}>
          <Trail from={[222, 44]} to={[176, 44]} fill={OURS} gap={6} />
          <Trail from={[228, 58]} to={[180, 58]} fill={OURS} gap={6} />
          <Trail from={[222, 74]} to={[176, 74]} fill={OURS} gap={6} />
          <Dots at={[[58, 54], [84, 40], [84, 68], [224, 42], [230, 56], [224, 72]]} fill={OURS} size={6} />
          <Dots at={[[100, 46], [104, 62], [122, 54]]} fill={THEIRS} size={6} />
          <PlayBall x={96} y={56} />
        </ScreenPitch>
      ),
    },
    // a corner: everyone has his man, except for one
    lr_group_15_df_setpiece_focus: {
      behind: () => (
        <ScreenPitch {...VIDEO}>
          <Trail from={[56, 28]} to={[84, 40]} fill="#ffffff" gap={5} />
          <Dots at={[[58, 54], [72, 44], [78, 62], [92, 50], [66, 72]]} fill={OURS} size={6} />
          <Dots at={[[79, 44], [85, 62], [99, 50], [90, 74]]} fill={THEIRS} size={6} />
          <path d="M86 70h14v1h-14zM86 83h14v1h-14zM86 70h1v14h-1zM99 70h1v14h-1z" fill="#fb7185" />
          <PlayBall x={56} y={28} />
        </ScreenPitch>
      ),
    },
  },

  press_rainy_pitch: {
    pc_player_13_rainy_hero_comeback: {
      cast: [{ who: 'subject', x: 92, footY: 117, pose: CLAP }],
      over: () => (
        <g>
          <PlayBall x={112} y={113} />
          {[[78, 60], [101, 74], [88, 96], [112, 84]].map(([x, y]) => (
            <path key={x} d={`M${x} ${y}h1v5h-1zM${x - 1} ${y + 5}h1v5h-1z`} fill="#7dd3fc" opacity="0.6" />
          ))}
        </g>
      ),
    },
  },

  fan_open_training: {
    pc_team_14_home_atmosphere: { behind: (c) => <FanFence {...c} /> },
  },

  locker_home: {
    lr_pos_10_df_conceded_fix: {
      cast: [
        { who: 0, x: 45, footY: 122, pose: SORRY },
        { who: 5, x: 74, footY: 118, pose: { ...DOWN, view: 1 }, isGk: true },
        { who: 3, x: 102, footY: 122, pose: SORRY, flip: true },
      ],
    },
  },

  locker_prematch_tactics: {
    // the youngest on his fourth bottle: it is in the hand he lifts, the empty ones stand by his boots
    lr_team_02_big_match_hype: {
      cast: [{ who: 1, x: 150, footY: 121, pose: { action: 'react_fist_clench', frame: 1, view: 3, faceMood: 'dejected' } }],
      over: () => (
        <g>
          <Bottle x={135} y={81} />
          <Bottle x={176} y={111} />
          <Bottle x={184} y={111} />
          <Bottle x={192} y={116} lying />
        </g>
      ),
    },
    lr_pos_03_fw_counter_plan: {
      cast: [
        { who: 0, x: 112, footY: 120, pose: SIDE },
        { who: 2, x: 150, footY: 122, pose: BACK },
        { who: 4, x: 188, footY: 120, pose: SIDE, flip: true },
      ],
    },
    lr_pos_05_mf_possession_war: {
      cast: [
        { who: 5, x: 112, footY: 120, pose: BACK },
        { who: 3, x: 152, footY: 122, pose: BACK },
        { who: 2, x: 192, footY: 120, pose: BACK },
      ],
    },
  },

  celebration_locker: {
    lr_plr_04_mom_celebration: {
      cast: [{ who: 'subject', x: 205, footY: 120, pose: PARTY }],
      over: () => <WetTrophy x={226} base={86} />,
    },
    lr_team_08_comeback_celebration: {
      cast: [
        { who: 2, x: 196, footY: 120, pose: { ...PALMS, faceMood: 'joy' } },
        { who: 6, x: 288, footY: 119, pose: PARTY },
      ],
      over: ({ primary }) => <Speaker x={206} y={74} primary={primary} />,
    },
    // two of the back line at the door; whoever draws the next stroke stands in front of the others
    lr_pos_09_df_clean_sheet_reward: {
      behind: () => <TallyDoor />,
      cast: [
        { who: 3, x: 190, footY: 120, pose: { ...CLAP, view: 1, faceMood: 'joy' } },
        { who: 0, x: 231, footY: 120, pose: { action: 'mate_hand_raise_sorry', frame: 3, view: 4 } },
      ],
    },
    lr_pos_04_fw_finishing_party: {
      cast: [
        { who: 4, x: 190, footY: 120, pose: SLIDE },
        { who: 1, x: 288, footY: 119, pose: PARTY },
      ],
    },
  },

  // behind the desk: in front of it he hangs before the drawers on a phone, where the picture goes on below his boots
  manager_office: {
    lr_plr_05_bench_unhappy_talk: {
      cast: [{ who: 'subject', x: 74, footY: 110, pose: { ...SIDE, faceMood: 'dejected' } }],
    },
    lr_plr_11_captain_leadership: {
      cast: [{ who: 'subject', x: 74, footY: 110, pose: SIDE }],
    },
  },

  team_bus_away: {
    lr_team_11_away_bus_rally: {
      cast: BUS_X.map((x, i) => ({ who: i, x, footY: BUS_FOOT, pose: SIDE, flip: x < 180 })),
      over: busSeats,
    },
    pc_team_24_away_bus_hostile: {
      cast: BUS_X.map((x, i) => ({ who: i, x, footY: BUS_FOOT, pose: BACK })),
      over: (c) => (
        <>
          {busSeats(c)}
          <DoorMicrophone {...c} />
        </>
      ),
    },
    // the seat next to him is the empty one
    lr_player_17_away_bus_ace_chat: {
      cast: [
        { who: 0, x: BUS_X[0], footY: BUS_FOOT, pose: BACK },
        { who: 3, x: BUS_X[1], footY: BUS_FOOT, pose: BACK },
        { who: 'subject', x: BUS_X[2], footY: BUS_FOOT, pose: FRONT },
      ],
      over: busSeats,
    },
    lr_team_09_midseason_team_dinner: {
      cast: [
        { who: 1, x: BUS_X[0], footY: BUS_FOOT, pose: SIDE, senior: true },
        { who: 4, x: BUS_X[1], footY: BUS_FOOT, pose: SIDE, flip: true, senior: true },
        { who: 0, x: BUS_X[2], footY: BUS_FOOT, pose: SIDE },
        { who: 2, x: BUS_X[3], footY: BUS_FOOT, pose: SIDE, flip: true },
      ],
      over: busSeats,
    },
  },

  team_charter_lounge: {
    // the old hands on one sofa, the young ones on the other
    lr_team_09_midseason_team_dinner: {
      cast: [
        { who: 1, x: 48, footY: LOUNGE_FOOT, pose: SIDE, senior: true },
        { who: 4, x: 88, footY: LOUNGE_FOOT, pose: SIDE, flip: true, senior: true },
        { who: 0, x: 243, footY: LOUNGE_FOOT, pose: SIDE },
        { who: 2, x: 277, footY: LOUNGE_FOOT, pose: FRONT },
        { who: 3, x: 311, footY: LOUNGE_FOOT, pose: SIDE, flip: true },
      ],
      over: ({ primary }) => (
        <>
          <Seats at={[68]} y={90} w={84} h={28} fill="#1e293b" trim={primary} />
          <Seats at={[277]} y={90} w={108} h={28} fill="#1e293b" trim={primary} />
        </>
      ),
    },
  },
};

/** the prize in his raised hand with its lid off, because everybody keeps filling it with water */
function WetTrophy({ x, base }: { x: number; base: number }) {
  const { cols, rows, rects } = getPixelTrophyRects('cup');
  const lid = 4;
  return (
    <g transform={`translate(${x - cols / 2} ${base - rows})`}>
      {rects
        .filter((r) => r.y > lid)
        .map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
        ))}
      <rect x="7" y="4" width="10" height="2" fill="#38bdf8" />
      <rect x="8" y="3" width="4" height="1" fill="#e0f2fe" />
      {[[4, 0], [10, -3], [16, 0], [20, 4], [1, 5]].map(([dx, dy]) => (
        <rect key={dx} x={dx} y={dy} width="2" height="3" fill="#7dd3fc" />
      ))}
    </g>
  );
}

/** the door of the locker room, with a chalk stroke for every clean sheet */
function TallyDoor() {
  return (
    <g>
      <rect x="206" y="24" width="54" height="92" fill="#05080f" />
      <rect x="209" y="27" width="48" height="89" fill="#334155" />
      <rect x="209" y="27" width="48" height="2" fill="#64748b" />
      <rect x="209" y="27" width="2" height="89" fill="#475569" />
      <rect x="213" y="92" width="40" height="18" fill="#1e293b" />
      <rect x="250" y="80" width="4" height="8" fill="#fbbf24" />
      {[212, 217, 222, 227, 232, 247].map((x, i) => (
        <rect key={x} x={x} y={i % 2 ? 62 : 64} width="2" height="12" fill="#f8fafc" />
      ))}
    </g>
  );
}

/** the captain's speaker, carried on the shoulder */
function Speaker({ x, y, primary }: { x: number; y: number; primary: string }) {
  return (
    <g>
      <rect x={x} y={y} width="30" height="18" fill="#05080f" />
      <rect x={x + 1} y={y + 1} width="28" height="16" fill="#334155" />
      <rect x={x + 1} y={y + 1} width="28" height="3" fill={primary} />
      {[3, 18].map((dx) => (
        <g key={dx}>
          <rect x={x + dx} y={y + 6} width="9" height="9" fill="#05080f" />
          <rect x={x + dx + 2} y={y + 8} width="5" height="5" fill="#94a3b8" />
          <rect x={x + dx + 3} y={y + 9} width="3" height="3" fill="#1e293b" />
        </g>
      ))}
      <path d={`M${x + 34} ${y + 1}h2v8h-2zM${x + 32} ${y + 8}h4v3h-4zM${x + 36} ${y + 2}h3v2h-3zM${x + 42} ${y - 7}h2v7h-2zM${x + 40} ${y - 1}h4v3h-4z`} fill="#fde047" />
    </g>
  );
}

/** a reporter's hand coming in through the door with a microphone */
function DoorMicrophone({ primary }: Colours) {
  return (
    <g>
      <path d="M232 144l-14-30 8-5 24 35z" fill="#1f2937" shapeRendering="crispEdges" />
      <rect x="213" y="106" width="10" height="8" fill="#05080f" />
      <rect x="214" y="107" width="8" height="6" fill="#d29a77" />
      <rect x="211" y="98" width="5" height="12" fill="#94a3b8" />
      <rect x="207" y="89" width="11" height="10" fill="#05080f" />
      <rect x="208" y="90" width="9" height="8" fill={primary} />
      <rect x="208" y="82" width="8" height="8" fill="#475569" />
      <rect x="209" y="83" width="3" height="3" fill="#94a3b8" />
    </g>
  );
}

let fence: ReadonlyMap<string, string> | undefined;

function FanFence({ primary, secondary }: Colours) {
  fence ??= paintFanFence().bake();
  const club: Record<string, string> = { P: primary, '+': primary, p: primary, S: secondary, s: secondary };
  return (
    <g data-fan-fence>
      {/* the feet of the two flags that stood where the fence is now */}
      <rect x="62" y="110" width="2" height="6" fill="#15803d" />
      <rect x="294" y="110" width="2" height="6" fill="#169444" />
      {[...fence].map(([ink, d]) => (
        <path key={ink} d={d} fill={FENCE_PALETTE[ink] ?? club[ink]} />
      ))}
    </g>
  );
}

/** brass door plates for the back four, lined up on the studio desk (the desk has a grid of its own) */
export function StudioDoorPlates() {
  return [66, 90, 146, 170].map((x) => (
    <g key={x}>
      <rect x={x} y="7" width="21" height="11" fill="#3f2a0c" />
      <rect x={x + 1} y="8" width="19" height="9" fill="#d9a441" />
      <rect x={x + 1} y="8" width="19" height="1" fill="#fde68a" />
      <rect x={x + 4} y="11" width="13" height="1" fill="#3f2a0c" />
      <rect x={x + 6} y="14" width="9" height="1" fill="#3f2a0c" />
    </g>
  ));
}

function figureOf(member: CastMember, subject: MatchSpritePlayer | undefined): MatchSpritePlayer {
  if (member.who === 'subject') return subject ?? standInSpritePlayer('squad-0');
  const standIn = standInSpritePlayer(`squad-${member.who}`, member.isGk);
  return member.senior ? { ...standIn, id: `${standIn.id}-senior`, appearance: { ...standIn.appearance, hairColor: 'gray' } } : standIn;
}

interface SceneStagingProps extends Colours {
  sceneId: ManagerEventSceneId;
  eventId?: string;
  plane: ScenePlane;
  subject?: MatchSpritePlayer;
}

export function SceneStaging({ sceneId, eventId, plane, primary, secondary, subject }: SceneStagingProps) {
  const staging = eventId ? STAGINGS[sceneId]?.[eventId] : undefined;
  if (!staging || (staging.plane ?? 'back') !== plane) return null;
  const colours = { primary, secondary };
  return (
    <svg
      viewBox="0 0 360 144"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp absolute inset-0 h-full w-full"
      data-scene-staging={eventId}
      aria-hidden="true"
    >
      {staging.behind?.(colours)}
      {staging.cast?.map((member) => (
        <MatchPlayerFigure
          key={member.x}
          x={member.x}
          footY={member.footY}
          player={figureOf(member, subject)}
          kitPrimary={primary}
          kitSecondary={secondary}
          flip={member.flip}
          {...member.pose}
        />
      ))}
      {staging.over?.(colours)}
    </svg>
  );
}
