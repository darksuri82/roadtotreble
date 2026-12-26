import {
  makePlayerAppearance,
  PLAYER_HAIR_COLOR_PALETTES,
  PLAYER_SKIN_PALETTES,
  type HairColorPalette,
  type PlayerAppearance,
  type PlayerBeardStyleId,
  type PlayerHairColorId,
  type PlayerSkinTone,
  type SkinPalette,
} from '../types/appearance';
import type { ManagerGenderId, ManagerHairStyleId, ManagerOutfitId, ManagerSkinToneId } from '../types/game';
import type { PhoneChannelId, PhoneMood } from '../types/managerPhone';
import {
  bakeManagerPortraitGrid,
  managerHeadJoint,
  mixManagerHex,
  scaleManagerHex,
  type ManagerRigExpression,
  type ManagerRigFaceAccent,
  type ManagerRigSource,
} from './clubhouseManagerRig';
import { PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from './pitchPixelSprites';
import { HERO_ART_SCALE, HERO_CELL, heroFrameGrid, renderHeroFrame } from './pitchHeroSpriteRig';
import type { SdPose } from './pitchSdSpriteRig';

// ============================================================================
// v12.91 sender portraits for the manager's phone
// ----------------------------------------------------------------------------
// v15.3 The coaches' rig draws the bust, face and mood included, at the size of the players' portraits; this
// file crops a 48x48 window and adds the prop that tells the job (chair, contract, phone, whistle, headset,
// press pass). Everything is whole pixels, light from the upper left. Players are not redrawn here: their
// portrait is a crop of the very frame they stand in on the match pitch (see bakePlayerBust).
// ============================================================================

/** the same head and shoulders as v12.91's 32 pixels, one and a half times as many a side */
export const PHONE_PORTRAIT_CELL = 32 * HERO_ART_SCALE;
/** the match art carries a good many shades of skin, hair and cloth: hardly any of them is merged */
export const PHONE_PORTRAIT_COLOR_LIMIT = 72;
export const PHONE_PORTRAIT_CACHE_MAX = 64;

const N = PHONE_PORTRAIT_CELL;
const INK = '#141016';

export const PHONE_PORTRAIT_CHANNELS: readonly PhoneChannelId[] = [
  'board',
  'sponsor',
  'agent',
  'club',
  'staff',
  'captain',
  'player',
  'media_office',
  'rival_manager',
  'former_player',
  'press',
];

export const PHONE_PORTRAIT_MOODS: readonly PhoneMood[] = [
  'neutral',
  'hopeful',
  'pleased',
  'troubled',
  'stern',
  'angry',
];

export interface PhonePortraitInput {
  /** a PhoneChannelId; anything else is drawn as the head coach */
  readonly channel: string;
  /** sender name or id: picks one of a few looks where the channel has several */
  readonly seed: string;
  /** a PhoneMood; anything else is neutral */
  readonly mood?: string;
  /** #rgb / #rrggbb. Tie (sponsor), scarf (club), kit (staff, captain, player), lanyard (media office) */
  readonly accentColor?: string;
  /** captain / player only: what the match pitch draws that player with. Without it the seed picks a look. */
  readonly player?: PhonePortraitPlayer;
  /** staff only: the coach the club has hired, as the manager rig draws him or her on every other screen */
  readonly coach?: ManagerRigSource;
}

export interface PhonePortraitPlayer {
  readonly id: string;
  readonly isGk: boolean;
  readonly appearance: PlayerAppearance;
  readonly kitSecondary: string;
}

export interface PhonePortraitPath {
  readonly fill: string;
  readonly d: string;
}

export interface PhonePortraitArt {
  readonly size: number;
  /** row-major `size` x `size` cells, null = see-through corner */
  readonly cells: readonly (string | null)[];
  readonly paths: readonly PhonePortraitPath[];
}

// ----------------------------------------------------------------------------
// Input guards
// ----------------------------------------------------------------------------

export function resolvePhonePortraitChannel(channel: string): PhoneChannelId {
  return PHONE_PORTRAIT_CHANNELS.find((c) => c === channel) ?? 'staff';
}

export function resolvePhonePortraitMood(mood: string | undefined): PhoneMood {
  return PHONE_PORTRAIT_MOODS.find((m) => m === mood) ?? 'neutral';
}

function normalizeHex(hex: string | undefined, fallback: string): string {
  const clean = (hex ?? '').trim().replace('#', '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(clean)) return `#${clean}`;
  if (/^[0-9a-f]{3}$/.test(clean)) return `#${clean.split('').map((c) => c + c).join('')}`;
  return fallback;
}

/** FNV-1a, so the same sender always gets the same face. */
function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // one extra stir: short Korean names differ only in the last few bits otherwise
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

function luminance(hex: string): number {
  const v = Number.parseInt(hex.slice(1), 16);
  return 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
}

// ----------------------------------------------------------------------------
// Looks
// ----------------------------------------------------------------------------

type PropId =
  | 'chair'
  | 'contract'
  | 'phone_call'
  | 'scarf'
  | 'whistle'
  | 'headset'
  | 'press_pass'
  | 'none';

interface Cast {
  readonly gender: ManagerGenderId;
  readonly skin: PlayerSkinTone;
  readonly hairStyle: ManagerHairStyleId;
  readonly hairColor: PlayerHairColorId;
  readonly outfit: ManagerOutfitId;
  readonly beard?: PlayerBeardStyleId;
}

interface ChannelStyle {
  readonly casts: readonly Cast[];
  readonly prop: PropId;
  /** jacket / coat colour; team wear takes the accent instead */
  readonly cloth: string;
  readonly accent: string;
  readonly bg: string;
  /** shirt or roll neck under the jacket */
  readonly inner?: string;
}

/** Looks for a player this save no longer knows (an old text from someone who has left the game's lists). */
const PLAYER_LOOKS: readonly PlayerAppearance[] = [
  makePlayerAppearance('M', 2, 'swept_back', 'light_brown', 'normal', 'none'),
  makePlayerAppearance('L', 5, 'buzz', 'black', 'normal', 'stubble'),
  makePlayerAppearance('M', 3, 'curly', 'dark_brown', 'gentle', 'goatee'),
  makePlayerAppearance('S', 1, 'spiky', 'blonde', 'normal', 'none'),
  makePlayerAppearance('L', 4, 'short_neat', 'black', 'sharp', 'full_beard'),
  makePlayerAppearance('M', 6, 'curly_top', 'black', 'normal', 'none'),
];

const STYLES: Readonly<Record<PhoneChannelId, ChannelStyle>> = {
  board: {
    casts: [{ gender: 'male', skin: 1, hairStyle: 'long_tied', hairColor: 'platinum', outfit: 'classic_suit' }],
    prop: 'chair',
    cloth: '#262a36',
    accent: '#8a2f2a',
    bg: '#4b3423',
  },
  sponsor: {
    casts: [{ gender: 'male', skin: 2, hairStyle: 'fluffy', hairColor: 'light_brown', outfit: 'classic_suit' }],
    prop: 'contract',
    cloth: '#3f5174',
    accent: '#d9482b',
    bg: '#25406f',
  },
  agent: {
    casts: [{ gender: 'male', skin: 3, hairStyle: 'slick', hairColor: 'black', outfit: 'leather_jacket' }],
    prop: 'phone_call',
    cloth: '#22262f',
    accent: '#94a3b8',
    bg: '#4a3a68',
  },
  club: {
    casts: [
      { gender: 'female', skin: 2, hairStyle: 'updo_bun', hairColor: 'ginger', outfit: 'female_heritage_scarf_coat' },
      { gender: 'male', skin: 2, hairStyle: 'bald', hairColor: 'dark_brown', outfit: 'heritage_scarf_coat' },
      { gender: 'female', skin: 4, hairStyle: 'bob', hairColor: 'dark_brown', outfit: 'female_heritage_scarf_coat' },
    ],
    prop: 'scarf',
    cloth: '#5a6072',
    accent: '#b4232f',
    bg: '#5a262e',
  },
  staff: {
    casts: [{ gender: 'male', skin: 4, hairStyle: 'cap', hairColor: 'dark_brown', outfit: 'team_tracksuit' }],
    prop: 'whistle',
    cloth: '#1f8a5b',
    accent: '#1f8a5b',
    bg: '#2f4858',
  },
  // captain and player take their picture from the match sprite: only the colours are used
  captain: { casts: [], prop: 'none', cloth: '#2563c9', accent: '#2563c9', bg: '#5c4a1c' },
  player: { casts: [], prop: 'none', cloth: '#2563c9', accent: '#2563c9', bg: '#1f5140' },
  media_office: {
    casts: [
      { gender: 'female', skin: 2, hairStyle: 'ponytail', hairColor: 'light_brown', outfit: 'female_blazer' },
      { gender: 'male', skin: 4, hairStyle: 'buzz', hairColor: 'black', outfit: 'classic_suit' },
    ],
    prop: 'headset',
    cloth: '#4a4f63',
    accent: '#2fa7a0',
    bg: '#1f5560',
  },
  rival_manager: {
    casts: [
      { gender: 'male', skin: 2, hairStyle: 'slick', hairColor: 'gray', outfit: 'navy_coat' },
      { gender: 'male', skin: 3, hairStyle: 'shaved', hairColor: 'black', outfit: 'puffer_jacket', beard: 'full_beard' },
      { gender: 'male', skin: 5, hairStyle: 'buzz', hairColor: 'black', outfit: 'navy_coat' },
    ],
    prop: 'none',
    cloth: '#33456b',
    accent: '#94a3b8',
    bg: '#4a4f5e',
    inner: '#8a93a6',
  },
  former_player: {
    casts: [
      { gender: 'male', skin: 2, hairStyle: 'fluffy', hairColor: 'dark_brown', outfit: 'casual_shirt', beard: 'stubble' },
      { gender: 'male', skin: 5, hairStyle: 'curly', hairColor: 'black', outfit: 'casual_shirt', beard: 'goatee' },
      { gender: 'male', skin: 1, hairStyle: 'long_tied', hairColor: 'blonde', outfit: 'casual_shirt' },
    ],
    prop: 'none',
    cloth: '#5f83ad',
    accent: '#8b5e34',
    bg: '#3d4f33',
  },
  press: {
    casts: [
      { gender: 'male', skin: 2, hairStyle: 'curly', hairColor: 'dark_brown', outfit: 'casual_shirt', beard: 'stubble' },
      { gender: 'female', skin: 3, hairStyle: 'pixie', hairColor: 'light_brown', outfit: 'female_trench' },
      { gender: 'male', skin: 1, hairStyle: 'bald', hairColor: 'gray', outfit: 'casual_shirt' },
    ],
    prop: 'press_pass',
    cloth: '#a98b62',
    accent: '#c2472f',
    bg: '#5b5140',
  },
};

/** Which of the three reporters asks for a paper ('프리미어 데일리'): the picture of the interview shows the same head. */
export function getPressCastIndex(paper: string): number {
  return hashSeed(`press:${paper.replace(/ 기자$/, '')} 기자`) % STYLES.press.casts.length;
}

/** The darkest tone takes one step of light, or closed eyes and mouth lines sink into it on a small chip. */
function portraitSkin(tone: PlayerSkinTone): SkinPalette {
  const skin = PLAYER_SKIN_PALETTES[tone];
  if (tone !== 6) return skin;
  return {
    ...skin,
    base: mixManagerHex(skin.base, skin.highlight, 0.55),
    highlight: mixManagerHex(skin.highlight, '#ffd9b8', 0.16),
  };
}

const TEAM_WEAR: ReadonlySet<ManagerOutfitId> = new Set<ManagerOutfitId>(['team_tracksuit']);

interface Look {
  readonly channel: PhoneChannelId;
  readonly cast: Cast;
  readonly castKey: string;
  readonly skin: SkinPalette;
  readonly hair: HairColorPalette;
  /** a hired coach comes with his own colours and clothes */
  readonly source?: ManagerRigSource;
  readonly accent: string;
  readonly trim: string;
  readonly style: ChannelStyle;
}

function resolveLook(input: PhonePortraitInput): Look {
  const channel = resolvePhonePortraitChannel(input.channel);
  const style = STYLES[channel];
  const accent = normalizeHex(input.accentColor, style.accent);
  const trim = luminance(accent) > 165 ? '#273349' : '#f1f5f9';
  const coach = channel === 'staff' || channel === 'rival_manager' ? input.coach : undefined;
  if (coach) return { channel, ...coachLook(coach), accent, trim, style };
  const cast = style.casts[hashSeed(input.seed) % style.casts.length];
  return {
    channel,
    cast,
    skin: portraitSkin(cast.skin),
    hair: PLAYER_HAIR_COLOR_PALETTES[cast.hairColor],
    castKey: [
      cast.gender,
      cast.skin,
      cast.hairStyle,
      cast.hairColor,
      cast.outfit,
      cast.beard ?? 'none',
    ].join(','),
    accent,
    trim,
    style,
  };
}

const COACH_SKIN: Readonly<Record<ManagerSkinToneId, PlayerSkinTone>> = { light: 1, peach: 2, warm: 3, tan: 4, deep: 5 };

function coachLook(source: ManagerRigSource): Pick<Look, 'cast' | 'castKey' | 'skin' | 'hair' | 'source'> {
  const { gender, skinTone, hairStyle, hairColor, outfit } = source.avatarConfig;
  return {
    // only the skin step, the hair cut and the gender are read from here: the colours are his own
    cast: { gender: gender ?? 'male', skin: COACH_SKIN[skinTone], hairStyle, hairColor: 'dark_brown', outfit },
    castKey: ['coach', gender, skinTone, hairStyle, hairColor, outfit, source.topMain].join(','),
    skin: {
      base: source.skinBase,
      shadow: source.skinShadow,
      highlight: source.skinHighlight,
      blush: source.skinBlush,
    },
    hair: { base: source.hairBase, shadow: source.hairShadow, highlight: source.hairHighlight },
    source,
  };
}

function rigSource(look: Look): ManagerRigSource {
  if (look.source) return look.source;
  const { cast, style, accent, trim, skin, hair } = look;
  const teamWear = TEAM_WEAR.has(cast.outfit);
  const cloth = teamWear ? accent : style.cloth;
  // near-black kits lift their shade so folds stay visible, bright kits lose their highlight instead
  const lum = luminance(cloth);
  const lift = lum < 40 ? 0.3 : 0.16;
  return {
    avatarConfig: {
      gender: cast.gender,
      skinTone: 'peach',
      hairStyle: cast.hairStyle,
      hairColor: 'brown',
      outfit: cast.outfit,
    },
    clubPrimary: accent,
    clubSecondary: trim,
    skinBase: skin.base,
    skinShadow: skin.shadow,
    skinHighlight: skin.highlight,
    skinBlush: skin.blush,
    hairBase: hair.base,
    hairShadow: hair.shadow,
    // dyed tips are a sprite detail; on a bust the same colour would sit on every strand
    hairHighlight: hair.isDyedTips ? '#4a4658' : hair.highlight,
    topMain: cloth,
    topShade: mixManagerHex(scaleManagerHex(cloth, 0.7), '#141a2c', 0.18),
    topHighlight: mixManagerHex(cloth, '#ffffff', lift),
    topAccent: teamWear || style.prop === 'scarf' ? trim : accent,
    innerMain: style.prop === 'scarf' ? accent : (style.inner ?? '#eef2f7'),
    bottomMain: '#1e2430',
    shoeMain: '#1b1d24',
  };
}

// ----------------------------------------------------------------------------
// Canvas
// ----------------------------------------------------------------------------

class Bust {
  public readonly size: number;
  public readonly col: (string | null)[];

  public constructor() {
    this.size = N;
    this.col = Array.from({ length: N * N }, () => null);
  }

  public get(x: number, y: number): string | null {
    const n = this.size;
    if (x < 0 || y < 0 || x >= n || y >= n) return null;
    return this.col[y * n + x];
  }

  public set(x: number, y: number, c: string): void {
    const n = this.size;
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    this.col[y * n + x] = c;
  }

  /** Letter art; '.' leaves the pixel below. */
  public stamp(x: number, y: number, rows: readonly string[], ink: Readonly<Record<string, string>>): void {
    for (let r = 0; r < rows.length; r += 1) {
      for (let i = 0; i < rows[r].length; i += 1) {
        const c = ink[rows[r][i]];
        if (c) this.set(x + i, y + r, c);
      }
    }
  }
}

/** Where the face art's column 0, row 0 lands in the portrait: the head joint is its column 17, row 20. */
interface HeadAnchor {
  readonly x: number;
  readonly y: number;
}

// ----------------------------------------------------------------------------
// Props
// ----------------------------------------------------------------------------

function tones(base: string): { hi: string; base: string; sh: string } {
  return {
    hi: mixManagerHex(base, '#ffffff', 0.3),
    base,
    sh: mixManagerHex(scaleManagerHex(base, 0.66), '#141a2c', 0.16),
  };
}

/** A white tie vanishes on a white shirt and a black headset on dark hair: small parts keep some distance. */
function smallPartColor(hex: string): string {
  const lum = luminance(hex);
  if (lum > 200) return mixManagerHex(hex, '#475569', 0.42);
  if (lum < 40) return mixManagerHex(hex, '#94a3b8', 0.38);
  return hex;
}

function drawProp(b: Bust, look: Look, head: HeadAnchor): void {
  const { style, accent, skin } = look;
  const acc = tones(smallPartColor(accent));
  const cloth = tones(style.cloth);
  const hand = { K: INK, H: skin.highlight, B: skin.base, N: skin.shadow };
  switch (style.prop) {
    case 'contract':
      // the offer in his hand
      b.stamp(
        1,
        31,
        [
          '.KKKKKKKKKK....',
          'KWWWWWWWWWWK...',
          'KWAAAAAWWWWK...',
          'KWAAAAAWWWWK...',
          'KWWWWWWWWWWK...',
          'KWllllllllWK...',
          'KWWWWWWWWKKKK..',
          'KWlllllWKHHBBK.',
          'KWWWWWWWKBBBNK.',
          'KWllllWWWKKKKK.',
          'KWWWWWWWKHHBBNK',
          'KWlllllWKBBBBNK',
          'KWWWWWWWWKKKKK.',
          'KWWAAWWWKHBBNK.',
          'KWWWWWWWKBBBNK.',
          'KWWWWWWWWKKKK..',
          'KWWWWWWWWWWK...',
        ],
        { ...hand, W: '#f4f7fb', l: '#aab6c8', A: acc.base },
      );
      break;
    case 'phone_call':
      b.stamp(
        head.x + 27,
        head.y + 13,
        [
          '..KKKK....',
          '.KDDDSK...',
          '.KDDDSKKK.',
          '.KDDDSHHBK',
          '.KDDDSBBNK',
          '.KDDDSKKKK',
          '.KDDDSHHBK',
          '.KDDDSBBNK',
          '.KDDDSKKKK',
          '.KDDDSHBBK',
          '.KDDDSBBNK',
          '.KDDDKBBNK',
          '..KKKKNNK.',
          '...KjJJJjK',
          '...KjJJjjK',
          '..KjJJjjjK',
          '..KjJJjjK.',
          '.KjJJjjjK.',
          '.KjJJjjK..',
          'KjJJjjjK..',
          'KjJJjjK...',
          'KjJjjjK...',
        ],
        { ...hand, D: '#2f3643', S: '#8fb4d9', J: cloth.hi, j: cloth.base },
      );
      break;
    case 'whistle':
      b.stamp(
        16,
        head.y + 34,
        [
          'C...............C',
          'cC.............Cc',
          '.cC...........Cc.',
          '..cC.........Cc..',
          '...cC.......Cc...',
          '....cKKKKKKKKKK..',
          '....KSSSSSSSSSSK.',
          '....KSSKKSSssssK.',
          '....KSSKKSsKKKK..',
          '....KSSSSssK.....',
          '.....KsssKK......',
          '......KKK........',
        ],
        { C: '#f6c945', c: '#a87a1c', K: INK, S: '#e8edf4', s: '#9aa6b8' },
      );
      break;
    case 'headset': {
      drawHeadband(b, head, acc);
      const h = { K: INK, S: '#e3e9f2', s: '#97a3b6', A: acc.base, a: acc.sh, D: '#2a2f3b', d: '#59627a' };
      b.stamp(head.x + 1, head.y + 15, ['..KKKK', '.KSSsK', 'KAASsK', 'KAaSsK', 'KAaSsK', 'KAaSsK', 'KAaSsK', 'KaaSsK', '.KSssK', '..KKKK'], h);
      b.stamp(head.x + 28, head.y + 15, ['KKKK..', 'KSSsK.', 'KSsAAK', 'KSsAaK', 'KSsAaK', 'KSsAaK', 'KSsAaK', 'KSsaaK', 'KsssK.', 'KKKK..'], h);
      // the boom runs under the cheek and stops short of the mouth
      b.stamp(head.x + 5, head.y + 25, ['dD......', '.dD.....', '..dDDKK.', '....DKdK', '.....KK.'], h);
      drawPass(b, acc);
      break;
    }
    case 'press_pass':
      drawPass(b, acc);
      break;
    default:
      break;
  }
}

/** Three pixels of band along the top contour of whatever hair is there. */
function drawHeadband(b: Bust, head: HeadAnchor, tone: { readonly hi: string; readonly base: string; readonly sh: string }): void {
  for (let lx = 3; lx <= 31; lx += 1) {
    const x = head.x + lx;
    let top = 0;
    while (top < N && b.get(x, top) === null) top += 1;
    if (top >= head.y + 16) continue;
    [INK, tone.hi, tone.base, tone.sh].forEach((c, i) => b.set(x, top + i, c));
  }
}

/** Lanyard and a white card on the chest. */
function drawPass(b: Bust, cord: { readonly base: string; readonly sh: string }): void {
  b.stamp(
    17,
    35,
    [
      'A.............A',
      'aA...........Aa',
      '.aA.........Aa.',
      '..KKKKKKKKKKK..',
      '..KAAAAAAAAAK..',
      '..KaaaaaaaaaK..',
      '..KDDDWWWWWWK..',
      '..KDDDWllllWK..',
      '..KDDDWWWWWWK..',
      '..KDDDWlllWWK..',
      '..KWWWWWWWWWK..',
      '..KKKKKKKKKKK..',
    ],
    { A: cord.base, a: cord.sh, K: INK, W: '#eef2f7', l: '#a3aebf', D: '#6b7688' },
  );
}

/** Props that stand behind the bust: painted only where nothing is drawn yet. */
function drawBehind(b: Bust, look: Look): void {
  if (look.style.prop !== 'chair') return;
  // the chairman's high-backed chair: buttoned leather, lit from the left
  for (let y = 7; y < N; y += 1) {
    const round = y < 13 ? [7, 4, 3, 2, 1, 1][y - 7] : 0;
    const x0 = 2 + round;
    const x1 = N - 3 - round;
    for (let x = x0; x <= x1; x += 1) {
      if (b.get(x, y) !== null) continue;
      const side = Math.min(x - x0, x1 - x);
      const tuft = (y + (Math.floor((x - 2) / 7) % 2) * 5) % 10 === 4 && (x - 2) % 7 === 3;
      const c = side === 0 || y === 7 ? INK : side === 1 && x < N / 2 ? '#c9745a' : side <= 3 ? (x < N / 2 ? '#a9563c' : '#6f3426') : tuft ? '#4a241b' : (x + y) % 14 === 0 || (x - y + 98) % 14 === 0 ? '#6f3426' : '#84402d';
      b.set(x, y, c);
    }
  }
}

// ----------------------------------------------------------------------------
// Bake
// ----------------------------------------------------------------------------

function isCorner(x: number, y: number, n: number): boolean {
  const cx = Math.min(x, n - 1 - x);
  const cy = Math.min(y, n - 1 - y);
  return cx + cy < Math.round(n / 16);
}

function backdrop(look: Pick<Look, 'channel' | 'accent' | 'style'>): { upper: string; lower: string; rim: string } {
  // the other club's own colour sits behind its executive
  const base = look.channel === 'club' ? mixManagerHex(look.accent, '#1a2030', 0.62) : look.style.bg;
  return {
    upper: base,
    lower: mixManagerHex(scaleManagerHex(base, 0.76), '#10162a', 0.12),
    rim: mixManagerHex(base, '#ffffff', 0.16),
  };
}

/** Folds the rarest near-duplicate shades together until the portrait fits its colour budget. */
function limitColors(cells: (string | null)[], limit: number): void {
  const count = new Map<string, number>();
  for (const c of cells) if (c) count.set(c, (count.get(c) ?? 0) + 1);
  const rgb = (hex: string) => {
    const v = Number.parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255] as const;
  };
  while (count.size > limit) {
    const list = [...count.keys()];
    let best: { from: string; to: string; cost: number } | null = null;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = rgb(list[i]);
        const c = rgb(list[j]);
        const d = 2 * (a[0] - c[0]) ** 2 + 4 * (a[1] - c[1]) ** 2 + 3 * (a[2] - c[2]) ** 2;
        const ni = count.get(list[i]) ?? 0;
        const nj = count.get(list[j]) ?? 0;
        const cost = d * Math.min(ni, nj);
        if (!best || cost < best.cost) {
          best = ni < nj ? { from: list[i], to: list[j], cost } : { from: list[j], to: list[i], cost };
        }
      }
    }
    if (!best) return;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] === best.from) cells[i] = best.to;
    count.set(best.to, (count.get(best.to) ?? 0) + (count.get(best.from) ?? 0));
    count.delete(best.from);
  }
}

