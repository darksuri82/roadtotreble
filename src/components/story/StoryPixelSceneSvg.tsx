import { useMemo } from 'react';
import type {
  StoryPixelBackdropId,
  StoryPixelCharacterSpec,
} from '../../types/storyMode';
import { guardClubKitContrast } from '../common/PixelManagerAvatar';

interface StoryPixelSceneSvgProps {
  backdrop: StoryPixelBackdropId;
  characters: StoryPixelCharacterSpec[];
  accentColor?: string;
}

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

function shadeHex(hex: string, factor: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clampByte(((n >> 16) & 255) * factor);
  const g = clampByte(((n >> 8) & 255) * factor);
  const b = clampByte((n & 255) * factor);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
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

interface PxRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function bitmapToRects(rows: readonly string[], pal: Record<string, string>): PxRect[] {
  const out: PxRect[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = pal[ch];
      if (ch === '.' || !fill) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w += 1;
      out.push({ x, y, w, fill });
      x += w;
    }
  });
  return out;
}

const SKIN_HEX: Record<StoryPixelCharacterSpec['skinTone'], { main: string; shade: string }> = {
  light: { main: '#f6d6be', shade: '#d9ae90' },
  peach: { main: '#f0c5a5', shade: '#cf9b77' },
  warm: { main: '#d9a074', shade: '#b57b50' },
  tan: { main: '#b87d52', shade: '#8e5b36' },
  deep: { main: '#7a4b32', shade: '#56301c' },
};

const HAIR_HEX: Record<StoryPixelCharacterSpec['hairColor'], { main: string; hi: string }> = {
  brown: { main: '#5c3a21', hi: '#855836' },
  black: { main: '#1a1f2b', hi: '#3a4459' },
  silver: { main: '#cbd5e1', hi: '#f1f5f9' },
  blonde: { main: '#dbb342', hi: '#fae084' },
};

const PLAYER_SOLID_ROWS = [
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSESSSSESO.....',
  '.....OSSSSSSSSO.....',
  '......OssssssO......',
  '........OSSO........',
  '....OOOKAAAKOOO.....',
  '...OKLLKKKKKKkkO....',
  '..OKKLLKKAAKKkkKO...',
  '..OKOKLKKKKKKkOKO...',
  '..OSOKKKKKKKKkOSO...',
  '..OOsOKKKKKKKsOO....',
  '...OOOKKKKKKKkO.....',
  '.....OKkkkkkkkO.....',
  '.....OOWWWWWWWOO....',
  '.....OWWWWWWWWwO....',
  '.....OWWWwwWWWwO....',
  '.....OWWWOOWWWwO....',
  '......OSSO.OSSO.....',
  '......OSsO.OSsO.....',
  '......OCCO.OCCO.....',
  '......OAAO.OAAO.....',
  '......OCCO.OCCO.....',
  '......OCCO.OCCO.....',
  '.....OBBBO.OBBBO....',
  '....OBbbBO.OBbbBO...',
  '....OOOOOO.OOOOOO...',
] as const;

const PLAYER_STRIPED_ROWS = [
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSESSSSESO.....',
  '.....OSSSSSSSSO.....',
  '......OssssssO......',
  '........OSSO........',
  '....OOOKAAAKOOO.....',
  '...OKALKKAAKKakO....',
  '..OKKALKKAAKKakKO...',
  '..OKOKAKKAAKKaOKO...',
  '..OSOKAKKAAKKaOSO...',
  '..OOsOKAKAAKAkOO....',
  '...OOOKAKAAKAkO.....',
  '.....OKakAAkakO.....',
  '.....OOWWWWWWWOO....',
  '.....OWWWWWWWWwO....',
  '.....OWWWwwWWWwO....',
  '.....OWWWOOWWWwO....',
  '......OSSO.OSSO.....',
  '......OSsO.OSsO.....',
  '......OCCO.OCCO.....',
  '......OAAO.OAAO.....',
  '......OCCO.OCCO.....',
  '......OCCO.OCCO.....',
  '.....OBBBO.OBBBO....',
  '....OBbbBO.OBbbBO...',
  '....OOOOOO.OOOOOO...',
] as const;

