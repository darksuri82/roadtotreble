import type { ManagerAvatarConfig } from '../../types/game';
import type {
  StoryIntroSlide,
  StoryPixelBackdropId,
  StoryPixelCharacterSpec,
} from '../../types/storyMode';
import { toMatchSpritePlayer } from '../../engine/matchSpriteArt';
import { resolveGkPrimaryColor } from '../../engine/pitchPixelSprites';
import { ManagerFigure, MatchPlayerFigure } from '../common/MatchFigures';
import { getHexColorLuminance } from '../common/PixelManagerAvatar';
import { getPixelTrophyRects } from '../common/PixelTrophySvg';

interface StoryPixelSceneSvgProps {
  backdrop: StoryPixelBackdropId;
  /** Whose ground a chapter without a stadium of its own is drawn at; 'neutral' for a final elsewhere. */
  homeGround?: StoryPixelBackdropId | 'neutral';
  characters: StoryPixelCharacterSpec[];
  clubPrimary?: string;
  clubSecondary?: string;
  /** the scenario's own manager, the same face as on its card and setup screen */
  managerAvatar?: ManagerAvatarConfig;
  trophy?: StoryIntroSlide['trophy'];
}

/** chapters about a way of playing or a prize: they take the club's own stadium */
const GROUNDLESS: ReadonlySet<StoryPixelBackdropId> = new Set(['counter_sprint', 'underdog_crown', 'three_lungs_engine']);

/** line the players' boots and the plinth stand on */
const GROUND_Y = 121;

export const STORY_PIXEL_BACKDROP_IDS: readonly StoryPixelBackdropId[] = [
  'king_power_night',
  'counter_sprint',
  'underdog_crown',
  'old_trafford_night',
  'three_lungs_engine',
  'moscow_rain_final',
  'white_hart_lane',
  'highbury_unbeaten',
  'calderon_fortress',
  'bayarena_unbeaten',
  'san_siro_treble',
];