function toPaths(cells: readonly (string | null)[], n: number): PhonePortraitPath[] {
  const byFill = new Map<string, string[]>();
  for (let y = 0; y < n; y += 1) {
    let x = 0;
    while (x < n) {
      const c = cells[y * n + x];
      let run = 1;
      while (x + run < n && cells[y * n + x + run] === c) run += 1;
      if (c) {
        const parts = byFill.get(c) ?? [];
        parts.push(`M${x} ${y}h${run}v1h-${run}z`);
        byFill.set(c, parts);
      }
      x += run;
    }
  }
  return [...byFill].map(([fill, parts]) => ({ fill, d: parts.join('') }));
}

/** Each mood is one of the coaches' own faces. */
const MOOD_FACE: Readonly<Record<PhoneMood, { readonly expression: ManagerRigExpression; readonly accent: ManagerRigFaceAccent }>> = {
  neutral: { expression: 'default', accent: 'none' },
  hopeful: { expression: 'default', accent: 'hope' },
  pleased: { expression: 'celebrate', accent: 'none' },
  troubled: { expression: 'dejected', accent: 'none' },
  stern: { expression: 'default', accent: 'glare' },
  angry: { expression: 'default', accent: 'fury' },
};

function bake(look: Look, mood: PhoneMood): PhonePortraitArt {
  const grid = bakeManagerPortraitGrid({
    source: rigSource(look),
    ...MOOD_FACE[mood],
    armPose: 'walk',
    beard: look.cast.beard,
    glasses: look.style.prop === 'chair' ? '#a8792c' : undefined,
  });
  const joint = managerHeadJoint(look.cast.gender);
  let top = 0;
  while (top < joint.y && !Array.from({ length: N }, (_, x) => grid.get(joint.x - N / 2 + x, top)).some(Boolean)) top += 1;
  // a bun or a crest pushes the shoulders down; bad news lets the head hang
  const slump = mood === 'troubled' ? 3 : 0;
  const x0 = joint.x - N / 2;
  // a 32px chip on a plain monitor leaves out every third row from the second: these heights keep the eyes and the mouth
  const y0 = Math.max(joint.y - 22, Math.min(joint.y - 21, top - 2)) - slump;
  const b = new Bust();
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const c = grid.get(x0 + x, y0 + y);
      if (c) b.set(x, y, c);
    }
  }
  const head: HeadAnchor = { x: joint.x - x0 - 17, y: joint.y - y0 - 20 };
  drawBehind(b, look);
  drawProp(b, look, head);
  if (mood === 'troubled') drawSweat(b, head.x + 29, head.y + 4);
  if (mood === 'angry') drawAngerMark(b, head.x + 29, head.y + 3);
  return frame(b, backdrop(look));
}

