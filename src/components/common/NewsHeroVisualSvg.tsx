import { useId, useMemo } from 'react';
import type { NewsHeroVisualKind, NewsHeroVisualMeta } from '../../types/dynasty';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  getManagerAvatarRects,
  guardClubKitContrast,
  type ManagerExpressionId,
  type ManagerPoseId,
} from './PixelManagerAvatar';

interface NewsHeroVisualSvgProps {
  meta: NewsHeroVisualMeta;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  className?: string;
}

const W = 360;
const H = 144;
const O = '#0e1018';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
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

function shortLabel(text?: string, max = 14): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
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

interface PxRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function bitmapToRects(
  rows: readonly string[],
  pal: Record<string, string>,
): PxRect[] {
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

const SKIN_TONES = [
  { main: '#f6d2b4', shade: '#d9a682' },
  { main: '#eeb587', shade: '#cb8d62' },
  { main: '#d89b6c', shade: '#b3754a' },
  { main: '#b2744a', shade: '#8a5330' },
  { main: '#824f30', shade: '#5e351d' },
] as const;

const HAIR_TONES = [
  { main: '#161b26', hi: '#334155' },
  { main: '#462c1c', hi: '#714a30' },
  { main: '#7c3f14', hi: '#a85a24' },
  { main: '#c99722', hi: '#f0c954' },
  { main: '#242938', hi: '#475569' },
] as const;

type FootballerPose =
  | 'celebrate'
  | 'kick'
  | 'farewell'
  | 'transfer'
  | 'training'
  | 'dejected';

export type CanonicalNewsSceneKind =
  | 'transfer_here_we_go'
  | 'rival_betrayal'
  | 'transfer_war_hijack'
  | 'fa_contract_drama'
  | 'training_awakening'
  | 'tactical_bigmatch'
  | 'title_parade'
  | 'awards_gala'
  | 'crisis_press'
  | 'veteran_farewell'
  | 'wonderkid_rising'
  | 'summer_bosman'
  | 'dramatic_comeback'
  | 'commercial_deal'
  | 'stadium_sellout'
  | 'derby_clash'
  | 'hattrick_blitz'
  | 'gk_heroics'
  | 'cup_giant_killing'
  | 'title_race_magic'
  | 'youth_debut_tunnel'
  | 'medical_injury_blow'
  | 'tactical_pressure'
  | 'ucl_knockout_night';

export const NEWS_HERO_SCENE_IDS: readonly CanonicalNewsSceneKind[] = [
  'transfer_here_we_go',
  'rival_betrayal',
  'transfer_war_hijack',
  'fa_contract_drama',
  'training_awakening',
  'tactical_bigmatch',
  'title_parade',
  'awards_gala',
  'crisis_press',
  'veteran_farewell',
  'wonderkid_rising',
  'summer_bosman',
  'dramatic_comeback',
  'commercial_deal',
  'stadium_sellout',
  'derby_clash',
  'hattrick_blitz',
  'gk_heroics',
  'cup_giant_killing',
  'title_race_magic',
  'youth_debut_tunnel',
  'medical_injury_blow',
  'tactical_pressure',
  'ucl_knockout_night',
];

function resolveSceneKind(meta: NewsHeroVisualMeta): CanonicalNewsSceneKind {
  const k: NewsHeroVisualKind = meta.kind;
  switch (k) {
    case 'transfer_here_we_go':
    case 'transfer_deal':
      return 'transfer_here_we_go';
    case 'rival_betrayal':
      return 'rival_betrayal';
    case 'transfer_war_hijack':
      return 'transfer_war_hijack';
    case 'fa_contract_drama':
      return 'fa_contract_drama';
    case 'training_awakening':
    case 'training_boom':
      return 'training_awakening';
    case 'tactical_bigmatch':
      return 'tactical_bigmatch';
    case 'tactics_alert':
    case 'tactical_pressure':
      return 'tactical_pressure';
    case 'title_parade':
      return 'title_parade';
    case 'awards_gala':
    case 'golden_race':
      return 'awards_gala';
    case 'crisis_press':
    case 'shock_defeat':
      return 'crisis_press';
    case 'veteran_farewell':
    case 'last_dance':
      return 'veteran_farewell';
    case 'wonderkid_rising':
    case 'rising_star':
      return 'wonderkid_rising';
    case 'summer_bosman':
      return 'summer_bosman';
    case 'dramatic_comeback':
      return 'dramatic_comeback';
    case 'commercial_deal':
      return 'commercial_deal';
    case 'stadium_sellout':
      return 'stadium_sellout';
    case 'derby_clash':
      return 'derby_clash';
    case 'hattrick_blitz':
      return 'hattrick_blitz';
    case 'gk_heroics':
      return 'gk_heroics';
    case 'cup_giant_killing':
      return 'cup_giant_killing';
    case 'title_race_magic':
      return 'title_race_magic';
    case 'youth_debut_tunnel':
      return 'youth_debut_tunnel';
    case 'medical_injury_blow':
      return 'medical_injury_blow';
    case 'ucl_knockout_night':
      return 'ucl_knockout_night';
    case 'big_win':
      return 'hattrick_blitz';
    case 'big_match':
      return meta.isLoss ? 'crisis_press' : 'derby_clash';
    default:
      return 'tactical_bigmatch';
  }
}

// =============================================================================
// 1px-native 20x34 outlined footballer bitmaps (matches 28x34 manager sprite!)
// Legend: O=outline, H=hair, h=hairHi, S=skin, s=skinShade, E=eye,
//         K=kit, k=kitShade, L=kitHi, A=accent, W=shorts, w=shortsShade,
//         C=socks, B=boots, b=bootHi
// =============================================================================
const FB_TRANSFER_ROWS = [
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSESSSSESO.....',
  '.....OSSSSSSSSO.....',
  '......OssssssO......',
  '........OSSO........',
  '....OOOKAAAKOOO.....',
  '..OOKLLKKKKKKkkOO...',
  '.OOKKLLKKAAKKkkKKO..',
  'OSSKKLLKKAAKKkkKKSSO',
  'OSSOOKLKKAAKKkKOESSO',
  '.OO..OKKKKKKKkO..OO.',
  '.....OKKKAAKKkO.....',
  '.....OKKKKKKKkO.....',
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

const FB_CELEBRATE_ROWS = [
  '.OSSO..........OSSO.',
  '.OSSO..........OSSO.',
  '..OOKO.OOOOOO.OKOO..',
  '..OKKOOHHhhHHOOKKO..',
  '...OKOHHHHHHHHOKO...',
  '...OKOHSSSSSSHOKO...',
  '....OOSESSSSESOO....',
  '....OOKSSSSSSKOO....',
  '.....OOKssssKOO.....',
  '.....OKKAAAAKKO.....',
  '.....OKLLKKKkkO.....',
  '.....OKLLAAKkkO.....',
  '.....OKKKAAKkkO.....',
  '.....OKKKKKKkkO.....',
  '.....OKkkkkkkkO.....',
  '.....OOWWWWWWWOO....',
  '.....OWWWWWWWWwO....',
  '.....OWWWwwWWWwO....',
  '.....OWWWOOWWWwO....',
  '.....OSSO...OSSO....',
  '.....OSsO...OSsO....',
  '.....OCCO...OCCO....',
  '.....OAAO...OAAO....',
  '.....OCCO...OCCO....',
  '.....OCCO...OCCO....',
  '....OBBBO...OBBBO...',
  '...OBbbBO...OBbbBO..',
  '...OOOOOO...OOOOOO..',
  '....................',
  '....................',
] as const;

const FB_FAREWELL_ROWS = [
  '..............OSSO..',
  '..............OSSO..',
  '.......OOOOOO.OKKO..',
  '......OHHhhHHOOKKO..',
  '.....OHHHHHHHHOKO...',
  '.....OHSSSSSSHOKO...',
  '.....OSESSSSESOO....',
  '.....OSSSSSSSSKO....',
  '......OssssssKKO....',
  '....OOOKAAAKKKO.....',
  '...OKLLKKKKKKkO.....',
  '..OKKLLKKAAKKkO.....',
  '..OKOKLKKAAKKkO.....',
  '..OSOKKKKKKKKkO.....',
  '..OOsOKKKAAKKkO.....',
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

const FB_KICK_ROWS = [
  '......OOOOOO........',
  '.....OHHhhHHO.......',
  '....OHHHHHHHHO......',
  '....OHSSSSSSHO......',
  '....OSESSSSESO......',
  '....OSSSSSSSSO......',
  '.....OssssssO.......',
  '.......OSSO.........',
  '...OOOKAAAKOOO......',
  '.OOKLLKKKKKKkkOO....',
  'OSSKLLKKAAKKkkKSO...',
  '.OOKLLKKAAKKkkKSO...',
  '...OKKKKKKKKkO.OO...',
  '...OKKKKAAKKkO......',
  '...OKKKKKKKKkO......',
  '...OKkkkkkkkkO......',
  '...OOWWWWWWWOO......',
  '...OWWWWWWWWWwO.....',
  '...OWWWwwWWWWWwO....',
  '...OWWWO.OOWWWwO....',
  '...OSSO....OSSOO....',
  '...OSsO.....OSsOO...',
  '...OCCO......OCCOO..',
  '...OAAO.......OAAO..',
  '...OCCO.......OBBBO.',
  '...OCCO......OBbbBO.',
  '..OBBBO......OOOOOO.',
  '.OBbbBO.............',
  '.OOOOOO.............',
  '....................',
] as const;

const FB_TRAINING_ROWS = [
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSESSSSESO.....',
  '.....OSSSSSSSSO.....',
  '......OssssssO......',
  '........OSSO........',
  '....OOOKAAAKOOO.....',
  '..OOKLLKKKKKKkkO....',
  '.OSSKLLKKAAKKkkKO...',
  '..OOKLLKKAAKKkkKO...',
  '....OKKKKKKKKkOKO...',
  '....OKKKKAAKKkOSO...',
  '....OKKKKKKKKkOSSO..',
  '....OKkkkkkkkkO.OO..',
  '....OOWWWWWWWWOO....',
  '....OWWWWWWWWWwO....',
  '....OWWWwwWWWWwO....',
  '....OWWWO.OWWWwO....',
  '....OSSO...OSSO.....',
  '....OSsO...OSsO.....',
  '....OCCO...OCCO.....',
  '....OAAO...OAAO.....',
  '....OCCO...OCCO.....',
  '....OCCO...OCCO.....',
  '...OBBBO...OBBBO....',
  '..OBbbBO...OBbbBO...',
  '..OOOOOO...OOOOOO...',
  '....................',
] as const;

const FB_DEJECTED_ROWS = [
  '....................',
  '.......OOOOOO.......',
  '......OHHhhHHO......',
  '.....OHHHHHHHHO.....',
  '.....OHHHHHHHHO.....',
  '.....OHSSSSSSHO.....',
  '.....OSSSSSSSSO.....',
  '.....OOsESSEsOO.....',
  '....OOOKAAAKOOO.....',
  '...OKLLKKKKKKkkO....',
  '..OKKLLKKAAKKkkKO...',
  '..OKOKLKKAAKKkOKO...',
  '..OKOKKKKKKKKkOKO...',
  '..OSOKKKKAAKKkOSO...',
  '..OOsOKKKKKKKsOO....',
  '...OOOKkkkkkkOO.....',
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
  '....................',
] as const;

const POSE_ROWS: Record<FootballerPose, readonly string[]> = {
  transfer: FB_TRANSFER_ROWS,
  celebrate: FB_CELEBRATE_ROWS,
  farewell: FB_FAREWELL_ROWS,
  kick: FB_KICK_ROWS,
  training: FB_TRAINING_ROWS,
  dejected: FB_DEJECTED_ROWS,
};

interface PixelFootballerProps {
  x: number;
  y: number;
  scale?: 1 | 2;
  pose: FootballerPose;
  jerseyColor: string;
  accentColor?: string;
  shortsColor?: string;
  seed: string;
  isVeteran?: boolean;
  isGoalkeeper?: boolean;
  flipX?: boolean;
}

function PixelFootballer({
  x,
  y,
  scale = 1,
  pose,
  jerseyColor,
  accentColor = '#f8fafc',
  shortsColor = '#162033',
  seed,
  isVeteran = false,
  isGoalkeeper = false,
  flipX = false,
}: PixelFootballerProps) {
  const rects = useMemo(() => {
    const h = hashSeed(seed);
    const skin = SKIN_TONES[h % SKIN_TONES.length];
    const hair = isVeteran
      ? { main: '#cbd5e1', hi: '#f1f5f9' }
      : HAIR_TONES[(h >> 3) % HAIR_TONES.length];
    const rawKit = isGoalkeeper ? '#eab308' : jerseyColor;
    const guarded = guardClubKitContrast(rawKit, accentColor);
    const pal: Record<string, string> = {
      O: guarded.outline || O,
      H: hair.main,
      h: hair.hi,
      S: skin.main,
      s: skin.shade,
      E: '#0f172a',
      K: guarded.primary,
      k: guarded.shade,
      L: guarded.highlight,
      A: guarded.secondary,
      W: shortsColor,
      w: shadeHex(shortsColor, 0.7),
      C: guarded.secondary,
      B: '#1e293b',
      b: '#e2e8f0',
    };
    return bitmapToRects(POSE_ROWS[pose], pal);
  }, [seed, isVeteran, isGoalkeeper, jerseyColor, accentColor, shortsColor, pose]);

  const tx = Math.round(x);
  const ty = Math.round(y);
  const transform = flipX
    ? `translate(${tx + 20 * scale} ${ty}) scale(${-scale} ${scale})`
    : `translate(${tx} ${ty}) scale(${scale})`;

  return (
    <g>
      <rect
        x={tx + 2 * scale}
        y={ty + 29 * scale}
        width={16 * scale}
        height={2 * scale}
        fill="#04070d"
        opacity={0.55}
      />
      <g transform={transform}>
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </g>
    </g>
  );
}

/** Embedded custom user manager pixel sprite rendered at exact integer scale (1:1 pixel match!) */
function EmbeddedManagerSprite({
  x,
  y,
  scale = 1,
  avatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  expression = 'default',
  pose = 'default',
}: {
  x: number;
  y: number;
  scale?: 1 | 2;
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  expression?: ManagerExpressionId;
  pose?: ManagerPoseId;
}) {
  const sprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar,
        clubPrimaryColor,
        clubSecondaryColor,
        expression,
        pose,
      }),
    [avatar, clubPrimaryColor, clubSecondaryColor, expression, pose],
  );
  const tx = Math.round(x);
  const ty = Math.round(y);
  return (
    <g>
      <rect
        x={tx + 4 * scale}
        y={ty + 33 * scale}
        width={20 * scale}
        height={2 * scale}
        fill="#04070d"
        opacity={0.55}
      />
      <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
        {sprite.rects.map((r, idx) => (
          <rect key={idx} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </g>
    </g>
  );
}

const BALL_ROWS = [
  '..OOOO..',
  '.OWhhWO.',
  'OWWBBWWO',
  'OWBBBBWO',
  'OWWBBWsO',
  'OWssssWO',
  '.OssssO.',
  '..OOOO..',
] as const;

function PixelFootball({ x, y, scale = 1 }: { x: number; y: number; scale?: 1 | 2 }) {
  const rects = useMemo(
    () =>
      bitmapToRects(BALL_ROWS, {
        O,
        W: '#f8fafc',
        h: '#ffffff',
        s: '#cbd5e1',
        B: '#1e293b',
      }),
    [],
  );
  return (
    <g transform={`translate(${Math.round(x)} ${Math.round(y)}) scale(${scale})`}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

const SHIELD_ROWS = [
  '..OOOOOOOOOOOOOOOO..',
  '.OGGGGGGGGGGGGGGGGO.',
  'OGLLPPPPAAAAAPPPPpGO',
  'OGLLPPPPAAAAAPPPPpGO',
  'OGLLPPPPAAAAAPPPPpGO',
  'OGLPPPPPAAAAAPPPPpGO',
  'OGLPPPPPAAAAAPPPPpGO',
  'OGLPPPPPAAAAAPPPPpGO',
  'OGLPPPPPAAAAAPPPPpGO',
  'OGPPPPPPAAAAAPPPPpGO',
  'OGPPPPPPAAAAAPPPPpGO',
  '.OGPPPPPAAAAAPPPpGO.',
  '.OGPPPPPAAAAAPPPpGO.',
  '..OGPPPPAAAAAPPpGO..',
  '..OGPPPPAAAAAPPpGO..',
  '...OGPPPAAAAAPpGO...',
  '....OGPPAAAAApGO....',
  '.....OGPAAAApGO.....',
  '......OGPAApGO......',
  '.......OGppGO.......',
  '........OGGO........',
  '.........OO.........',
] as const;

function PixelShield({
  x,
  y,
  primary,
  accent = '#f8fafc',
  rim = '#cbd5e1',
  scale = 1,
}: {
  x: number;
  y: number;
  primary: string;
  accent?: string;
  rim?: string;
  scale?: 1 | 2;
}) {
  const rects = useMemo(() => {
    const guarded = guardClubKitContrast(primary, accent);
    return bitmapToRects(SHIELD_ROWS, {
      O: guarded.outline || O,
      G: rim,
      P: guarded.primary,
      p: guarded.shade,
      L: guarded.highlight,
      A: guarded.secondary,
    });
  }, [primary, accent, rim]);
  return (
    <g transform={`translate(${Math.round(x)} ${Math.round(y)}) scale(${scale})`}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

const TROPHY_ROWS = [
  '....OOOOOOOOOOOO....',
  '...OGGGGGGGGGGGGO...',
  '.OOOGLLGGGGGGggGOOO.',
  'OGGOGLLGGGGGGggGOGGO',
  'OG.OGLLGGGGGGggGO.GO',
  'OG.OGLLGGGGGGggGO.GO',
  'OG.OGLLGGGGGGggGO.GO',
  'OG..OGGGGGGGGggO..GO',
  '.OOGOGGGGGGGGggOGOO.',
  '..OO.OGGGGGGGgO.OO..',
  '.....OGGGGGGggO.....',
  '......OGGGGGgO......',
  '.......OOGGOO.......',
  '........OGGO........',
  '........OGgO........',
  '........OGgO........',
  '.......OGGGgO.......',
  '.....OOGGGGGgOO.....',
  '....OGGLLLLGGggO....',
  '....OOOOOOOOOOOO....',
  '...ODDDDDDDDDDDDO...',
  '...ODDDGGGGGGDDDO...',
  '...ODDDDDDDDDDDDO...',
  '...OOOOOOOOOOOOOO...',
] as const;

function PixelTrophyCup({ x, y, scale = 1 }: { x: number; y: number; scale?: 1 | 2 }) {
  const rects = useMemo(
    () =>
      bitmapToRects(TROPHY_ROWS, {
        O,
        G: '#f59e0b',
        g: '#b45309',
        L: '#fef08a',
        D: '#3b2416',
      }),
    [],
  );
  return (
    <g transform={`translate(${Math.round(x)} ${Math.round(y)}) scale(${scale})`}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

// =============================================================================
// Fine-Pixel Atmospheric & Architectural Helpers (1px native on 360x144)
// =============================================================================

function DitherSeam({
  y,
  upper,
  lower,
  x0 = 0,
  x1 = W,
}: {
  y: number;
  upper: string;
  lower: string;
  x0?: number;
  x1?: number;
}) {
  const cols: number[] = [];
  for (let x = x0; x < x1; x += 4) cols.push(x);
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

function SkyBands({ bands }: { bands: readonly { y: number; h: number; c: string }[] }) {
  return (
    <g>
      {bands.map((b) => (
        <rect key={b.y} x={0} y={b.y} width={W} height={b.h} fill={b.c} />
      ))}
      {bands.slice(1).map((b, i) => (
        <DitherSeam key={`d-${b.y}`} y={b.y} upper={bands[i].c} lower={b.c} />
      ))}
    </g>
  );
}

function Starfield({
  seed,
  count = 26,
  yMax = 38,
}: {
  seed: string;
  count?: number;
  yMax?: number;
}) {
  const stars = useMemo(() => {
    const rnd = lcg(seed);
    return Array.from({ length: count }, (_, i) => ({
      x: Math.floor(4 + rnd() * (W - 8)),
      y: Math.floor(3 + rnd() * yMax),
      big: rnd() > 0.88,
      c: i % 3 === 0 ? '#fef3c7' : i % 3 === 1 ? '#e2e8f0' : '#94a3b8',
    }));
  }, [seed, count, yMax]);
  return (
    <g>
      {stars.map((s, i) =>
        s.big ? (
          <g key={i} opacity={0.85}>
            <rect x={s.x} y={s.y - 1} width={1} height={3} fill={s.c} />
            <rect x={s.x - 1} y={s.y} width={3} height={1} fill={s.c} />
          </g>
        ) : (
          <rect key={i} x={s.x} y={s.y} width={1} height={1} fill={s.c} opacity={0.7} />
        ),
      )}
    </g>
  );
}

function StadiumCrowd({
  seed,
  y,
  h,
  accentA,
  accentB,
  flashes = 10,
}: {
  seed: string;
  y: number;
  h: number;
  accentA: string;
  accentB: string;
  flashes?: number;
}) {
  const { dots, flashList } = useMemo(() => {
    const rnd = lcg(seed);
    const palette = [accentA, accentB, '#cbd5e1', '#64748b', '#334155', '#fde68a'];
    const out: { x: number; y: number; c: string }[] = [];
    for (let yy = y; yy < y + h; yy += 2) {
      const offset = ((yy - y) / 2) % 2 === 0 ? 0 : 1;
      for (let xx = 4 + offset; xx < W - 4; xx += 3) {
        if (rnd() > 0.62) continue;
        out.push({ x: xx, y: yy, c: palette[Math.floor(rnd() * palette.length)] });
      }
    }
    const fl = Array.from({ length: flashes }, () => ({
      x: Math.floor(8 + rnd() * (W - 16)),
      y: Math.floor(y + rnd() * Math.max(2, h - 1)),
    }));
    return { dots: out, flashList: fl };
  }, [seed, y, h, accentA, accentB, flashes]);

  return (
    <g>
      {dots.map((d, i) => (
        <rect key={i} x={d.x} y={d.y} width={1} height={1} fill={d.c} opacity={0.78} />
      ))}
      {flashList.map((f, i) => (
        <g key={`fl-${i}`} opacity={0.9}>
          <rect x={f.x} y={f.y} width={1} height={1} fill="#ffffff" />
          <rect x={f.x - 1} y={f.y} width={3} height={1} fill="#fef08a" opacity={0.35} />
        </g>
      ))}
    </g>
  );
}

function FloodlightTower({ x, y, h, on = true }: { x: number; y: number; h: number; on?: boolean }) {
  const lamp = on ? '#fef9c3' : '#334155';
  const core = on ? '#ffffff' : '#475569';
  return (
    <g>
      <rect x={x + 6} y={y + 6} width={2} height={h} fill="#1e293b" />
      <rect x={x + 7} y={y + 6} width={1} height={h} fill="#334155" />
      <rect x={x} y={y} width={14} height={6} fill="#25344b" />
      <rect x={x + 1} y={y + 1} width={12} height={4} fill="#0f172a" />
      {[1, 4, 7, 10].map((lx) => (
        <g key={lx}>
          <rect x={x + lx} y={y + 1} width={2} height={2} fill={lamp} />
          <rect x={x + lx} y={y + 3} width={2} height={1} fill={core} />
        </g>
      ))}
    </g>
  );
}

function MowedPitch({
  y = 84,
  h = 60,
  dark = '#0a241a',
  light = '#0f3325',
  hoardingColor = '#10b981',
}: {
  y?: number;
  h?: number;
  dark?: string;
  light?: string;
  hoardingColor?: string;
}) {
  const stripes: number[] = [];
  for (let x = 0; x < W; x += 36) stripes.push(x);
  return (
    <g>
      {/* Crisp LED Pitchside Hoarding */}
      <rect x={0} y={y - 5} width={W} height={5} fill="#070c16" />
      <rect x={0} y={y - 4} width={W} height={2} fill={hoardingColor} opacity={0.58} />
      {[18, 66, 114, 162, 210, 258, 306].map((hx) => (
        <rect key={hx} x={hx} y={y - 4} width={22} height={1} fill="#f8fafc" opacity={0.28} />
      ))}
      <rect x={0} y={y - 1} width={W} height={1} fill="#1e293b" />
      {/* Turf */}
      <rect x={0} y={y} width={W} height={h} fill={dark} />
      {stripes.map((x) => (
        <rect key={x} x={x} y={y} width={18} height={h} fill={light} />
      ))}
      {stripes.map((x) => (
        <g key={`ds-${x}`} opacity={0.65}>
          {Array.from({ length: Math.floor(h / 4) }, (_, idx) => (
            <rect
              key={idx}
              x={x + 18 - (idx % 2)}
              y={y + idx * 4}
              width={1}
              height={2}
              fill={idx % 2 === 0 ? dark : light}
            />
          ))}
        </g>
      ))}
      {/* Crisp chalk touchline, halfway line & center circle hint */}
      <rect x={0} y={y + 4} width={W} height={1} fill="#e2e8f0" opacity={0.38} />
      <rect x={179} y={y + 4} width={2} height={h - 4} fill="#e2e8f0" opacity={0.14} />
      <rect x={164} y={y + 22} width={32} height={1} fill="#e2e8f0" opacity={0.12} />
      <rect x={164} y={y + 38} width={32} height={1} fill="#e2e8f0" opacity={0.12} />
    </g>
  );
}

function StadiumArchitecture({
  seed,
  accentA,
  accentB,
  sunset = false,
  rainy = false,
}: {
  seed: string;
  accentA: string;
  accentB: string;
  sunset?: boolean;
  rainy?: boolean;
}) {
  const skyBands = sunset
    ? [
        { y: 0, h: 16, c: '#151232' },
        { y: 16, h: 14, c: '#2e1a47' },
        { y: 30, h: 14, c: '#5c2440' },
        { y: 44, h: 14, c: '#9a3b2a' },
      ]
    : rainy
      ? [
          { y: 0, h: 18, c: '#050912' },
          { y: 18, h: 18, c: '#0a1220' },
          { y: 36, h: 20, c: '#101a2c' },
        ]
      : [
          { y: 0, h: 16, c: '#050914' },
          { y: 16, h: 16, c: '#0a1326' },
          { y: 32, h: 18, c: '#101d38' },
          { y: 50, h: 10, c: '#162646' },
        ];

  return (
    <g>
      <SkyBands bands={skyBands} />
      {!rainy && <Starfield seed={`${seed}-st`} count={sunset ? 12 : 28} yMax={sunset ? 26 : 36} />}
      {sunset && (
        <g>
          <rect x={164} y={32} width={32} height={16} fill="#f59e0b" opacity={0.38} />
          <rect x={170} y={36} width={20} height={10} fill="#fde047" opacity={0.62} />
        </g>
      )}
      {/* Clean Cantilever Stadium Roof with crisp 1px rim highlight */}
      <rect x={0} y={43} width={W} height={1} fill="#334155" opacity={0.75} />
      <rect x={0} y={44} width={W} height={3} fill="#1e293b" />
      <rect x={0} y={47} width={W} height={2} fill="#0c1220" />
      {/* Roof Pillars */}
      {[36, 96, 156, 204, 264, 324].map((px) => (
        <rect key={px} x={px} y={47} width={2} height={32} fill="#172236" opacity={0.72} />
      ))}
      {/* Upper & Lower Tiered Stands with clean club fascia divider */}
      <rect x={0} y={49} width={W} height={13} fill="#0c1322" />
      <rect x={0} y={62} width={W} height={2} fill="#162238" />
      <rect x={0} y={62} width={W} height={1} fill={accentA} opacity={0.32} />
      <rect x={0} y={64} width={W} height={15} fill="#10192b" />
      <StadiumCrowd
        seed={`${seed}-cr`}
        y={51}
        h={26}
        accentA={accentA}
        accentB={accentB}
        flashes={rainy ? 4 : 12}
      />
      {/* Floodlight Towers */}
      <FloodlightTower x={14} y={10} h={34} />
      <FloodlightTower x={332} y={10} h={34} />
      <MowedPitch hoardingColor={accentA} />
    </g>
  );
}

function IndoorBackdrop({
  wallTop = '#0c101d',
  wallMid = '#13192c',
  floor = '#1b1724',
  accent = '#f59e0b',
}: {
  wallTop?: string;
  wallMid?: string;
  floor?: string;
  accent?: string;
}) {
  return (
    <g>
      <SkyBands
        bands={[
          { y: 0, h: 30, c: wallTop },
          { y: 30, h: 56, c: wallMid },
        ]}
      />
      {/* Architectural vertical fluted panels */}
      {Array.from({ length: 18 }, (_, i) => (
        <g key={i}>
          <rect x={12 + i * 20} y={8} width={2} height={74} fill="#1e293b" opacity={0.45} />
          <rect x={14 + i * 20} y={8} width={1} height={74} fill="#070a12" opacity={0.5} />
        </g>
      ))}
      {/* Chair rail trim */}
      <rect x={0} y={84} width={W} height={2} fill={accent} opacity={0.35} />
      <rect x={0} y={86} width={W} height={58} fill={floor} />
      {/* Subtle perspective floor tiles */}
      {[40, 100, 160, 220, 280, 340].map((fx) => (
        <rect key={fx} x={fx} y={88} width={1} height={56} fill="#ffffff" opacity={0.05} />
      ))}
    </g>
  );
}

/**
 * High-Craft 13-Scene Editorial Pixel-Art Hero Banner (360x144 fine 1px grid, zero float scaling).
 * Clean text-free pixel dioramas paired with a crisp HTML broadcast caption bar below.
 */
export function NewsHeroVisualSvg({
  meta,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor = '#f8fafc',
  className = '',
}: NewsHeroVisualSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `nh-glow-${uid}`;
  const beamId = `nh-beam-${uid}`;

  const kind = resolveSceneKind(meta);
  const leftColor = meta.leftColor ?? clubPrimaryColor ?? '#38bdf8';
  const rightColor = meta.rightColor ?? '#10b981';
  const userKitColor = clubPrimaryColor ?? leftColor;
  const playerSeed = meta.playerSeed ?? meta.playerName ?? 'player-star';
  const isGk = meta.playerPosition === 'GK';

  const glowColor = (() => {
    switch (kind) {
      case 'rival_betrayal':
        return '#ef4444';
      case 'transfer_war_hijack':
        return '#f97316';
      case 'transfer_here_we_go':
      case 'awards_gala':
      case 'title_parade':
      case 'commercial_deal':
      case 'title_race_magic':
        return '#f59e0b';
      case 'stadium_sellout':
      case 'youth_debut_tunnel':
        return '#10b981';
      case 'fa_contract_drama':
      case 'summer_bosman':
      case 'gk_heroics':
        return '#14b8a6';
      case 'training_awakening':
      case 'hattrick_blitz':
        return '#fb923c';
      case 'crisis_press':
      case 'medical_injury_blow':
        return '#e11d48';
      case 'tactical_pressure':
        return '#f43f5e';
      case 'veteran_farewell':
      case 'cup_giant_killing':
        return '#fde047';
      case 'wonderkid_rising':
      case 'ucl_knockout_night':
        return '#38bdf8';
      case 'dramatic_comeback':
      case 'derby_clash':
        return '#facc15';
      case 'tactical_bigmatch':
      default:
        return '#10b981';
    }
  })();

  const captionPrimary = meta.playerName
    ? `${shortLabel(meta.playerName, 16)}${meta.playerOvr ? ` · OVR ${meta.playerOvr}` : ''}`
    : shortLabel(meta.leftLabel ?? 'BREAKING NEWS', 18);
  const captionSub =
    meta.leftLabel && meta.rightLabel && (kind === 'transfer_here_we_go' || kind === 'rival_betrayal')
      ? `${shortLabel(meta.leftLabel, 10)} → ${shortLabel(meta.rightLabel, 10)}`
      : meta.statChip ?? shortLabel(meta.badgeText ?? 'BREAKING', 22);
  const captionScore = meta.scoreText ? shortLabel(meta.scoreText, 12) : null;

  return (
    <div className={`relative w-full overflow-hidden bg-canvas ${className}`}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={meta.badgeText ?? '톱 뉴스 도트 일러스트'}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor={glowColor} stopOpacity="0.24" />
            <stop offset="62%" stopColor="#0f172a" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#060911" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={beamId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* ── 1) TRANSFER HERE WE GO (Pressroom Stage + Heraldic Crests + Golden Arrow) ── */}
        {kind === 'transfer_here_we_go' && (
          <g>
            <StadiumArchitecture seed={`tr-${playerSeed}`} accentA={rightColor} accentB={leftColor} />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={66} rx={150} ry={58} fill={`url(#${glowId})`} />
              <polygon points="24,16 146,144 214,144 36,16" fill={`url(#${beamId})`} />
              <polygon points="336,16 146,144 214,144 324,16" fill={`url(#${beamId})`} />
            </g>

            {/* Origin Crest (Left) */}
            <PixelShield x={38} y={54} primary={leftColor} accent="#e2e8f0" rim="#94a3b8" />

            {/* Fine Pixel Transfer Arrow */}
            <g transform="translate(74 62)">
              <rect x={0} y={5} width={206} height={6} fill="#f59e0b" opacity={0.18} />
              {[0, 12, 24, 38, 54].map((ax, i) => (
                <rect key={ax} x={ax} y={7} width={8 + i} height={2} fill="#fbbf24" opacity={0.45 + i * 0.1} />
              ))}
              <rect x={70} y={6} width={128} height={4} fill="#f59e0b" />
              <rect x={70} y={6} width={128} height={1} fill="#fef08a" />
              <rect x={198} y={3} width={2} height={10} fill="#f59e0b" />
              <rect x={200} y={4} width={2} height={8} fill="#fbbf24" />
              <rect x={202} y={5} width={2} height={6} fill="#fde047" />
              <rect x={204} y={6} width={2} height={4} fill="#fef9c3" />
              <rect x={206} y={7} width={2} height={2} fill="#ffffff" />
            </g>

            {/* Signing Stage Podium + Footballer */}
            <rect x={136} y={114} width={88} height={14} fill="#111827" />
            <rect x={136} y={114} width={88} height={2} fill="#f59e0b" />
            <rect x={142} y={118} width={76} height={4} fill={rightColor} />
            <PixelFootballer
              x={170}
              y={84}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Destination Crest (Right) */}
            <PixelShield x={302} y={54} primary={rightColor} accent="#fef08a" rim="#fbbf24" />
          </g>
        )}

        {/* ── 2) RIVAL BETRAYAL (Split Floodlit Arena + Lightning Fracture + Former Star) ── */}
        {kind === 'rival_betrayal' && (
          <g>
            <StadiumArchitecture seed={`rb-${playerSeed}`} accentA={leftColor} accentB={rightColor} rainy />
            <rect x={0} y={0} width={180} height={H} fill={leftColor} opacity={0.14} />
            <rect x={180} y={0} width={180} height={H} fill={rightColor} opacity={0.22} />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={70} rx={155} ry={58} fill={`url(#${glowId})`} />
            </g>

            {/* Crisp Stepped Pixel Lightning Fracture down center */}
            <g>
              {[
                [179, 0, 5, 18], [174, 18, 8, 12], [178, 30, 6, 16],
                [171, 46, 10, 12], [176, 58, 6, 18], [169, 76, 10, 12],
                [174, 88, 6, 20], [168, 108, 8, 16], [172, 124, 5, 20],
              ].map(([lx, ly, lw, lh], i) => (
                <g key={i}>
                  <rect x={lx - 1} y={ly} width={lw + 2} height={lh} fill="#ef4444" opacity={0.35} />
                  <rect x={lx} y={ly} width={lw} height={lh} fill="#facc15" />
                  <rect x={lx + 1} y={ly} width={Math.max(1, lw - 3)} height={lh} fill="#ffffff" />
                </g>
              ))}
            </g>

            {/* Left: Former Home Club + Manager Watching */}
            <PixelShield x={42} y={42} primary={leftColor} accent="#cbd5e1" rim="#64748b" />
            <EmbeddedManagerSprite
              x={84}
              y={88}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="fierce_glare"
              pose="arms_crossed_smug"
            />

            {/* Right: Rival Club + Former Star in Rival Kit */}
            <PixelShield x={298} y={42} primary={rightColor} accent="#fde047" rim="#f59e0b" />
            <PixelFootballer
              x={216}
              y={88}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
          </g>
        )}

        {/* ── 3) TRANSFER WAR / HIJACK AUCTION (Gavel Hall + Crossing Beams + Rival Crests) ── */}
        {kind === 'transfer_war_hijack' && (
          <g>
            <IndoorBackdrop wallTop="#120c14" wallMid="#1e131a" floor="#18121a" accent="#f97316" />
            <g shapeRendering="auto">
              <polygon points="48,0 132,126 196,126 88,0" fill={`url(#${beamId})`} />
              <polygon points="312,0 164,126 228,126 272,0" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={68} rx={140} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Left & Right Bidding Crests */}
            <PixelShield x={44} y={50} primary={leftColor} accent="#f8fafc" rim="#f59e0b" />
            <PixelShield x={296} y={50} primary={rightColor} accent="#fde047" rim="#f97316" />

            {/* Auction Stage Pedestal + Star */}
            <rect x={132} y={114} width={96} height={18} fill="#1e293b" />
            <rect x={132} y={114} width={96} height={2} fill="#f59e0b" />
            <rect x={140} y={118} width={80} height={5} fill="#0f172a" />
            <PixelFootballer
              x={170}
              y={84}
              pose="transfer"
              jerseyColor="#f59e0b"
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Pixel Gold Coins & Bid Paddles */}
            {[104, 118, 236, 250].map((cx, i) => (
              <g key={cx} transform={`translate(${cx} ${52 + (i % 2) * 18})`}>
                <rect x={1} y={0} width={6} height={8} fill={O} />
                <rect x={0} y={1} width={8} height={6} fill={O} />
                <rect x={1} y={1} width={6} height={6} fill="#f59e0b" />
                <rect x={2} y={2} width={4} height={4} fill="#fde047" />
                <rect x={3} y={2} width={1} height={4} fill="#b45309" />
              </g>
            ))}
          </g>
        )}

        {/* ── 4) FA CONTRACT DRAMA (Boardroom Desk + Parchment Contract + Contemplating Star) ── */}
        {kind === 'fa_contract_drama' && (
          <g>
            <IndoorBackdrop wallTop="#081318" wallMid="#0f1e26" floor="#11161e" accent="#14b8a6" />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={66} rx={145} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Tall Window with Night City Lights */}
            <rect x={24} y={18} width={76} height={54} fill="#06101c" />
            <rect x={24} y={18} width={76} height={2} fill="#334155" />
            <rect x={61} y={18} width={2} height={54} fill="#334155" />
            <rect x={24} y={44} width={76} height={2} fill="#334155" />
            {[32, 44, 52, 70, 82, 90].map((wx, i) => (
              <rect key={wx} x={wx} y={56 - (i % 3) * 8} width={6} height={14 + (i % 3) * 8} fill="#142338" />
            ))}

            {/* Mahogany Negotiation Desk */}
            <rect x={54} y={102} width={154} height={26} fill="#3b2316" />
            <rect x={54} y={102} width={154} height={3} fill="#5c3924" />
            <rect x={54} y={105} width={154} height={1} fill="#24130b" />

            {/* Contract Parchment + Wax Seal + Fountain Pen */}
            <rect x={78} y={64} width={54} height={38} fill="#fef3c7" />
            <rect x={77} y={63} width={56} height={1} fill="#b45309" />
            <rect x={77} y={102} width={56} height={1} fill="#b45309" />
            <rect x={84} y={71} width={34} height={2} fill="#78350f" opacity={0.75} />
            <rect x={84} y={77} width={40} height={1} fill="#92400e" opacity={0.55} />
            <rect x={84} y={82} width={32} height={1} fill="#92400e" opacity={0.55} />
            <rect x={84} y={87} width={26} height={1} fill="#92400e" opacity={0.55} />
            <rect x={115} y={88} width={10} height={10} fill="#dc2626" />
            <rect x={117} y={90} width={6} height={6} fill="#f87171" />
            {/* Pen & Cash Stack */}
            <rect x={144} y={90} width={24} height={3} fill="#38bdf8" />
            <rect x={168} y={91} width={5} height={1} fill="#fde047" />
            <rect x={148} y={95} width={34} height={7} fill="#059669" />
            <rect x={152} y={97} width={26} height={3} fill="#6ee7b7" />

            {/* Expiring Player */}
            <PixelFootballer
              x={244}
              y={86}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
          </g>
        )}

        {/* ── 5) TRAINING AWAKENING (Night Training Pitch + Aura Embers + Manager + Trainee) ── */}
        {kind === 'training_awakening' && (
          <g>
            <StadiumArchitecture seed={`aw-${playerSeed}`} accentA={leftColor} accentB="#f97316" />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={88} rx={120} ry={46} fill={`url(#${glowId})`} />
            </g>

            {/* Training Mini-Goal & Orange Cones */}
            <rect x={18} y={70} width={36} height={26} fill="none" stroke="#e2e8f0" strokeWidth={1} opacity={0.45} />
            {[26, 34, 42].map((gx) => (
              <rect key={gx} x={gx} y={71} width={1} height={24} fill="#cbd5e1" opacity={0.2} />
            ))}
            {[114, 132, 232, 250].map((cx) => (
              <g key={cx}>
                <rect x={cx} y={114} width={6} height={2} fill="#ea580c" />
                <rect x={cx + 1} y={112} width={4} height={2} fill="#fb923c" />
                <rect x={cx + 2} y={111} width={2} height={1} fill="#fef08a" />
              </g>
            ))}

            {/* Custom Manager Observing on Left */}
            <EmbeddedManagerSprite
              x={64}
              y={86}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="smug_wink"
              pose="fist_pump"
            />

            {/* Pixel Flame / Lightning Aura around Trainee */}
            <g opacity={0.85}>
              {[154, 162, 170, 188, 196, 204].map((ex, i) => (
                <rect
                  key={ex}
                  x={ex}
                  y={52 + (i % 3) * 14}
                  width={2}
                  height={6}
                  fill={meta.ovrBefore ? (i % 2 === 0 ? '#fde047' : '#f97316') : '#67e8f9'}
                  opacity={0.75}
                />
              ))}
              <rect
                x={158}
                y={114}
                width={44}
                height={4}
                fill={meta.ovrBefore ? '#f97316' : '#a78bfa'}
                opacity={0.35}
              />
            </g>

            <PixelFootballer
              x={170}
              y={84}
              pose="training"
              jerseyColor={leftColor}
              accentColor={meta.ovrBefore ? '#fde047' : '#c4b5fd'}
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={202} y={108} />
          </g>
        )}

        {/* ── 6) TACTICAL BIGMATCH (Jumbotron Scoreboard + Tactical Board + Hero + Manager) ── */}
        {kind === 'tactical_bigmatch' && (
          <g>
            <StadiumArchitecture seed={`bm-${playerSeed}`} accentA={leftColor} accentB={rightColor} />
            <g shapeRendering="auto">
              <polygon points="22,16 116,144 176,144 34,16" fill={`url(#${beamId})`} />
              <polygon points="338,16 184,144 244,144 326,16" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={66} rx={155} ry={58} fill={`url(#${glowId})`} />
            </g>

            {/* Text-free Diegetic Pixel Stadium Jumbotron */}
            <rect x={126} y={14} width={108} height={24} fill="#070d19" />
            <rect x={126} y={14} width={108} height={2} fill="#34d399" />
            <rect x={126} y={36} width={108} height={2} fill="#1e293b" />
            <rect x={126} y={14} width={2} height={24} fill="#1e293b" />
            <rect x={232} y={14} width={2} height={24} fill="#1e293b" />
            <rect x={130} y={18} width={6} height={16} fill={leftColor} />
            <rect x={224} y={18} width={6} height={16} fill={rightColor} />
            <rect x={142} y={20} width={22} height={3} fill="#e2e8f0" opacity={0.85} />
            <rect x={142} y={26} width={16} height={5} fill="#fef08a" />
            <rect x={176} y={24} width={8} height={2} fill="#34d399" />
            <rect x={176} y={29} width={8} height={2} fill="#34d399" />
            <rect x={196} y={20} width={22} height={3} fill="#e2e8f0" opacity={0.85} />
            <rect x={202} y={26} width={16} height={5} fill="#fef08a" />

            {/* Pitchside Tactical Board */}
            <rect x={28} y={66} width={52} height={36} fill="#1e293b" />
            <rect x={30} y={68} width={48} height={32} fill="#0d3b26" />
            <rect x={54} y={68} width={1} height={32} fill="#34d399" opacity={0.4} />
            <rect x={36} y={74} width={3} height={3} fill="#38bdf8" />
            <rect x={36} y={90} width={3} height={3} fill="#38bdf8" />
            <rect x={48} y={82} width={3} height={3} fill="#38bdf8" />
            <rect x={66} y={75} width={3} height={3} fill="#f43f5e" />
            <rect x={66} y={89} width={3} height={3} fill="#f43f5e" />
            <rect x={52} y={80} width={12} height={1} fill="#fde047" />
            <rect x={40} y={102} width={2} height={14} fill="#475569" />
            <rect x={66} y={102} width={2} height={14} fill="#475569" />

            {/* Celebrating Hero + Ball + Manager */}
            <PixelFootballer
              x={170}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={202} y={110} />
            <EmbeddedManagerSprite
              x={272}
              y={86}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="fierce_glare"
              pose="arms_crossed_smug"
            />
          </g>
        )}

        {/* ── 7) TITLE PARADE (Fireworks + Golden Trophy Podium + Captain + Manager) ── */}
        {kind === 'title_parade' && (
          <g>
            <StadiumArchitecture seed={`tp-${playerSeed}`} accentA={leftColor} accentB="#facc15" />
            <g shapeRendering="auto">
              <polygon points="36,12 128,144 192,144 58,12" fill={`url(#${beamId})`} />
              <polygon points="324,12 168,144 232,144 302,12" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={66} rx={155} ry={58} fill={`url(#${glowId})`} />
            </g>

            {/* Fine 1px Fireworks in Night Sky */}
            {[64, 180, 296].map((fx, i) => {
              const fy = 20 + (i % 2) * 8;
              return (
                <g key={fx}>
                  <rect x={fx} y={fy} width={2} height={2} fill="#ffffff" />
                  <rect x={fx} y={fy - 8} width={1} height={4} fill="#fde047" />
                  <rect x={fx} y={fy + 6} width={1} height={4} fill="#fde047" />
                  <rect x={fx - 8} y={fy} width={4} height={1} fill="#38bdf8" />
                  <rect x={fx + 6} y={fy} width={4} height={1} fill="#38bdf8" />
                  <rect x={fx - 5} y={fy - 5} width={2} height={2} fill="#fb7185" />
                  <rect x={fx + 5} y={fy - 5} width={2} height={2} fill="#34d399" />
                  <rect x={fx - 5} y={fy + 5} width={2} height={2} fill="#34d399" />
                  <rect x={fx + 5} y={fy + 5} width={2} height={2} fill="#fb7185" />
                </g>
              );
            })}

            {/* Championship Stage */}
            <rect x={76} y={114} width={208} height={18} fill="#172033" />
            <rect x={76} y={114} width={208} height={2} fill="#fbbf24" />
            <rect x={84} y={118} width={192} height={5} fill={leftColor} />
            <rect x={84} y={123} width={192} height={2} fill={clubSecondaryColor} opacity={0.8} />

            {/* Captain + Trophy + Manager */}
            <PixelFootballer
              x={106}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelTrophyCup x={170} y={88} />
            <EmbeddedManagerSprite
              x={224}
              y={80}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="cheer_grin"
              pose="arms_up_cheer"
            />

            {/* Fine Confetti */}
            {[42, 86, 128, 160, 206, 244, 286, 318].map((cx, i) => (
              <rect
                key={cx}
                x={cx}
                y={22 + ((i * 17) % 62)}
                width={2}
                height={1}
                fill={i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#34d399' : '#f472b6'}
              />
            ))}
          </g>
        )}

        {/* ── 8) AWARDS GALA / BALLON D'OR (Velvet Curtains + Red Carpet + Golden Orb) ── */}
        {kind === 'awards_gala' && (
          <g>
            <IndoorBackdrop wallTop="#140910" wallMid="#1f0e16" floor="#180d12" accent="#f59e0b" />
            {/* Velvet Curtains */}
            <rect x={0} y={0} width={28} height={H} fill="#6b111c" />
            <rect x={28} y={0} width={6} height={H} fill="#991b1b" />
            <rect x={332} y={0} width={28} height={H} fill="#6b111c" />
            <rect x={326} y={0} width={6} height={H} fill="#991b1b" />
            {[8, 18, 338, 348].map((cx) => (
              <rect key={cx} x={cx} y={0} width={2} height={H} fill="#450a0a" opacity={0.65} />
            ))}
            <g shapeRendering="auto">
              <polygon points="136,0 92,144 268,144 224,0" fill={`url(#${beamId})`} />
              <polygon points="114,96 246,96 286,144 74,144" fill="#991b1b" />
              <ellipse cx={180} cy={66} rx={130} ry={54} fill={`url(#${glowId})`} />
            </g>
            <rect x={118} y={96} width={124} height={2} fill="#fde047" opacity={0.8} />

            {/* Golden Ballon d'Or Pedestal */}
            <rect x={92} y={92} width={24} height={32} fill="#1e293b" />
            <rect x={92} y={92} width={24} height={2} fill="#f59e0b" />
            <rect x={98} y={76} width={12} height={12} fill="#f59e0b" />
            <rect x={100} y={74} width={8} height={16} fill="#fbbf24" />
            <rect x={101} y={77} width={3} height={3} fill="#fef9c3" />
            <rect x={100} y={88} width={8} height={4} fill="#b45309" />

            {/* Winner Footballer + Trophy */}
            <PixelFootballer
              x={170}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelTrophyCup x={246} y={92} />
          </g>
        )}

        {/* ── 9) CRISIS PRESS / SHOCK DEFEAT (Rainy Night + Scoreboard + Despair Manager) ── */}
        {kind === 'crisis_press' && (
          <g>
            <StadiumArchitecture seed={`cr-${playerSeed}`} accentA="#f43f5e" accentB={leftColor} rainy />
            <rect x={0} y={0} width={W} height={H} fill="#070a14" opacity={0.35} />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={68} rx={150} ry={56} fill={`url(#${glowId})`} />
            </g>

            {/* Text-free Red Alert Pixel Jumbotron */}
            <rect x={128} y={14} width={104} height={24} fill="#19060b" />
            <rect x={128} y={14} width={104} height={2} fill="#f43f5e" />
            <rect x={128} y={36} width={104} height={2} fill="#3f111c" />
            <rect x={134} y={20} width={8} height={12} fill="#e11d48" />
            <rect x={137} y={22} width={2} height={5} fill="#ffffff" />
            <rect x={137} y={29} width={2} height={2} fill="#ffffff" />
            <rect x={148} y={21} width={44} height={3} fill="#fda4af" opacity={0.85} />
            <rect x={148} y={27} width={66} height={4} fill="#f43f5e" opacity={0.55} />
            <rect x={218} y={20} width={8} height={12} fill="#e11d48" />
            <rect x={221} y={22} width={2} height={5} fill="#ffffff" />
            <rect x={221} y={29} width={2} height={2} fill="#ffffff" />

            {/* Dejected Star on Left */}
            <PixelFootballer
              x={84}
              y={86}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#94a3b8"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Despair Manager Behind Press Microphones */}
            <EmbeddedManagerSprite
              x={216}
              y={80}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="dizzy_shock"
              pose="hands_on_head_despair"
            />
            <rect x={182} y={114} width={104} height={18} fill="#1e293b" />
            <rect x={182} y={114} width={104} height={2} fill="#475569" />
            {[196, 212, 228, 244, 260].map((mx, i) => (
              <g key={mx}>
                <rect x={mx} y={106} width={1} height={8} fill="#94a3b8" />
                <rect x={mx - 2} y={102} width={5} height={4} fill={i % 2 === 0 ? '#f43f5e' : '#38bdf8'} />
              </g>
            ))}

            {/* Fine Diagonal 1px Pixel Rain */}
            {Array.from({ length: 24 }, (_, i) => {
              const rx = 10 + ((i * 15) % (W - 16));
              const ry = 10 + ((i * 29) % 108);
              return (
                <g key={i} opacity={0.42}>
                  <rect x={rx} y={ry} width={1} height={4} fill="#93c5fd" />
                  <rect x={rx - 1} y={ry + 4} width={1} height={4} fill="#60a5fa" />
                </g>
              );
            })}
          </g>
        )}

        {/* ── 10) VETERAN FAREWELL (Golden Center Spotlight + Silver-Haired Icon Waving) ── */}
        {kind === 'veteran_farewell' && (
          <g>
            <StadiumArchitecture seed={`vf-${playerSeed}`} accentA={leftColor} accentB="#fde047" />
            <g shapeRendering="auto">
              <polygon points="146,0 96,144 264,144 214,0" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={116} rx={64} ry={10} fill="#fde047" opacity={0.18} />
            </g>

            <PixelShield x={58} y={56} primary={leftColor} accent="#fde047" rim="#f59e0b" />
            <PixelFootballer
              x={170}
              y={84}
              pose="farewell"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isVeteran
              isGoalkeeper={isGk}
            />
            <PixelTrophyCup x={278} y={88} />

            {/* Soft golden sparkles */}
            {[112, 134, 152, 208, 228, 248].map((sx, i) => (
              <rect
                key={sx}
                x={sx}
                y={24 + (i % 3) * 20}
                width={1}
                height={1}
                fill={i % 2 === 0 ? '#fef08a' : '#ffffff'}
                opacity={0.85}
              />
            ))}
          </g>
        )}

        {/* ── 11) WONDERKID RISING (Speed Trails + Volleys + Goal Net) ── */}
        {kind === 'wonderkid_rising' && (
          <g>
            <StadiumArchitecture seed={`wk-${playerSeed}`} accentA={leftColor} accentB="#38bdf8" />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={78} rx={145} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Crisp Speed Lines */}
            {[56, 68, 80, 92].map((ly, i) => (
              <rect
                key={ly}
                x={34 + i * 10}
                y={ly}
                width={66 - i * 8}
                height={1}
                fill="#38bdf8"
                opacity={0.48}
              />
            ))}

            <PixelFootballer
              x={116}
              y={86}
              pose="kick"
              jerseyColor={leftColor}
              accentColor="#fef08a"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Blazing Shot Trail & Ball */}
            <rect x={160} y={102} width={34} height={2} fill="#38bdf8" opacity={0.55} />
            <rect x={182} y={100} width={24} height={4} fill="#fde047" opacity={0.75} />
            <PixelFootball x={208} y={97} />

            {/* Goal Frame on Right */}
            <rect x={274} y={62} width={58} height={54} fill="none" stroke="#f8fafc" strokeWidth={2} />
            {[284, 294, 304, 314, 324].map((gx) => (
              <rect key={gx} x={gx} y={63} width={1} height={52} fill="#cbd5e1" opacity={0.28} />
            ))}
            {[74, 86, 98, 110].map((gy) => (
              <rect key={gy} x={275} y={gy} width={56} height={1} fill="#cbd5e1" opacity={0.28} />
            ))}
          </g>
        )}

        {/* ── 12) SUMMER BOSMAN / BUYOUT SALE (Warm Sunset Stadium + Suitcase + Ready Star) ── */}
        {kind === 'summer_bosman' && (
          <g>
            <StadiumArchitecture seed={`sb-${playerSeed}`} accentA="#f59e0b" accentB={rightColor} sunset />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={74} rx={150} ry={56} fill={`url(#${glowId})`} />
            </g>

            <PixelShield x={54} y={54} primary={leftColor} accent="#fef08a" rim="#f59e0b" />

            {/* Vintage Leather Suitcase */}
            <rect x={128} y={100} width={22} height={16} fill="#92400e" />
            <rect x={128} y={100} width={22} height={2} fill="#fde047" />
            <rect x={135} y={96} width={8} height={4} fill="none" stroke="#fde047" strokeWidth={1} />
            <rect x={133} y={105} width={12} height={5} fill="#14b8a6" />

            <PixelFootballer
              x={170}
              y={84}
              pose="transfer"
              jerseyColor={rightColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            <PixelShield x={286} y={54} primary={rightColor} accent="#fef08a" rim="#14b8a6" />
          </g>
        )}

        {/* ── 13) DRAMATIC COMEBACK (90+' Electric Night + Ball Smashing Top Corner) ── */}
        {kind === 'dramatic_comeback' && (
          <g>
            <StadiumArchitecture seed={`dc-${playerSeed}`} accentA={leftColor} accentB="#facc15" />
            <g shapeRendering="auto">
              <polygon points="22,14 134,144 196,144 36,14" fill={`url(#${beamId})`} />
              <polygon points="338,14 164,144 226,144 324,14" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={66} rx={155} ry={58} fill={`url(#${glowId})`} />
            </g>

            {/* Text-free 90+ Pixel Stopwatch + Scoreboard Jumbotron */}
            <rect x={82} y={14} width={44} height={24} fill="#1b0609" />
            <rect x={82} y={14} width={44} height={2} fill="#facc15" />
            <rect x={82} y={36} width={44} height={2} fill="#3f111c" />
            {/* Pixel stopwatch icon */}
            <rect x={99} y={17} width={10} height={2} fill="#fde047" />
            <rect x={97} y={19} width={14} height={14} fill="#f59e0b" />
            <rect x={99} y={21} width={10} height={10} fill="#1b0609" />
            <rect x={103} y={22} width={2} height={5} fill="#fde047" />
            <rect x={103} y={26} width={4} height={2} fill="#ef4444" />

            <rect x={136} y={14} width={96} height={24} fill="#070d19" />
            <rect x={136} y={14} width={96} height={2} fill="#facc15" />
            <rect x={136} y={36} width={96} height={2} fill="#1e293b" />
            <rect x={140} y={18} width={6} height={16} fill={leftColor} />
            <rect x={222} y={18} width={6} height={16} fill={rightColor} />
            <rect x={152} y={22} width={20} height={4} fill="#fef08a" />
            <rect x={152} y={28} width={12} height={3} fill="#34d399" />
            <rect x={181} y={23} width={6} height={2} fill="#facc15" />
            <rect x={196} y={22} width={20} height={4} fill="#94a3b8" />
            <rect x={204} y={28} width={12} height={3} fill="#475569" />

            {/* Goal Net & Ball Smashing Top Corner */}
            <rect x={268} y={58} width={66} height={58} fill="none" stroke="#f8fafc" strokeWidth={2} />
            {[278, 288, 298, 308, 318, 326].map((gx) => (
              <rect key={gx} x={gx} y={59} width={1} height={56} fill="#cbd5e1" opacity={0.3} />
            ))}
            {[70, 82, 94, 106].map((gy) => (
              <rect key={gy} x={269} y={gy} width={64} height={1} fill="#cbd5e1" opacity={0.3} />
            ))}
            <rect x={226} y={72} width={54} height={3} fill="#fde047" opacity={0.75} />
            <rect x={274} y={64} width={18} height={18} fill="#f97316" opacity={0.32} />
            <PixelFootball x={279} y={69} />

            {/* Corner Flag + Celebrating Hero */}
            <rect x={108} y={76} width={2} height={40} fill="#f8fafc" />
            <rect x={110} y={76} width={10} height={6} fill="#facc15" />
            <PixelFootballer
              x={152}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
          </g>
        )}

        {/* ── 14) COMMERCIAL DEAL (Clean Executive Boardroom + Club Crest + Signed Deal + Manager) ── */}
        {kind === 'commercial_deal' && (
          <g>
            <IndoorBackdrop wallTop="#0b101b" wallMid="#131c2b" floor="#15131c" accent="#f59e0b" />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={66} rx={148} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Clean Framed Club Crest & Warm Wall Sconces */}
            <rect x={156} y={14} width={48} height={36} fill="#0a0f18" />
            <rect x={156} y={14} width={48} height={2} fill="#f59e0b" opacity={0.75} />
            <rect x={156} y={48} width={48} height={2} fill="#78350f" />
            <rect x={156} y={14} width={2} height={36} fill="#92400e" />
            <rect x={202} y={14} width={2} height={36} fill="#92400e" />
            <PixelShield x={170} y={20} primary={leftColor} accent="#fde047" rim="#f59e0b" />

            {/* Clean Panoramic Window (Left) */}
            <rect x={22} y={18} width={88} height={50} fill="#07111e" />
            <rect x={22} y={18} width={88} height={2} fill="#334155" />
            <rect x={65} y={18} width={2} height={50} fill="#334155" />
            {[30, 42, 54, 74, 86, 98].map((bx, i) => (
              <rect
                key={bx}
                x={bx}
                y={54 - (i % 3) * 8}
                width={7}
                height={14 + (i % 3) * 8}
                fill="#16263d"
              />
            ))}

            {/* Custom Manager Standing Proudly Beside Executive Desk */}
            <EmbeddedManagerSprite
              x={236}
              y={78}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="smug_wink"
              pose="fist_pump"
            />

            {/* Clean Mahogany Executive Desk */}
            <rect x={44} y={102} width={168} height={26} fill="#3b2316" />
            <rect x={44} y={102} width={168} height={3} fill="#6b4228" />
            <rect x={44} y={105} width={168} height={1} fill="#24130b" />

            {/* Crisp Gold-Trimmed Contract + Stacked Euro Notes + Gold Coins */}
            <rect x={66} y={76} width={52} height={26} fill="#fef3c7" />
            <rect x={65} y={75} width={54} height={1} fill="#d97706" />
            <rect x={65} y={102} width={54} height={1} fill="#d97706" />
            <rect x={72} y={81} width={34} height={2} fill="#78350f" opacity={0.7} />
            <rect x={72} y={86} width={40} height={1} fill="#92400e" opacity={0.55} />
            <rect x={72} y={91} width={28} height={1} fill="#92400e" opacity={0.55} />
            <rect x={104} y={90} width={8} height={8} fill="#f59e0b" />
            <rect x={106} y={92} width={4} height={4} fill="#fef08a" />

            {/* Clean Euro Bill Stack */}
            <rect x={136} y={92} width={34} height={10} fill="#059669" />
            <rect x={136} y={92} width={34} height={2} fill="#34d399" />
            <rect x={148} y={92} width={8} height={10} fill="#fde047" opacity={0.85} />

            {/* Crisp Gold Coin Stack */}
            {[98, 95, 92, 89].map((cy, idx) => (
              <g key={cy}>
                <rect x={180} y={cy} width={14} height={3} fill={idx % 2 === 0 ? '#f59e0b' : '#d97706'} />
                <rect x={182} y={cy} width={10} height={1} fill="#fef08a" />
              </g>
            ))}
          </g>
        )}

        {/* ── 15) STADIUM SELLOUT (Packed Night Stadium + Crossing Floodlights + Club Banners + Hero) ── */}
        {kind === 'stadium_sellout' && (
          <g>
            <StadiumArchitecture seed={`so-${playerSeed}`} accentA={leftColor} accentB="#fde047" />
            <g shapeRendering="auto">
              <polygon points="22,16 112,144 176,144 36,16" fill={`url(#${beamId})`} />
              <polygon points="338,16 184,144 248,144 324,16" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={70} rx={152} ry={54} fill={`url(#${glowId})`} />
            </g>

            {/* Clean Upper-Tier Club Banners (Uncluttered Geometric Stripes) */}
            {[46, 118, 212, 284].map((bx) => (
              <g key={bx}>
                <rect x={bx} y={62} width={30} height={4} fill={leftColor} />
                <rect x={bx + 2} y={63} width={26} height={1} fill="#fde047" opacity={0.85} />
              </g>
            ))}

            {/* Text-free Pixel Capacity Gauge Jumbotron */}
            <rect x={132} y={14} width={96} height={22} fill="#070d19" />
            <rect x={132} y={14} width={96} height={2} fill="#10b981" />
            <rect x={132} y={34} width={96} height={2} fill="#1e293b" />
            {/* Glowing full-house LED bar segments */}
            {[140, 150, 160, 170, 180, 190, 200, 210].map((lx, idx) => (
              <rect
                key={`so-led-${lx}`}
                x={lx}
                y={20}
                width={8}
                height={10}
                fill={idx >= 6 ? '#fde047' : '#34d399'}
              />
            ))}

            {/* Club Shield & Celebrating Star */}
            <PixelShield x={64} y={56} primary={leftColor} accent="#fde047" rim="#10b981" />
            <PixelFootballer
              x={170}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <EmbeddedManagerSprite
              x={262}
              y={84}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="cheer_grin"
              pose="fist_pump"
            />
          </g>
        )}

        {/* ── 16) DERBY CLASH (Split Rivalry Stands + Rising Smoke Flares + Twin Duelists) ── */}
        {kind === 'derby_clash' && (
          <g>
            <StadiumArchitecture seed={`dc-cl-${playerSeed}`} accentA={leftColor} accentB={rightColor} />
            {/* Left vs Right Rivalry Color Wash */}
            <rect x={0} y={44} width={180} height={38} fill={leftColor} opacity={0.18} />
            <rect x={180} y={44} width={180} height={38} fill={rightColor} opacity={0.18} />
            <g shapeRendering="auto">
              <polygon points="18,14 148,144 198,144 34,14" fill={leftColor} opacity={0.08} />
              <polygon points="342,14 162,144 212,144 326,14" fill={rightColor} opacity={0.08} />
              <ellipse cx={180} cy={78} rx={140} ry={48} fill={`url(#${glowId})`} />
            </g>

            {/* Stepped Pixel Smoke Flares rising from Left & Right Ultra Ends */}
            {[
              { x: 24, c: leftColor },
              { x: 52, c: leftColor },
              { x: 294, c: rightColor },
              { x: 322, c: rightColor },
            ].map((fl, idx) => (
              <g key={`flr-${idx}`}>
                <rect x={fl.x} y={66} width={12} height={14} fill={fl.c} opacity={0.32} />
                <rect x={fl.x + 2} y={54} width={10} height={12} fill={fl.c} opacity={0.22} />
                <rect x={fl.x + 4} y={44} width={8} height={10} fill="#e2e8f0" opacity={0.16} />
                <rect x={fl.x + 4} y={76} width={4} height={4} fill="#fef08a" />
              </g>
            ))}

            {/* Facing Heraldic Club Shields + Center Clash Spark */}
            <PixelShield x={46} y={32} primary={leftColor} accent="#f8fafc" rim="#fde047" />
            <PixelShield x={294} y={32} primary={rightColor} accent="#f8fafc" rim="#fde047" />
            {/* Center VS Spark */}
            <rect x={179} y={34} width={2} height={24} fill="#fde047" />
            <rect x={172} y={45} width={16} height={2} fill="#fde047" />
            <rect x={176} y={42} width={8} height={8} fill="#ffffff" />

            {/* Twin Footballers Facing Off Over Matchball in Center Circle */}
            <PixelFootballer
              x={130}
              y={86}
              pose="kick"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={`${playerSeed}-L`}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={176} y={108} />
            <PixelFootballer
              x={210}
              y={86}
              pose="kick"
              jerseyColor={rightColor}
              accentColor="#f8fafc"
              seed={`${playerSeed}-R`}
              flipX
            />
          </g>
        )}

        {/* ── 17) HATTRICK BLITZ (Volley Fireball + 3 Matchballs Shelf + Triple-Star LED Crest) ── */}
        {kind === 'hattrick_blitz' && (
          <g>
            <StadiumArchitecture seed={`ht-${playerSeed}`} accentA={leftColor} accentB="#f97316" />
            <g shapeRendering="auto">
              <ellipse cx={196} cy={78} rx={148} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Triple-Star Hat-Trick LED Overhead Crest */}
            <rect x={136} y={14} width={88} height={20} fill="#140c08" />
            <rect x={136} y={14} width={88} height={2} fill="#f97316" />
            <rect x={136} y={32} width={88} height={2} fill="#7c2d12" />
            {[154, 180, 206].map((sx) => (
              <g key={`hts-${sx}`}>
                <rect x={sx - 1} y={18} width={2} height={10} fill="#fde047" />
                <rect x={sx - 5} y={22} width={10} height={2} fill="#fde047" />
                <rect x={sx - 3} y={20} width={6} height={6} fill="#ffffff" />
              </g>
            ))}

            {/* 3 Matchballs Trophy Shelf on Left Foreground */}
            <rect x={24} y={114} width={64} height={14} fill="#172033" />
            <rect x={24} y={114} width={64} height={2} fill="#f59e0b" />
            <PixelFootball x={30} y={106} />
            <PixelFootball x={52} y={106} />
            <PixelFootball x={74} y={106} />

            {/* Striker Unleashing Blazing Volley */}
            <PixelFootballer
              x={124}
              y={84}
              pose="kick"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            {/* Multi-layered Fireball Wake into Right Goal */}
            <rect x={158} y={96} width={96} height={6} fill="#ef4444" opacity={0.55} />
            <rect x={174} y={97} width={82} height={4} fill="#f97316" opacity={0.8} />
            <rect x={198} y={98} width={58} height={2} fill="#fef08a" />
            <PixelFootball x={256} y={95} />

            {/* Shaking Right Goal Net */}
            <rect x={274} y={60} width={60} height={56} fill="none" stroke="#f8fafc" strokeWidth={2} />
            {[284, 294, 304, 314, 324].map((gx) => (
              <rect key={`hgx-${gx}`} x={gx} y={61} width={1} height={54} fill="#cbd5e1" opacity={0.28} />
            ))}
            {[72, 84, 96, 108].map((gy) => (
              <rect key={`hgy-${gy}`} x={275} y={gy} width={58} height={1} fill="#cbd5e1" opacity={0.28} />
            ))}
          </g>
        )}

        {/* ── 18) GK HEROICS / CLEAN SHEET (Horizontal Diving Pixel GK + Top-Corner Tip Save) ── */}
        {kind === 'gk_heroics' && (
          <g>
            <StadiumArchitecture seed={`gk-${playerSeed}`} accentA="#14b8a6" accentB={leftColor} />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={76} rx={148} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Full-Width Goal Frame & Crisp 1px Net Behind Keeper */}
            <rect x={54} y={48} width={252} height={68} fill="#040914" opacity={0.52} />
            {[58, 68, 78, 88, 98, 108].map((ny) => (
              <rect key={`gkn-h-${ny}`} x={56} y={ny} width={248} height={1} fill="#cbd5e1" opacity={0.18} />
            ))}
            {Array.from({ length: 25 }, (_, i) => (
              <rect key={`gkn-v-${i}`} x={60 + i * 10} y={49} width={1} height={66} fill="#cbd5e1" opacity={0.16} />
            ))}
            <rect x={52} y={46} width={256} height={4} fill="#f8fafc" />
            <rect x={52} y={46} width={4} height={70} fill="#f8fafc" />
            <rect x={304} y={46} width={4} height={70} fill="#f8fafc" />

            {/* Clean-Sheet Golden Shield Badge (Left) */}
            <PixelShield x={20} y={62} primary="#0d9488" accent="#fef08a" rim="#5eead4" />

            {/* Dedicated Full-Stretch Horizontal Diving Pixel Goalkeeper */}
            <g transform="translate(128 66)">
              {/* Ground dive shadow */}
              <rect x={8} y={38} width={88} height={3} fill="#03120c" opacity={0.65} />
              {/* Boots & Legs (left) */}
              <rect x={0} y={14} width={10} height={8} fill={O} />
              <rect x={1} y={15} width={8} height={6} fill="#1e293b" />
              <rect x={10} y={13} width={22} height={10} fill={O} />
              <rect x={11} y={14} width={20} height={8} fill="#14b8a6" />
              {/* Shorts */}
              <rect x={32} y={11} width={14} height={13} fill={O} />
              <rect x={33} y={12} width={12} height={11} fill="#0f172a" />
              {/* Diving Torso (neon keeper jersey) */}
              <rect x={46} y={8} width={24} height={15} fill={O} />
              <rect x={47} y={9} width={22} height={13} fill="#eab308" />
              <rect x={47} y={9} width={22} height={3} fill="#fef08a" />
              <rect x={47} y={19} width={22} height={3} fill="#b45309" />
              {/* Head */}
              <rect x={68} y={5} width={10} height={10} fill={O} />
              <rect x={69} y={6} width={8} height={3} fill="#1e293b" />
              <rect x={69} y={9} width={8} height={5} fill="#f6d2b4" />
              {/* Outstretched Arms + Luminous White Goalkeeper Gloves */}
              <rect x={76} y={7} width={22} height={7} fill={O} />
              <rect x={77} y={8} width={14} height={5} fill="#eab308" />
              <rect x={91} y={6} width={9} height={9} fill={O} />
              <rect x={92} y={7} width={7} height={7} fill="#ffffff" />
              <rect x={93} y={8} width={5} height={2} fill="#5eead4" />
            </g>

            {/* Deflected Curling Shot + Crisp Impact Spark Burst */}
            <rect x={236} y={64} width={2} height={22} fill="#5eead4" />
            <rect x={228} y={74} width={18} height={2} fill="#5eead4" />
            <rect x={234} y={72} width={6} height={6} fill="#ffffff" />
            <PixelFootball x={246} y={62} />
            <rect x={256} y={58} width={28} height={2} fill="#fde047" opacity={0.7} />
          </g>
        )}

        {/* ── 19) CUP GIANT KILLING (Towering Dark Giant Cracked Crown vs Leaping Underdog) ── */}
        {kind === 'cup_giant_killing' && (
          <g>
            <StadiumArchitecture seed={`cgk-${playerSeed}`} accentA={leftColor} accentB="#fde047" />
            <g shapeRendering="auto">
              <polygon points="28,12 110,144 176,144 48,12" fill={`url(#${beamId})`} />
              <ellipse cx={160} cy={76} rx={146} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Giant Silhouette Wall + Cracked Crown on Right */}
            <rect x={236} y={32} width={76} height={92} fill="#0c111d" opacity={0.9} />
            <rect x={238} y={34} width={72} height={88} fill="#151e30" />
            <rect x={236} y={32} width={76} height={2} fill={rightColor} />
            {/* Cracked Giant Crown */}
            <rect x={254} y={18} width={16} height={12} fill="#b45309" />
            <rect x={278} y={20} width={16} height={10} fill="#92400e" />
            {/* Lightning crack through giant monolith */}
            <rect x={272} y={16} width={3} height={26} fill="#fde047" />
            <rect x={269} y={42} width={4} height={18} fill="#facc15" />
            <rect x={273} y={60} width={3} height={22} fill="#fde047" />

            {/* Underdog Club Crest + Silver Cup + Celebrating Hero on Left */}
            <PixelShield x={32} y={52} primary={leftColor} accent="#fde047" rim="#f8fafc" />
            <PixelTrophyCup x={166} y={88} />
            <PixelFootballer
              x={108}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />

            {/* Cup Upset Night Fireworks */}
            {[96, 178].map((fx, i) => (
              <g key={`gfw-${fx}`}>
                <rect x={fx} y={18 + i * 6} width={2} height={2} fill="#ffffff" />
                <rect x={fx} y={11 + i * 6} width={1} height={5} fill="#fde047" />
                <rect x={fx} y={22 + i * 6} width={1} height={5} fill="#fde047" />
                <rect x={fx - 7} y={18 + i * 6} width={5} height={1} fill={leftColor} />
                <rect x={fx + 4} y={18 + i * 6} width={5} height={1} fill={leftColor} />
              </g>
            ))}
          </g>
        )}

        {/* ── 20) TITLE RACE MAGIC (Mechanical Countdown Gantry + Lead Progress Gauge + Manager) ── */}
        {kind === 'title_race_magic' && (
          <g>
            <StadiumArchitecture seed={`trm-${playerSeed}`} accentA={leftColor} accentB="#f59e0b" />
            <g shapeRendering="auto">
              <polygon points="34,12 134,144 226,144 54,12" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={66} rx={152} ry={54} fill={`url(#${glowId})`} />
            </g>

            {/* Grand Mechanical Title-Race Countdown Gantry */}
            <rect x={86} y={12} width={188} height={36} fill="#090d16" />
            <rect x={86} y={12} width={188} height={2} fill="#f59e0b" />
            <rect x={86} y={46} width={188} height={2} fill="#78350f" />
            <rect x={86} y={12} width={2} height={36} fill="#475569" />
            <rect x={272} y={12} width={2} height={36} fill="#475569" />
            {/* Pixel Crown Icon inside Gantry */}
            <rect x={98} y={28} width={14} height={4} fill="#f59e0b" />
            <rect x={98} y={22} width={2} height={6} fill="#fde047" />
            <rect x={104} y={20} width={2} height={8} fill="#fef9c3" />
            <rect x={110} y={22} width={2} height={6} fill="#fde047" />
            {/* Stepped Title-Race Progress Blocks */}
            {[122, 136, 150, 164, 178, 192, 206, 220, 234, 248].map((bx, i) => (
              <rect
                key={`mg-${bx}`}
                x={bx}
                y={22}
                width={10}
                height={14}
                fill={i < 8 ? (i >= 6 ? '#fde047' : '#f59e0b') : '#1e293b'}
              />
            ))}

            {/* Club Shield + Manager Pumping Fist + Star Player */}
            <PixelShield x={42} y={62} primary={leftColor} accent="#fde047" rim="#f59e0b" />
            <EmbeddedManagerSprite
              x={166}
              y={80}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="cheer_grin"
              pose="fist_pump"
            />
            <PixelFootballer
              x={236}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#fde047"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
          </g>
        )}

        {/* ── 21) YOUTH DEBUT TUNNEL (1-Point Perspective Academy Tunnel Opening to Floodlit Pitch) ── */}
        {kind === 'youth_debut_tunnel' && (
          <g>
            {/* Dark Concrete Academy Tunnel Frame */}
            <rect x={0} y={0} width={W} height={H} fill="#070b13" />
            <g shapeRendering="auto">
              <polygon points="0,0 106,22 106,114 0,144" fill="#101828" />
              <polygon points="360,0 254,22 254,114 360,144" fill="#101828" />
              <polygon points="106,114 254,114 314,144 46,144" fill="#34d399" opacity={0.14} />
            </g>
            {/* Tunnel Ribs & Hanging Academy Pennants */}
            {[22, 54, 82].map((tx, i) => (
              <g key={`yt-${tx}`}>
                <rect x={tx} y={10 + i * 4} width={3} height={116 - i * 8} fill={leftColor} opacity={0.62 - i * 0.14} />
                <rect x={W - tx - 3} y={10 + i * 4} width={3} height={116 - i * 8} fill={leftColor} opacity={0.62 - i * 0.14} />
              </g>
            ))}
            {/* Blinding Floodlit Pitch Beyond Tunnel Opening */}
            <rect x={104} y={20} width={152} height={96} fill="#090d13" />
            <rect x={106} y={22} width={148} height={58} fill="#0e2a45" />
            <rect x={114} y={26} width={132} height={42} fill="#38bdf8" opacity={0.22} />
            <rect x={128} y={32} width={104} height={28} fill="#fef9c3" opacity={0.22} />
            <rect x={106} y={80} width={148} height={34} fill="#105932" />
            <rect x={106} y={86} width={148} height={1} fill="#ffffff" opacity={0.55} />
            <rect x={106} y={22} width={148} height={2} fill="#34d399" />

            {/* Rising Star Prospect Stepping Out + Academy Coach/Manager Behind */}
            <PixelFootballer
              x={170}
              y={84}
              pose="training"
              jerseyColor={leftColor}
              accentColor="#6ee7b7"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <EmbeddedManagerSprite
              x={116}
              y={86}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="smug_wink"
              pose="arms_crossed_smug"
            />
            <PixelShield x={274} y={50} primary={leftColor} accent="#6ee7b7" rim="#34d399" />
          </g>
        )}

        {/* ── 22) MEDICAL INJURY BLOW (Clinical ECG/MRI Medical Room + Exam Bed + Worried Manager) ── */}
        {kind === 'medical_injury_blow' && (
          <g>
            <IndoorBackdrop wallTop="#08141a" wallMid="#0f212b" floor="#0e161d" accent="#f43f5e" />
            <g shapeRendering="auto">
              <ellipse cx={180} cy={70} rx={148} ry={50} fill={`url(#${glowId})`} />
            </g>

            {/* Illuminated MRI Scan Lightbox (Left Wall) */}
            <rect x={26} y={18} width={68} height={48} fill="#090d13" />
            <rect x={28} y={20} width={64} height={44} fill="#122b3a" />
            <rect x={32} y={24} width={24} height={36} fill="#07131c" />
            <rect x={41} y={28} width={6} height={26} fill="#94a3b8" opacity={0.75} />
            <rect x={42} y={38} width={4} height={6} fill="#f43f5e" />
            <rect x={60} y={24} width={28} height={36} fill="#07131c" />
            {/* Glowing Green ECG Waveform */}
            <rect x={62} y={42} width={8} height={1} fill="#34d399" />
            <rect x={70} y={36} width={2} height={12} fill="#34d399" />
            <rect x={72} y={32} width={2} height={18} fill="#6ee7b7" />
            <rect x={74} y={42} width={12} height={1} fill="#34d399" />

            {/* Red Medical Cross Plaque (Center Wall) */}
            <rect x={164} y={18} width={32} height={32} fill="#182230" />
            <rect x={166} y={20} width={28} height={28} fill="#f8fafc" />
            <rect x={176} y={24} width={8} height={20} fill="#e11d48" />
            <rect x={170} y={30} width={20} height={8} fill="#e11d48" />

            {/* Clinical Examination Bed + Ice Pack + Crutch */}
            <rect x={44} y={96} width={118} height={10} fill="#e2e8f0" />
            <rect x={44} y={104} width={118} height={4} fill="#94a3b8" />
            <rect x={48} y={108} width={4} height={18} fill="#475569" />
            <rect x={154} y={108} width={4} height={18} fill="#475569" />
            <rect x={48} y={90} width={22} height={6} fill="#f8fafc" />
            <rect x={102} y={90} width={18} height={6} fill="#38bdf8" />
            {/* Dejected Injured Player Sitting Beside Bed */}
            <PixelFootballer
              x={172}
              y={86}
              pose="dejected"
              jerseyColor={leftColor}
              accentColor="#fda4af"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            {/* Worried Manager Checking Medical Chart */}
            <EmbeddedManagerSprite
              x={244}
              y={82}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="dizzy_shock"
              pose="hands_on_head_despair"
            />
          </g>
        )}

        {/* ── 23) TACTICAL PRESSURE (Late-Night War Room + Red Counter-Press Chalkboard + Dossiers) ── */}
        {kind === 'tactical_pressure' && (
          <g>
            <IndoorBackdrop wallTop="#0b0f18" wallMid="#141a28" floor="#12141e" accent="#f43f5e" />
            <g shapeRendering="auto">
              <polygon points="164,0 112,138 248,138 196,0" fill={`url(#${beamId})`} />
              <ellipse cx={180} cy={68} rx={144} ry={52} fill={`url(#${glowId})`} />
            </g>

            {/* Oversized Illuminated Tactical Chalkboard (Center Wall) */}
            <rect x={76} y={14} width={160} height={74} fill="#090d13" />
            <rect x={78} y={16} width={156} height={70} fill="#334155" />
            <rect x={82} y={20} width={148} height={62} fill="#0c2f1f" />
            <rect x={155} y={20} width={2} height={62} fill="#e2e8f0" opacity={0.25} />
            {/* Blue Team Nodes vs Red Counter-Press Arrows */}
            {[96, 114, 114, 134, 134].map((nx, idx) => (
              <rect
                key={`tp-b-${idx}`}
                x={nx}
                y={28 + idx * 10}
                width={5}
                height={5}
                fill="#38bdf8"
              />
            ))}
            {[178, 196, 196, 214].map((nx, idx) => (
              <rect
                key={`tp-r-${idx}`}
                x={nx}
                y={30 + idx * 12}
                width={5}
                height={5}
                fill="#f43f5e"
              />
            ))}
            {/* Red Exposed Danger Arrows */}
            <rect x={144} y={38} width={30} height={2} fill="#f43f5e" />
            <rect x={142} y={36} width={4} height={6} fill="#f43f5e" />
            <rect x={148} y={56} width={40} height={2} fill="#fde047" />
            <rect x={146} y={54} width={4} height={6} fill="#fde047" />

            {/* Analysis Desk + Glowing Laptop + Scouting Dossiers */}
            <rect x={44} y={108} width={180} height={20} fill="#2d1c13" />
            <rect x={44} y={108} width={180} height={2} fill="#5c3924" />
            <rect x={64} y={96} width={26} height={12} fill="#1e293b" />
            <rect x={66} y={98} width={22} height={8} fill="#38bdf8" opacity={0.7} />
            <rect x={108} y={102} width={28} height={6} fill="#fef3c7" />
            <rect x={112} y={100} width={24} height={2} fill="#f43f5e" />

            {/* Pressured Manager Analyzing Board */}
            <EmbeddedManagerSprite
              x={256}
              y={80}
              avatar={managerAvatar}
              clubPrimaryColor={userKitColor}
              clubSecondaryColor={clubSecondaryColor}
              expression="fierce_glare"
              pose="arms_crossed_smug"
            />
          </g>
        )}

        {/* ── 24) UCL KNOCKOUT NIGHT (Midnight Starball Arch + Blue/Gold Tifo + European Spotlight) ── */}
        {kind === 'ucl_knockout_night' && (
          <g>
            <SkyBands
              bands={[
                { y: 0, h: 18, c: '#03081a' },
                { y: 18, h: 18, c: '#071436' },
                { y: 36, h: 18, c: '#0d2254' },
              ]}
            />
            <Starfield seed={`ucl-st-${playerSeed}`} count={36} yMax={40} />
            <g shapeRendering="auto">
              <polygon points="24,10 132,144 228,144 42,10" fill="#38bdf8" opacity={0.08} />
              <polygon points="336,10 132,144 228,144 318,10" fill="#38bdf8" opacity={0.08} />
              <ellipse cx={180} cy={62} rx={152} ry={54} fill={`url(#${glowId})`} />
            </g>

            {/* UCL Midnight Stadium Stands + Blue/Gold Tifo Mosaic */}
            <rect x={0} y={48} width={W} height={3} fill="#1d4ed8" />
            <rect x={0} y={51} width={W} height={28} fill="#0a1634" />
            {[16, 48, 80, 248, 280, 312].map((tx, i) => (
              <rect
                key={`tifo-${tx}`}
                x={tx}
                y={56}
                width={22}
                height={14}
                fill={i % 2 === 0 ? '#1d4ed8' : '#f59e0b'}
                opacity={0.72}
              />
            ))}
            <StadiumCrowd seed={`ucl-cr-${playerSeed}`} y={52} h={24} accentA="#38bdf8" accentB="#fde047" flashes={16} />
            <FloodlightTower x={14} y={10} h={38} />
            <FloodlightTower x={332} y={10} h={38} />

            {/* Central Glowing 8-Star UCL Starball Arch */}
            <rect x={152} y={12} width={56} height={56} fill="#071330" opacity={0.85} />
            <rect x={152} y={12} width={56} height={2} fill="#38bdf8" />
            <rect x={152} y={66} width={56} height={2} fill="#38bdf8" />
            <rect x={152} y={12} width={2} height={56} fill="#38bdf8" />
            <rect x={206} y={12} width={2} height={56} fill="#38bdf8" />
            {[
              [180, 20], [194, 26], [198, 40], [194, 54],
              [180, 60], [166, 54], [162, 40], [166, 26],
            ].map(([sx, sy], idx) => (
              <g key={`ust-${idx}`}>
                <rect x={sx - 1} y={sy - 2} width={2} height={4} fill="#ffffff" />
                <rect x={sx - 2} y={sy - 1} width={4} height={2} fill="#bae6fd" />
              </g>
            ))}
            <rect x={176} y={36} width={8} height={8} fill="#38bdf8" />
            <rect x={178} y={38} width={4} height={4} fill="#ffffff" />

            <MowedPitch hoardingColor="#1d4ed8" />

            {/* Club vs Rival Shields + Star Under European Spotlight */}
            <PixelShield x={42} y={56} primary={leftColor} accent="#f8fafc" rim="#38bdf8" />
            <PixelShield x={298} y={56} primary={rightColor} accent="#f8fafc" rim="#38bdf8" />
            <PixelFootballer
              x={170}
              y={84}
              pose="celebrate"
              jerseyColor={leftColor}
              accentColor="#bae6fd"
              seed={playerSeed}
              isGoalkeeper={isGk}
            />
            <PixelFootball x={202} y={110} />
          </g>
        )}

        {/* Crisp Cinematic Edge Vignette */}
        <rect x={0} y={0} width={W} height={2} fill="#02040a" opacity={0.55} />
        <rect x={0} y={H - 2} width={W} height={2} fill="#02040a" opacity={0.65} />
      </svg>

      {/* Crisp Editorial Lower-Third Bar (never overlaps pixel art) */}
      <div
        className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5 bg-canvas"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-3 w-1 rounded-xs shrink-0"
            style={{ backgroundColor: glowColor }}
            aria-hidden="true"
          />
          <span className="text-[11px] sm:text-xs font-extrabold text-slate-100 truncate">
            {captionPrimary}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 min-w-0">
          {captionScore && (
            <span className="rounded border border-amber-400/40 bg-amber-500/12 px-1.5 py-px font-mono text-[10px] font-black text-amber-200 whitespace-nowrap tabular-nums">
              {captionScore}
            </span>
          )}
          <span className="text-[10px] sm:text-[11px] font-bold text-amber-300/95 truncate">
            {captionSub}
          </span>
        </div>
      </div>
    </div>
  );
}