const W = 360;
const H = 144;
const O = '#0e1018';

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function lcg(seedStr: string): () => number {
  let s = (hashSeed(seedStr) || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function tintHex(hex: string, mixWhite: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clampByte(((n >> 16) & 255) * (1 - mixWhite) + 255 * mixWhite);
  const g = clampByte(((n >> 8) & 255) * (1 - mixWhite) + 255 * mixWhite);
  const b = clampByte((n & 255) * (1 - mixWhite) + 255 * mixWhite);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function DitherSeam({ y, upper, lower }: { y: number; upper: string; lower: string }) {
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

function renderBackdrop(
  backdrop: StoryPixelBackdropId,
  ground: StoryPixelBackdropId | 'neutral',
  clubColor: string,
  clubSecondary: string,
) {
  const isMoscowRain = backdrop === 'moscow_rain_final';
  const isCounter = backdrop === 'counter_sprint';
  const isLungs = backdrop === 'three_lungs_engine';
  const isSanSiro = ground === 'san_siro_treble';
  const isHighbury = ground === 'highbury_unbeaten';
  const isOldTrafford = ground === 'old_trafford_night';
  const isKingPower = ground === 'king_power_night';
  const isWhiteHartLane = ground === 'white_hart_lane';
  const isCalderon = ground === 'calderon_fortress';
  const isBayArena = ground === 'bayarena_unbeaten';

  const warmNight =
    backdrop === 'old_trafford_night' ||
    backdrop === 'calderon_fortress' ||
    backdrop === 'bayarena_unbeaten';

  const skyBands = warmNight
    ? [
        { y: 0, h: 16, c: '#11070d' },
        { y: 16, h: 16, c: '#1f0d17' },
        { y: 32, h: 16, c: '#301624' },
        { y: 48, h: 14, c: '#1b1d30' },
      ]
    : isMoscowRain
      ? [
          { y: 0, h: 16, c: '#050a14' },
          { y: 16, h: 16, c: '#0a1426' },
          { y: 32, h: 16, c: '#10203a' },
          { y: 48, h: 14, c: '#142642' },
        ]
      : isSanSiro
        ? [
            { y: 0, h: 16, c: '#050b1c' },
            { y: 16, h: 16, c: '#0a1634' },
            { y: 32, h: 16, c: '#10234d' },
            { y: 48, h: 14, c: '#152b59' },
          ]
        : [
            { y: 0, h: 16, c: '#060c1b' },
            { y: 16, h: 16, c: '#0c1730' },
            { y: 32, h: 16, c: '#122244' },
            { y: 48, h: 14, c: '#16284d' },
          ];

  const rnd = lcg(`story-bg-${backdrop}`);
  const stars = Array.from({ length: 28 }, (_, i) => ({
    x: Math.floor(6 + rnd() * (W - 12)),
    y: Math.floor(3 + rnd() * 34),
    big: rnd() > 0.86,
    c: i % 3 === 0 ? '#fde68a' : '#cbd5e1',
  }));
  const crowdDots: { x: number; y: number; c: string }[] = [];
  const crowdPal = [clubColor, clubSecondary, '#94a3b8', '#475569', clubColor];
  for (let yy = 52; yy < 80; yy += 2) {
    const off = ((yy - 52) / 2) % 2 === 0 ? 0 : 1;
    for (let xx = 8 + off; xx < W - 8; xx += 3) {
      if (rnd() > 0.6) continue;
      crowdDots.push({ x: xx, y: yy, c: crowdPal[Math.floor(rnd() * crowdPal.length)] });
    }
  }

  return (
    <g>
      {skyBands.map((b) => (
        <rect key={b.y} x={0} y={b.y} width={W} height={b.h} fill={b.c} />
      ))}
      {skyBands.slice(1).map((b, i) => (
        <DitherSeam key={`sd-${b.y}`} y={b.y} upper={skyBands[i].c} lower={b.c} />
      ))}

      {/* Fine 1px starfield */}
      {!isMoscowRain &&
        stars.map((s, i) =>
          s.big ? (
            <g key={i} opacity={0.8}>
              <rect x={s.x} y={s.y - 1} width={1} height={3} fill={s.c} />
              <rect x={s.x - 1} y={s.y} width={3} height={1} fill={s.c} />
            </g>
          ) : (
            <rect key={i} x={s.x} y={s.y} width={1} height={1} fill={s.c} opacity={0.65} />
          ),
        )}

      {/* ─── Iconic Stadium Roofline & Landmark Silhouettes (All 7 Venues) ─── */}

      {/* San Siro: Twin concrete corner spiral towers + iconic crimson box girder */}
      {isSanSiro && (
        <g>
          {[32, 314].map((tx) => (
            <g key={`ss-${tx}`}>
              <rect x={tx} y={14} width={14} height={68} fill="#1e293b" />
              <rect x={tx + 1} y={15} width={12} height={66} fill="#334155" />
              {[20, 28, 36, 44, 52, 60, 68].map((ry) => (
                <rect key={`sr-${ry}`} x={tx + 1} y={ry} width={12} height={2} fill="#0f172a" />
              ))}
            </g>
          ))}
          <rect x={28} y={38} width={304} height={5} fill="#991b1b" />
          <rect x={28} y={38} width={304} height={1} fill="#ef4444" />
        </g>
      )}

      {/* BayArena: Circular silver canopy ring + crimson support struts */}
      {isBayArena && (
        <g>
          <rect x={28} y={37} width={304} height={2} fill="#cbd5e1" />
          <rect x={16} y={39} width={328} height={2} fill="#94a3b8" />
          <rect x={8} y={41} width={344} height={3} fill="#475569" />
          {[56, 118, 180, 242, 304].map((bx) => (
            <rect key={`ba-${bx}`} x={bx} y={39} width={2} height={8} fill="#dc2626" />
          ))}
        </g>
      )}

      {/* Highbury: Art Deco East Stand stepped pediment & iconic Clock End clock */}
      {isHighbury && (
        <g>
          <rect x={144} y={32} width={72} height={12} fill="#7f1d1d" />
          <rect x={146} y={34} width={68} height={8} fill="#e2e8f0" opacity={0.22} />
          <rect x={172} y={33} width={16} height={10} fill="#0f172a" />
          <rect x={174} y={34} width={12} height={8} fill="#fef3c7" />
          <rect x={179} y={35} width={1} height={4} fill="#0f172a" />
          <rect x={179} y={38} width={4} height={1} fill="#0f172a" />
        </g>
      )}

      {/* White Hart Lane: Crisp white/navy gable roof trusses */}
      {isWhiteHartLane && (
        <g>
          {[48, 114, 180, 246, 312].map((wx) => (
            <g key={`whl-${wx}`}>
              <rect x={wx - 12} y={40} width={24} height={2} fill="#e2e8f0" />
              <rect x={wx - 6} y={38} width={12} height={2} fill="#f8fafc" />
              <rect x={wx - 1} y={35} width={2} height={3} fill="#fbbf24" />
            </g>
          ))}
        </g>
      )}

      {/* Old Trafford: Stretford End red cantilever + glass upper facade */}
      {isOldTrafford && (
        <g>
          <rect x={18} y={36} width={324} height={4} fill="#991b1b" />
          <rect x={18} y={36} width={324} height={1} fill="#ef4444" />
          <rect x={30} y={40} width={300} height={4} fill="#1e293b" />
          {[60, 120, 180, 240, 300].map((ox) => (
            <rect key={`ot-${ox}`} x={ox} y={37} width={2} height={7} fill="#f8fafc" opacity={0.45} />
          ))}
        </g>
      )}

      {/* King Power: Curved royal-blue cantilever bowl with gold trim */}
      {isKingPower && (
        <g>
          <rect x={24} y={38} width={312} height={3} fill="#1d4ed8" />
          <rect x={12} y={41} width={336} height={3} fill="#1e40af" />
          <rect x={24} y={38} width={312} height={1} fill="#fbbf24" opacity={0.85} />
        </g>
      )}

      {/* Luzhniki Moscow: Monumental classical gold-trimmed arches */}
      {isMoscowRain && (
        <g>
          <rect x={12} y={36} width={336} height={4} fill="#1e293b" />
          <rect x={12} y={36} width={336} height={1} fill="#eab308" opacity={0.75} />
          {[36, 84, 132, 180, 228, 276, 324].map((mx) => (
            <rect key={`mz-${mx}`} x={mx - 8} y={40} width={16} height={4} fill="#334155" />
          ))}
        </g>
      )}

      {/* Main Stadium Fascia Beam */}
      <rect
        x={4}
        y={44}
        width={W - 8}
        height={3}
        fill={
          isSanSiro
            ? '#991b1b'
            : isOldTrafford || isBayArena
              ? '#b91c1c'
              : isKingPower
                ? '#1d4ed8'
                : isWhiteHartLane
                  ? '#cbd5e1'
                  : isCalderon
                    ? '#dc2626'
                    : '#243248'
        }
      />
      {isCalderon && (
        <g>
          {[24, 72, 120, 168, 216, 264, 312].map((cx) => (
            <rect key={cx} x={cx} y={44} width={20} height={3} fill="#f1f5f9" />
          ))}
        </g>
      )}
      {isWhiteHartLane && (
        <rect x={12} y={46} width={W - 24} height={1} fill="#1e3a8a" />
      )}
      <rect x={8} y={47} width={W - 16} height={2} fill="#0e1626" />
      {isHighbury && (
        <g opacity={0.78}>
          {[40, 100, 160, 200, 260, 320].map((hx) => (
            <g key={hx}>
              <rect x={hx} y={44} width={4} height={38} fill="#7f1d1d" />
              <rect x={hx + 1} y={44} width={1} height={38} fill="#e2e8f0" opacity={0.35} />
            </g>
          ))}
        </g>
      )}
      {/* Upper & lower stands (dark concourse behind their edges) */}
      <rect x={0} y={49} width={W} height={33} fill="#090e19" />
      <rect x={8} y={49} width={W - 16} height={15} fill="#0c1322" />
      <rect x={8} y={64} width={W - 16} height={1} fill="#293852" />
      <rect x={8} y={65} width={W - 16} height={17} fill="#111b2e" />

      {/* Dense 1px Crowd */}
      {crowdDots.map((d, i) => (
        <rect key={i} x={d.x} y={d.y} width={1} height={1} fill={d.c} opacity={0.78} />
      ))}

      {/* Floodlight towers & soft volumetric shafts */}
      {[16, 330].map((fx) => (
        <g key={fx}>
          <rect x={fx + 6} y={16} width={2} height={30} fill="#334155" />
          <rect x={fx} y={11} width={14} height={5} fill="#090d13" />
          <rect x={fx + 1} y={12} width={2} height={3} fill="#fef9c3" />
          <rect x={fx + 4} y={12} width={2} height={3} fill="#ffffff" />
          <rect x={fx + 7} y={12} width={2} height={3} fill="#fef9c3" />
          <rect x={fx + 10} y={12} width={2} height={3} fill="#ffffff" />
        </g>
      ))}
      <g shapeRendering="auto">
        <polygon points="22,16 144,96 96,96 18,16" fill="#fef08a" opacity={0.07} />
        <polygon points="338,16 216,96 264,96 342,16" fill="#fef08a" opacity={0.07} />
      </g>

      {/* LED Advertising Hoarding */}
      <rect x={0} y={82} width={W} height={5} fill="#070c14" />
      <rect x={0} y={83} width={W} height={2} fill={clubColor} opacity={0.8} />
      <rect x={0} y={86} width={W} height={1} fill="#1e293b" />

      {/* Mowed Pixel Turf + Dithered Edges */}
      <rect x={0} y={87} width={W} height={H - 87} fill="#0c3422" />
      {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((gx, i) => (
        <rect
          key={gx}
          x={gx}
          y={87}
          width={18}
          height={H - 87}
          fill={i % 2 === 0 ? '#11452d' : '#0b2d1d'}
        />
      ))}
      <rect x={0} y={91} width={W} height={1} fill="#e2e8f0" opacity={0.35} />
      <rect x={179} y={91} width={2} height={H - 91} fill="#e2e8f0" opacity={0.16} />

      {/* one long pass along the grass, ball at the end of it */}
      {isCounter && (
        <g>
          {Array.from({ length: 17 }, (_, i) => (
            <rect key={i} x={34 + i * 16} y={130 - Math.floor(i / 4)} width={9} height={1} fill="#fde68a" opacity={0.35 + i * 0.03} />
          ))}
          <rect x={308} y={128} width={7} height={1} fill="#04150d" opacity={0.65} />
          <rect x={309} y={122} width={5} height={6} fill={O} />
          <rect x={308} y={123} width={7} height={4} fill={O} />
          <rect x={309} y={123} width={5} height={4} fill="#f8fafc" />
          <rect x={311} y={124} width={2} height={2} fill="#334155" />
        </g>
      )}

      {/* supporters' flags over the rail between the two tiers */}
      {isLungs && (
        <g>
          {[70, 150, 230].map((fx) => (
            <g key={fx}>
              <rect x={fx - 1} y={63} width={62} height={10} fill={O} />
              <rect x={fx} y={64} width={60} height={8} fill={clubColor} />
              <rect x={fx} y={67} width={60} height={2} fill={clubSecondary} />
            </g>
          ))}
        </g>
      )}

      {/* Moscow 2008 fine 1px diagonal pixel rain */}
      {isMoscowRain && (
        <g opacity={0.52}>
          {Array.from({ length: 28 }, (_, idx) => {
            const rx = 10 + ((idx * 13) % (W - 18));
            const ry = 8 + ((idx * 25) % 106);
            return (
              <g key={idx}>
                <rect x={rx} y={ry} width={1} height={4} fill="#93c5fd" />
                <rect x={rx - 1} y={ry + 4} width={1} height={4} fill="#38bdf8" />
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
}

function PixelStoryCharacter({
  char,
  clubPrimary,
  clubSecondary,
  managerAvatar,
}: {
  char: StoryPixelCharacterSpec;
  clubPrimary: string;
  clubSecondary: string;
  managerAvatar?: ManagerAvatarConfig;
}) {
  const cx = characterX(char);
  const emblemY = GROUND_Y - 70;

  return (
    <g>
      {/* Crisp 1px pixel emblem above head */}
      {char.emblem === 'crown' && (
        <g transform={`translate(${cx - 6} ${emblemY})`}>
          <rect x={0} y={4} width={12} height={3} fill="#f59e0b" />
          <rect x={0} y={1} width={2} height={3} fill="#fde68a" />
          <rect x={5} y={0} width={2} height={4} fill="#fef9c3" />
          <rect x={10} y={1} width={2} height={3} fill="#fde68a" />
        </g>
      )}
      {char.emblem === 'lungs' && (
        <g transform={`translate(${cx - 6} ${emblemY})`}>
          <rect x={0} y={2} width={4} height={5} fill="#ef4444" />
          <rect x={8} y={2} width={4} height={5} fill="#ef4444" />
          <rect x={4} y={1} width={4} height={2} fill="#fbbf24" />
          <rect x={1} y={3} width={2} height={2} fill="#fca5a5" />
          <rect x={9} y={3} width={2} height={2} fill="#fca5a5" />
        </g>
      )}
      {char.emblem === 'bolt' && (
        <g transform={`translate(${cx - 3} ${emblemY})`}>
          <rect x={2} y={0} width={4} height={3} fill="#fde047" />
          <rect x={0} y={3} width={5} height={2} fill="#facc15" />
          <rect x={2} y={5} width={3} height={3} fill="#fef9c3" />
        </g>
      )}
      {char.emblem === 'shield' && (
        <g transform={`translate(${cx - 4} ${emblemY})`}>
          <rect x={0} y={0} width={8} height={6} fill={clubPrimary} />
          <rect x={1} y={1} width={6} height={4} fill={clubSecondary} />
          <rect x={2} y={6} width={4} height={2} fill={clubPrimary} />
        </g>
      )}
      {char.emblem === 'ball' && (
        <g transform={`translate(${cx - 3} ${emblemY})`}>
          <rect x={1} y={0} width={4} height={6} fill="#f8fafc" />
          <rect x={0} y={1} width={6} height={4} fill="#f8fafc" />
          <rect x={2} y={2} width={2} height={2} fill="#0f172a" />
        </g>
      )}

      {char.player ? (
        <MatchPlayerFigure
          player={toMatchSpritePlayer(char.player)}
          kitPrimary={clubPrimary}
          kitSecondary={clubSecondary}
          action="idle"
          view={3}
          x={cx}
          footY={GROUND_Y}
        />
      ) : (
        <ManagerFigure
          avatar={managerAvatar}
          clubPrimaryColor={clubPrimary}
          clubSecondaryColor={clubSecondary}
          x={cx}
          footY={GROUND_Y}
        />
      )}
    </g>
  );
}

/** the prize of the chapter on a cloth-covered plinth, in the gap between the last two people */
function TrophyOnPlinth({ variant, cx, cloth }: { variant: NonNullable<StoryIntroSlide['trophy']>; cx: number; cloth: string }) {
  const { cols, rects } = getPixelTrophyRects(variant);
  const drawnRows = Math.max(...rects.map((r) => r.y)) + 1;
  const top = GROUND_Y - 15;
  return (
    <g data-story-trophy={variant}>
      <rect x={cx - 17} y={GROUND_Y - 1} width={34} height={2} fill="#04150d" opacity={0.65} />
      <rect x={cx - 15} y={top} width={30} height={15} fill={O} />
      <rect x={cx - 14} y={top + 1} width={28} height={3} fill="#cbd5e1" />
      <rect x={cx - 13} y={top + 4} width={26} height={10} fill="#1e293b" />
      <rect x={cx - 6} y={top + 4} width={12} height={10} fill={cloth} />
      <g transform={`translate(${cx - cols / 2} ${top + 1 - drawnRows})`}>
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </g>
    </g>
  );
}

const characterX = (char: StoryPixelCharacterSpec) => Math.round((char.x / 260) * W);

export function StoryPixelSceneSvg({
  backdrop,
  homeGround = backdrop,
  characters,
  clubPrimary = '#10b981',
  clubSecondary = '#f8fafc',
  managerAvatar,
  trophy,
}: StoryPixelSceneSvgProps) {
  // a navy club would vanish into the night stand, so its fans and boards are drawn a step lighter
  const clubColor = getHexColorLuminance(clubPrimary) < 70 ? tintHex(clubPrimary, 0.28) : clubPrimary;
  const spots = characters.map(characterX).sort((a, b) => a - b);
  const trophyX = spots.length > 1 ? Math.round((spots[spots.length - 1] + spots[spots.length - 2]) / 2) : 240;
  return (
    <div className="w-full overflow-hidden bg-canvas">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="pixel-crisp w-full h-auto block select-none"
        style={{ imageRendering: 'pixelated' }}
        shapeRendering="crispEdges"
        role="img"
        aria-label="스토리 장면 그림"
      >
        {renderBackdrop(backdrop, GROUNDLESS.has(backdrop) ? homeGround : backdrop, clubColor, clubSecondary)}
        {trophy && <TrophyOnPlinth variant={trophy} cx={trophyX} cloth={clubColor} />}
        {characters.map((char, idx) => (
          <PixelStoryCharacter
            key={`${char.name}-${idx}`}
            char={char}
            clubPrimary={clubPrimary}
            clubSecondary={clubSecondary}
            managerAvatar={managerAvatar}
          />
        ))}
        <rect x={0} y={0} width={W} height={2} fill="#02040a" opacity={0.5} />
        <rect x={0} y={H - 2} width={W} height={2} fill="#02040a" opacity={0.6} />
      </svg>

      {/* Crisp HTML Nameplates Bar (replaces blurry SVG text inside crispEdges!) */}
      {characters.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-line bg-canvas px-2.5 py-1.5">
          {characters.map((char, idx) => (
            <span
              key={`${char.name}-${idx}`}
              className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-raised px-2 py-0.5 text-[10.5px] font-bold text-slate-100 whitespace-nowrap"
            >
              <span
                className="h-2 w-2 rounded-xs shrink-0 ring-1 ring-white/30"
                style={{
                  backgroundColor: char.player?.position === 'GK' ? resolveGkPrimaryColor(clubPrimary) : clubPrimary,
                }}
                aria-hidden="true"
              />
              {char.shirtNumber ? (
                <span className="font-mono text-[10px] text-amber-300">
                  #{char.shirtNumber}
                </span>
              ) : null}
              <span>{char.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