function frame(b: Bust, bg: { upper: string; lower: string; rim: string }): PhonePortraitArt {
  const cells = b.col.slice();
  const n = b.size;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const i = y * n + x;
      if (isCorner(x, y, n)) cells[i] = null;
      else if (cells[i] === null) {
        const edge = x === 0 || y === 0 || x === n - 1 || y === n - 1 || isCorner(x - 1, y, n) || isCorner(x + 1, y, n);
        cells[i] = edge ? bg.rim : y < n * 0.56 ? bg.upper : bg.lower;
      }
    }
  }
  limitColors(cells, PHONE_PORTRAIT_COLOR_LIMIT);
  return { size: n, cells, paths: toPaths(cells, n) };
}


// ----------------------------------------------------------------------------
// Players: the match sprite itself
// ----------------------------------------------------------------------------

/** Each mood is one of the faces the player already pulls on the pitch. */
const PLAYER_MOOD_FACE: Readonly<Record<PhoneMood, Pick<SdPose, 'faceMood' | 'mood'>>> = {
  neutral: { faceMood: 'confident' },
  hopeful: { faceMood: 'joy', mood: 'normal' },
  pleased: { faceMood: 'joy' },
  troubled: { faceMood: 'dejected' },
  stern: { faceMood: 'determined' },
  angry: { faceMood: 'shout' },
};