const MANAGER_SUIT_ROWS = [
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSESSSSESO.....',
  '.....OSSSSSSSSO.....',
  '......OssssssO......',
  '........OSSO........',
  '...OOOCWWTTWWCOOO...',
  '..OCCCLWWTTWWCccCO..',
  '..OCCCLCWTTWCCccCO..',
  '..OCOCCWWTTWWCCOCO..',
  '..OCOCCCPTTPPCCOCO..',
  '..OSOCCCPTTPPCCOSO..',
  '..OOsOCCCAACCCsOO...',
  '...OOOCCCPPPCCOO....',
  '....OCCCCPCCCCO.....',
  '....OCCccPccCCO.....',
  '....OCCCCOCCCCO.....',
  '....OCccCOCccCO.....',
  '....OCCCCOCCCCO.....',
  '....OCccCOCccCO.....',
  '....OCCCCOCCCCO.....',
  '....OCccCOCccCO.....',
  '....OCCCCOCCCCO.....',
  '....OCCCCOCCCCO.....',
  '...OBBBBBOOBBBBBO...',
  '..OBbbbBBOOBbbbBBO..',
  '..OOOOOOOOOOOOOOO...',
] as const;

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

function renderBackdrop(backdrop: StoryPixelBackdropId, accentColor: string) {
  const isMoscowRain = backdrop === 'moscow_rain_final';
  const isCounter = backdrop === 'counter_sprint';
  const isLungs = backdrop === 'three_lungs_engine';
  const isSanSiro = backdrop === 'san_siro_treble';
  const isHighbury = backdrop === 'highbury_unbeaten';
  const isOldTrafford = backdrop === 'old_trafford_night' || backdrop === 'three_lungs_engine';
  const isKingPower = backdrop === 'king_power_night' || backdrop === 'counter_sprint' || backdrop === 'underdog_crown';
  const isWhiteHartLane = backdrop === 'white_hart_lane';
  const isCalderon = backdrop === 'calderon_fortress';
  const isBayArena = backdrop === 'bayarena_unbeaten';
  const isCrown =
    backdrop === 'underdog_crown' ||
    backdrop === 'highbury_unbeaten' ||
    backdrop === 'bayarena_unbeaten' ||
    backdrop === 'san_siro_treble';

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
  const crowdPal = [accentColor, '#e2e8f0', '#94a3b8', '#475569', '#fde68a'];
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
      {/* Upper & lower stands */}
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
      <rect x={0} y={83} width={W} height={2} fill={accentColor} opacity={0.65} />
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

      {/* Backdrop-specific iconic pixel motif */}
      {isCounter && (
        <g opacity={0.76}>
          <rect x={28} y={108} width={38} height={2} fill="#fbbf24" />
          <rect x={72} y={105} width={26} height={2} fill="#fde68a" />
          <rect x={264} y={105} width={30} height={2} fill="#fbbf24" />
          <rect x={294} y={103} width={4} height={6} fill="#fde68a" />
        </g>
      )}

      {isLungs && (
        <g opacity={0.48}>
          <rect x={128} y={56} width={104} height={1} fill="#ef4444" />
          <rect x={146} y={52} width={68} height={1} fill="#fbbf24" />
          <rect x={162} y={48} width={36} height={1} fill="#ef4444" />
        </g>
      )}

      {(isCrown || isMoscowRain) && (
        <g>
          {/* 1px dark-outlined Golden Trophy / Big Ears silhouette */}
          <rect x={172} y={14} width={16} height={2} fill="#090d13" />
          <rect x={173} y={15} width={14} height={2} fill="#fde68a" />
          <rect x={172} y={17} width={16} height={9} fill="#f59e0b" />
          <rect x={174} y={18} width={3} height={6} fill="#fef9c3" />
          <rect x={169} y={18} width={3} height={5} fill="#fbbf24" />
          <rect x={188} y={18} width={3} height={5} fill="#fbbf24" />
          <rect x={177} y={26} width={6} height={4} fill="#d97706" />
          <rect x={173} y={30} width={14} height={3} fill="#fde68a" />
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
}: {
  char: StoryPixelCharacterSpec;
}) {
  const cx = Math.round((char.x / 260) * W);
  const topY = 92; // feet land cleanly on grass around y=121
  const isManager = char.kind === 'manager';

  const rects = useMemo(() => {
    const skin = SKIN_HEX[char.skinTone];
    const hair = HAIR_HEX[char.hairColor];
    const guarded = guardClubKitContrast(char.primaryColor, char.secondaryColor);
    const isBald = char.hairStyle === 'bald';
    const pal: Record<string, string> = {
      O: guarded.outline || O,
      H: isBald ? skin.main : hair.main,
      h: isBald ? tintHex(skin.main, 0.2) : hair.hi,
      S: skin.main,
      s: skin.shade,
      E: '#0f172a',
      K: guarded.primary,
      k: guarded.shade,
      L: guarded.highlight,
      A: guarded.secondary,
      a: shadeHex(guarded.secondary, 0.78),
      W: isManager ? '#f8fafc' : guarded.secondary,
      w: shadeHex(guarded.secondary, 0.72),
      C: isManager ? '#1e293b' : guarded.primary,
      c: '#0f172a',
      T: guarded.primary,
      P: '#0f172a',
      B: '#1e293b',
      b: '#e2e8f0',
    };
    const rows = isManager
      ? MANAGER_SUIT_ROWS
      : char.pattern === 'stripes'
        ? PLAYER_STRIPED_ROWS
        : PLAYER_SOLID_ROWS;
    return bitmapToRects(rows, pal);
  }, [char]);

  return (
    <g>
      {/* Ground shadow */}
      <rect x={cx - 8} y={topY + 28} width={16} height={2} fill="#04150d" opacity={0.65} />

      {/* Crisp 1px pixel emblem above head */}
      {char.emblem === 'crown' && (
        <g transform={`translate(${cx - 6} ${topY - 12})`}>
          <rect x={0} y={4} width={12} height={3} fill="#f59e0b" />
          <rect x={0} y={1} width={2} height={3} fill="#fde68a" />
          <rect x={5} y={0} width={2} height={4} fill="#fef9c3" />
          <rect x={10} y={1} width={2} height={3} fill="#fde68a" />
        </g>
      )}
      {char.emblem === 'lungs' && (
        <g transform={`translate(${cx - 6} ${topY - 12})`}>
          <rect x={0} y={2} width={4} height={5} fill="#ef4444" />
          <rect x={8} y={2} width={4} height={5} fill="#ef4444" />
          <rect x={4} y={1} width={4} height={2} fill="#fbbf24" />
          <rect x={1} y={3} width={2} height={2} fill="#fca5a5" />
          <rect x={9} y={3} width={2} height={2} fill="#fca5a5" />
        </g>
      )}
      {char.emblem === 'bolt' && (
        <g transform={`translate(${cx - 3} ${topY - 13})`}>
          <rect x={2} y={0} width={4} height={3} fill="#fde047" />
          <rect x={0} y={3} width={5} height={2} fill="#facc15" />
          <rect x={2} y={5} width={3} height={3} fill="#fef9c3" />
        </g>
      )}
      {char.emblem === 'shield' && (
        <g transform={`translate(${cx - 4} ${topY - 12})`}>
          <rect x={0} y={0} width={8} height={6} fill={char.primaryColor} />
          <rect x={1} y={1} width={6} height={4} fill={char.secondaryColor} />
          <rect x={2} y={6} width={4} height={2} fill={char.primaryColor} />
        </g>
      )}
      {char.emblem === 'ball' && (
        <g transform={`translate(${cx - 3} ${topY - 12})`}>
          <rect x={1} y={0} width={4} height={6} fill="#f8fafc" />
          <rect x={0} y={1} width={6} height={4} fill="#f8fafc" />
          <rect x={2} y={2} width={2} height={2} fill="#0f172a" />
        </g>
      )}

      {/* Character sprite (1:1 native fine pixel resolution!) */}
      <g transform={`translate(${cx - 10} ${topY})`}>
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </g>
    </g>
  );
}

export function StoryPixelSceneSvg({
  backdrop,
  characters,
  accentColor = '#10b981',
}: StoryPixelSceneSvgProps) {
  return (
    <div className="w-full overflow-hidden bg-canvas">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="pixel-crisp w-full h-auto block select-none"
        style={{ imageRendering: 'pixelated' }}
        shapeRendering="crispEdges"
        role="img"
        aria-label="스토리 모드 픽셀 일러스트"
      >
        {renderBackdrop(backdrop, accentColor)}
        {characters.map((char, idx) => (
          <PixelStoryCharacter key={`${char.name}-${idx}`} char={char} />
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
                className="h-2 w-2 rounded-xs shrink-0"
                style={{ backgroundColor: char.primaryColor }}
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