/**
 * Head and shoulders of the frame this player stands in on the pitch, pixel for pixel: same hair, skin, beard,
 * face and kit (keepers in the keeper's kit, the captain with his armband). Only the crop and the mood marks are added.
 */
function bakePlayerBust(params: {
  channel: PhoneChannelId;
  player: PhonePortraitPlayer;
  accent: string;
  mood: PhoneMood;
}): PhonePortraitArt {
  const { channel, player, accent, mood } = params;
  const spec = resolveSdCharacterSpec({
    appearance: player.appearance,
    kitPrimary: accent,
    kitSecondary: player.kitSecondary,
    isGk: player.isGk,
    playerId: player.id,
    isCaptain: channel === 'captain',
  });
  const pose = poseForFrameView(PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 0);
  const drawn = renderHeroFrame(spec, { ...pose, ...PLAYER_MOOD_FACE[mood] });
  const grid = heroFrameGrid(drawn);
  const n = N;
  const neck = Math.round(drawn.anchors.neck.y * HERO_ART_SCALE);
  let top = neck;
  let left = HERO_CELL;
  let right = 0;
  for (let y = 0; y < neck; y += 1) {
    for (let x = 0; x < HERO_CELL; x += 1) {
      if (!grid.get(x, y)) continue;
      top = Math.min(top, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  const slump = mood === 'troubled' ? 2 : 0;
  // tall hair pushes the shoulders down, a shaved head lets more of the shirt in
  const neckRow = Math.max(35, Math.min(40, neck - top + 3)) + slump;
  const x0 = Math.round((left + right + 1) / 2) - n / 2;
  const y0 = neck - neckRow;
  const b = new Bust();
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const c = grid.get(x0 + x, y0 + y);
      if (c) b.set(x, y, c);
    }
  }
  if (mood === 'troubled') drawSweat(b, 39, 8);
  if (mood === 'angry') drawAngerMark(b, 38, 4);
  return frame(b, backdrop({ channel, accent, style: STYLES[channel] }));
}

function drawSweat(b: Bust, x: number, y: number): void {
  b.stamp(x, y, ['...K...', '..KxK..', '..KxK..', '.KxxtK.', '.KxxtK.', 'KxxttTK', 'KxtttTK', '.KtTTK.', '..KKK..'], { K: INK, x: '#d6f1ff', t: '#7cc6f0', T: '#3f97d2' });
}

function drawAngerMark(b: Bust, x: number, y: number): void {
  b.stamp(x, y, ['..R.r..', '..R.r..', 'RRR.rrr', '.......', 'rrr.RRR', '..r.R..', '..r.R..'], { R: '#ef4444', r: '#f87171' });
}

const CACHE = new Map<string, PhonePortraitArt>();

/** Baked once per look and mood (oldest entry leaves first), so a list of texts costs a few map reads. */
export function getPhonePortraitArt(input: PhonePortraitInput): PhonePortraitArt {
  const mood = resolvePhonePortraitMood(input.mood);
  const channel = resolvePhonePortraitChannel(input.channel);
  if (channel === 'player' || channel === 'captain' || (channel === 'former_player' && input.player)) {
    const accent = normalizeHex(input.accentColor, STYLES[channel].accent);
    const player = input.player ?? {
      id: input.seed,
      isGk: false,
      appearance: PLAYER_LOOKS[hashSeed(input.seed) % PLAYER_LOOKS.length],
      kitSecondary: luminance(accent) > 165 ? '#273349' : '#f1f5f9',
    };
    const a = player.appearance;
    const look = `${a.height}${a.skin},${a.hairStyle},${a.hairColor},${a.eyeStyle},${a.beardStyle ?? 'none'}`;
    const key = `${channel}|${player.id}|${look}|${player.isGk ? 'gk' : ''}|${accent}|${player.kitSecondary}|${mood}`;
    return cached(key, () => bakePlayerBust({ channel, player, accent, mood }));
  }
  const look = resolveLook(input);
  return cached(`${look.channel}|${look.castKey}|${look.accent}|${mood}`, () => bake(look, mood));
}

function cached(key: string, make: () => PhonePortraitArt): PhonePortraitArt {
  const hit = CACHE.get(key);
  if (hit) return hit;
  const art = make();
  if (CACHE.size >= PHONE_PORTRAIT_CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest !== undefined) CACHE.delete(oldest);
  }
  CACHE.set(key, art);
  return art;
}

export function phonePortraitCacheSize(): number {
  return CACHE.size;
}
