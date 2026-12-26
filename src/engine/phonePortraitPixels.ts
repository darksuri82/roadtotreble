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
  mixManagerHex,
  scaleManagerHex,
  type ManagerRigSource,
} from './clubhouseManagerRig';
import { PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from './pitchPixelSprites';
import { HERO_ART_SCALE, HERO_CELL, heroFrameGrid, renderHeroFrame } from './pitchHeroSpriteRig';
import type { SdPose } from './pitchSdSpriteRig';

// ============================================================================
// v12.91 sender portraits for the manager's phone
// ----------------------------------------------------------------------------
// The 64x64 clubhouse manager rig bakes the bust; this file crops a 32x32
// window, wipes the rig's own face and redraws it from six mood maps, then adds
// the prop that tells the job (glasses, tie, phone, scarf, whistle, armband,
// headset). Everything is whole pixels, light from the upper left, one 1px
// #141016 contour. Players are not redrawn here: their portrait is a crop of the
// very frame they stand in on the match pitch (see bakePlayerBust).
// ============================================================================

export const PHONE_PORTRAIT_CELL = 32;
export const PHONE_PORTRAIT_COLOR_LIMIT = 36;
/** the match art carries a few more shades of skin, hair and cloth: none of them is merged */
export const PHONE_PORTRAIT_PLAYER_COLOR_LIMIT = 72;
export const PHONE_PORTRAIT_CACHE_MAX = 64;

const CROP_X = 16;
const CROP_Y = 3;
const N = PHONE_PORTRAIT_CELL;
/** v15.2 players: the same head and shoulders, one and a half times as many pixels a side */
export const PHONE_PORTRAIT_PLAYER_CELL = PHONE_PORTRAIT_CELL * HERO_ART_SCALE;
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
  | 'glasses'
  | 'tie'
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
    prop: 'glasses',
    cloth: '#262a36',
    accent: '#8a2f2a',
    bg: '#4b3423',
  },
  sponsor: {
    casts: [{ gender: 'male', skin: 2, hairStyle: 'fluffy', hairColor: 'light_brown', outfit: 'classic_suit' }],
    prop: 'tie',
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
      { gender: 'female', skin: 2, hairStyle: 'updo_bun', hairColor: 'ginger', outfit: 'female_trench' },
      { gender: 'male', skin: 2, hairStyle: 'bald', hairColor: 'dark_brown', outfit: 'navy_coat' },
      { gender: 'female', skin: 4, hairStyle: 'bob', hairColor: 'dark_brown', outfit: 'female_trench' },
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

/** The darkest tone takes one step of light, or closed eyes and mouth lines sink into it at 32px. */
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
    topAccent: teamWear ? trim : accent,
    innerMain: style.inner ?? '#eef2f7',
    bottomMain: '#1e2430',
    shoeMain: '#1b1d24',
  };
}

// ----------------------------------------------------------------------------
// Face palette and mood maps
// ----------------------------------------------------------------------------

interface FaceInk {
  readonly skinBase: string;
  readonly skinSh: string;
  readonly skinHi: string;
  readonly skinDeep: string;
  readonly letters: Readonly<Record<string, string>>;
  /** everything the rig may have put on the face, so it can be wiped */
  readonly rigFace: ReadonlySet<string>;
  readonly rigSkin: ReadonlySet<string>;
}

/** The first ten colours repeat the rig's own face formulas: they locate its default face for the wipe. */
function faceInk({ cast, skin, hair }: Pick<Look, 'cast' | 'skin' | 'hair'>): FaceInk {
  const female = cast.gender === 'female';
  const deep = mixManagerHex(skin.shadow, '#4a1a2c', 0.38);
  const darkHair = luminance(hair.base) < 90;
  const brow = darkHair
    ? mixManagerHex(hair.shadow, '#140c24', 0.35)
    : mixManagerHex(hair.shadow, '#2a1a14', 0.45);
  const rigBrow = female ? mixManagerHex(brow, skin.shadow, 0.25) : brow;
  const lash = female ? '#1e1220' : '#221a20';
  const lashSoft = mixManagerHex(lash, skin.shadow, 0.45);
  const sclera = female ? '#fbf7fb' : '#e6e1ea';
  const pupil = '#160f18';
  const iris = darkHair ? '#3a2422' : mixManagerHex(hair.shadow, '#4e2c22', 0.62);
  const irisHi = mixManagerHex(iris, female ? '#e8a274' : '#c89a70', female ? 0.46 : 0.32);
  const glint = female ? '#ffffff' : '#f1f4f8';
  const blush = mixManagerHex(skin.blush, skin.base, 0.3);
  const lip = female ? mixManagerHex('#c8485f', skin.shadow, 0.22) : mixManagerHex(skin.shadow, '#7a3a38', 0.45);
  const line = mixManagerHex(deep, '#2a0e18', cast.skin >= 5 ? 0.72 : 0.55);
  return {
    skinBase: skin.base,
    skinSh: skin.shadow,
    skinHi: skin.highlight,
    skinDeep: deep,
    letters: {
      B: brow,
      L: lash,
      l: cast.skin >= 5 ? skin.highlight : lashSoft,
      w: '#fbf9fc',
      P: pupil,
      C: '#ffffff',
      I: iris,
      N: skin.shadow,
      n: deep,
      M: line,
      m: lip,
      T: '#fbf9fc',
      O: '#5a1c2c',
      K: blush,
      R: mixManagerHex(skin.base, '#d21f2b', cast.skin >= 5 ? 0.42 : 0.5),
    },
    rigFace: new Set([rigBrow, lash, lashSoft, sclera, pupil, iris, irisHi, glint, blush, lip]),
    rigSkin: new Set([skin.base, skin.shadow, skin.highlight, deep]),
  };
}

/**
 * Head-local rows 5..17 of the 20px skull. B brow, L lid, l lower lid, w white, P pupil, C glint, I iris,
 * N / n skin shade / deep, M mouth line, m lip, T teeth, O open mouth, K blush, R flush. Hair in front of
 * the face stays in front, except over a brow that would still show on it (see drawFace).
 */
const FACE_TOP = 5;

const MALE_FACES: Readonly<Record<PhoneMood, readonly string[]>> = {
  neutral: [
    '....................',
    '....................',
    '....................',
    '....BBBB....BBBB....',
    '....................',
    '...LLLLL....LLLLL...',
    '....wPIw....wIPw....',
    '....wPIw....wIPw....',
    '..........N.........',
    '.........nn.........',
    '....................',
    '.......MMMMMM.......',
    '.........NN.........',
  ],
  hopeful: [
    '....................',
    '.....BBBB..BBBB.....',
    '....B..........B....',
    '....................',
    '....LLLL....LLLL....',
    '...LwCPP....CPPwL...',
    '....wPPP....PPPw....',
    '....wPII....PIIw....',
    '..KK......N.....KK..',
    '..KK.....nn.....KK..',
    '.....M........M.....',
    '......MMMMMMMM......',
    '.........mm.........',
  ],
  pleased: [
    '....................',
    '....BBBB....BBBB....',
    '...B............B...',
    '....................',
    '....................',
    '....LLLL....LLLL....',
    '...LL..LL..LL..LL...',
    '...L....L..L....L...',
    '..KKK.....N....KKK..',
    '..KKK....nn....KKK..',
    '.....MMMMMMMMMM.....',
    '.....MTTTTTTTTM.....',
    '......MOOOOOOM......',
  ],
  troubled: [
    '....................',
    '.......BB..BB.......',
    '.....BBB....BBB.....',
    '...BB..........BB...',
    '....................',
    '...LLLLL....LLLLL...',
    '....wwPP....PPww....',
    '....llPP....PPll....',
    '..........N.........',
    '.........nn.........',
    '....................',
    '........MMMM........',
    '.......M....M.......',
  ],
  stern: [
    '....................',
    '....................',
    '...BB..........BB...',
    '...BBBBB....BBBBB...',
    '......BBB..BBB......',
    '...LLLLLLnnLLLLLL...',
    '....wwPP....PPww....',
    '....llll....llll....',
    '..........N.........',
    '.........nn.........',
    '....................',
    '.....MMMMMMMMMM.....',
    '.......nnnnnn.......',
  ],
  angry: [
    '....................',
    '..BBB..........BBB..',
    '..BBBBB......BBBBB..',
    '....BBBBB..BBBBB....',
    '......BBBnnBBB......',
    '....LwwwL..LwwwL....',
    '....LwPPL..LPPwL....',
    '..RR.LLL....LLL.RR..',
    '..RRR.....N....RRR..',
    '..RRR....nn....RRR..',
    '....MMMMMMMMMMMM....',
    '....MTTMTTTTMTTM....',
    '.....MMMMMMMMMM.....',
  ],
};

const FEMALE_FACES: Readonly<Record<PhoneMood, readonly string[]>> = {
  neutral: [
    '....................',
    '....................',
    '....BBBB....BBBB....',
    '....................',
    '...LLLLL....LLLLL...',
    '...LwPIw....wIPwL...',
    '....wPPw....wPPw....',
    '....wPIw....wIPw....',
    '....................',
    '..........N.........',
    '....................',
    '........mmmm........',
    '....................',
  ],
  hopeful: [
    '.....BBBB..BBBB.....',
    '....B..........B....',
    '....................',
    '....LLLL....LLLL....',
    '..LLwCPP....CPPwLL..',
    '...LwPPP....PPPwL...',
    '....wPII....PIIw....',
    '....................',
    '..KKK..........KKK..',
    '..KKK.....N....KKK..',
    '......m......m......',
    '.......mmmmmm.......',
    '....................',
  ],
  pleased: [
    '....BBBB....BBBB....',
    '...B............B...',
    '....................',
    '....................',
    '....................',
    '....LLLL....LLLL....',
    '..LLL..LL..LL..LLL..',
    '...L....L..L....L...',
    '..KKK..........KKK..',
    '..KKK.....N....KKK..',
    '......mmmmmmmm......',
    '......mTTTTTTm......',
    '.......mOOOOm.......',
  ],
  troubled: [
    '.......BB..BB.......',
    '.....BBB....BBB.....',
    '...BB..........BB...',
    '....................',
    '....................',
    '..LLLLLL....LLLLLL..',
    '....wwPP....PPww....',
    '....llPP....PPll....',
    '....................',
    '..........N.........',
    '....................',
    '........mmmm........',
    '.......m....m.......',
  ],
  stern: [
    '....................',
    '...BB..........BB...',
    '...BBBBB....BBBBB...',
    '......BBB..BBB......',
    '..LLLLLLLnnLLLLLLL..',
    '....wwPP....PPww....',
    '....wwPP....PPww....',
    '....llll....llll....',
    '....................',
    '..........N.........',
    '....................',
    '......mmmmmmmm......',
    '........nnnn........',
  ],
  angry: [
    '..BBB..........BBB..',
    '..BBBBB......BBBBB..',
    '....BBBBB..BBBBB....',
    '......BBBnnBBB......',
    '...LLwwwL..LwwwLL...',
    '....LwPPL..LPPwL....',
    '....LwPPL..LPPwL....',
    '..RR.LLL....LLL.RR..',
    '..RRR..........RRR..',
    '..RRR.....N....RRR..',
    '.....MMMMMMMMMM.....',
    '.....MTTMTTMTTM.....',
    '......MMMMMMMM......',
  ],
};

// ----------------------------------------------------------------------------
// Canvas
// ----------------------------------------------------------------------------

class Bust {
  public readonly size: number;
  public readonly col: (string | null)[];

  public constructor(size: number = N) {
    this.size = size;
    this.col = Array.from({ length: size * size }, () => null);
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

interface HeadAnchor {
  readonly x: number;
  readonly y: number;
}

/** Skull interior per head-local row (rows 5..18), the widest of the two jaws the rig draws. */
const JAW: Readonly<Record<number, readonly [number, number]>> = {
  12: [1, 18],
  13: [1, 18],
  14: [2, 17],
  15: [2, 17],
  16: [3, 16],
  17: [4, 15],
  18: [6, 13],
};

function drawFace(b: Bust, look: Look, mood: PhoneMood, ink: FaceInk, head: HeadAnchor): void {
  const { cast, hair } = look;
  const isFace = new Uint8Array(N * N);
  const at = (lx: number, ly: number) => (head.y + ly) * N + head.x + lx;
  for (let ly = FACE_TOP; ly <= 18; ly += 1) {
    const [x0, x1] = JAW[ly] ?? [0, 19];
    for (let lx = x0; lx <= x1; lx += 1) {
      const c = b.get(head.x + lx, head.y + ly);
      if (!c) continue;
      const wasFace = ink.rigFace.has(c);
      if (!wasFace && !ink.rigSkin.has(c)) continue;
      isFace[at(lx, ly)] = 1;
      // the rig's nose, mouth corners and eye art go; its jaw and fringe shading stays
      const inner = lx >= 3 && lx <= 15 && ly >= 8 && ly <= 17;
      if (wasFace || (inner && ly >= 11)) b.set(head.x + lx, head.y + ly, ink.skinBase);
    }
  }
  // skin right under the fringe keeps the hair's one-row shadow
  for (let ly = FACE_TOP + 1; ly <= 12; ly += 1) {
    for (let lx = 1; lx <= 18; lx += 1) {
      if (isFace[at(lx, ly)] && !isFace[at(lx, ly - 1)]) b.set(head.x + lx, head.y + ly, ink.skinSh);
    }
  }
  if (cast.beard && cast.beard !== 'none') drawBeard(b, cast.beard, ink, hair, head, isFace);

  if (look.style.prop === 'glasses') {
    // under the lids and brows, so a frame never hides the mood
    for (let r = 0; r < GLASSES.length; r += 1) {
      for (let lx = 0; lx < 20; lx += 1) {
        if (GLASSES[r][lx] === 'G' && isFace[at(lx, 9 + r)]) b.set(head.x + lx, head.y + 9 + r, GLASSES_RIM);
      }
    }
  }

  const rows = (cast.gender === 'female' ? FEMALE_FACES : MALE_FACES)[mood];
  const browOverHair = luminance(hair.base) > 70;
  for (let r = 0; r < rows.length; r += 1) {
    for (let lx = 0; lx < rows[r].length; lx += 1) {
      const letter = rows[r][lx];
      const c = ink.letters[letter];
      if (!c) continue;
      const ly = FACE_TOP + r;
      if (!isFace[at(lx, ly)] && !(letter === 'B' && browOverHair && cast.hairStyle !== 'cap')) continue;
      b.set(head.x + lx, head.y + ly, c);
    }
  }
  if (cast.skin >= 5) {
    // a dark lid on dark skin needs a lit edge under it to survive at 32px
    for (let ly = 9; ly <= 12; ly += 1) {
      for (let lx = 3; lx <= 16; lx += 1) {
        const x = head.x + lx;
        const y = head.y + ly;
        if (b.get(x, y) === ink.letters.L && b.get(x, y + 1) === ink.skinBase) b.set(x, y + 1, ink.skinHi);
      }
    }
  }
}

/** Head-local rows 9..13. */
const GLASSES: readonly string[] = [
  '...GGGGG....GGGGG...',
  '..G.....G..G.....G..',
  'GGG.....GGGG.....GGG',
  '..G.....G..G.....G..',
  '...GGGGG....GGGGG...',
];
const GLASSES_RIM = '#a8792c';

function drawBeard(
  b: Bust,
  beard: PlayerBeardStyleId,
  ink: FaceInk,
  hair: { readonly base: string; readonly shadow: string },
  head: HeadAnchor,
  isFace: Uint8Array,
): void {
  const tone =
    beard === 'stubble' ? mixManagerHex(ink.skinSh, hair.base, 0.34) : mixManagerHex(hair.base, ink.skinSh, 0.18);
  for (let ly = 11; ly <= 18; ly += 1) {
    const [x0, x1] = JAW[ly] ?? [0, 19];
    for (let lx = x0; lx <= x1; lx += 1) {
      if (!isFace[(head.y + ly) * N + head.x + lx]) continue;
      const rim = Math.min(lx - x0, x1 - lx);
      const chin = ly >= 17;
      const moustache = ly === 14 && lx >= 6 && lx <= 13 && lx !== 9 && lx !== 10;
      let on = false;
      if (beard === 'goatee') on = (chin && lx >= 7 && lx <= 12) || (ly >= 15 && ly <= 16 && (lx === 6 || lx === 13)) || moustache;
      else on = (ly >= 12 && rim <= (ly >= 15 ? 2 : 1)) || chin || (beard === 'full_beard' && moustache);
      if (on) b.set(head.x + lx, head.y + ly, tone);
    }
  }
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

function drawProp(b: Bust, look: Look, ink: FaceInk, head: HeadAnchor): void {
  const { style, accent, trim } = look;
  const acc = tones(smallPartColor(accent));
  const trimTone = tones(trim);
  const cloth = tones(style.cloth);
  switch (style.prop) {
    case 'glasses': {
      // the frame is drawn with the face; here only the folded white handkerchief
      b.stamp(20, 26, ['.W.W', 'WWWW', 'wwww'], { W: '#f8fafc', w: '#8b97aa' });
      break;
    }
    case 'tie': {
      b.stamp(
        11,
        24,
        [
          'cWWAaakWWc',
          'cWWkaakWWc',
          'cwWWkkWWwc',
          '.cWWAaWWc.',
          '.cWAaakWc.',
          '.cWGGGgWc.',
          '.cwAaakwc.',
          '..cAaakc..',
        ],
        { c: cloth.hi, W: '#f4f7fb', w: '#aab6c8', A: acc.hi, a: acc.base, k: acc.sh, G: '#f8e7b0', g: '#b98d2e' },
      );
      // the offer in his hand
      b.stamp(
        1,
        22,
        ['KKKKKKKK.', 'KWWWWWWWK', 'KWAAAAWWK', 'KWWWWWWWK', 'KWllllWWK', 'KWWWWNHHBK', 'KWllNHHBNK', 'KWWWWNHBNK', 'KWllllNNNK', 'KWWWWWWWK'],
        { K: INK, W: '#f4f7fb', l: '#aab6c8', A: acc.base, H: ink.skinHi, B: ink.skinBase, N: ink.skinSh },
      );
      break;
    }
    case 'phone_call': {
      const p = { K: INK, D: '#2f3643', S: '#8fb4d9', H: ink.skinHi, B: ink.skinBase, N: ink.skinSh, J: cloth.hi, j: cloth.base };
      b.stamp(
        head.x + 17,
        head.y + 7,
        [
          '.KKK....',
          '.KSDK...',
          '.KSDKKK.',
          '.KSDHBNK',
          '.KSDHBNK',
          '.KSDNNNK',
          '.KSDHBNK',
          '.KSDNNNK',
          '.KKKHBNK',
          '...KJjjK',
          '...KJjjK',
          '..KJjjjK',
          '..KJjjK.',
          '..KJjjK.',
        ],
        p,
      );
      break;
    }
    case 'scarf': {
      const s = { A: acc.base, a: acc.sh, W: trimTone.base, w: mixManagerHex(trimTone.base, '#141a2c', 0.24), K: INK };
      b.stamp(
        9,
        head.y + 19,
        [
          '.KAAWWWAAAWWK.',
          'KAAAWWWAAAWWWK',
          'KAAaWWwAAaWWwK',
          '.KaawwwaaawwK.',
          '..KKKKKAAAAK..',
          '......KWWWwK..',
          '......KAAAaK..',
          '......KAAAaK..',
          '......KWWWwK..',
        ],
        s,
      );
      break;
    }
    case 'whistle': {
      // the peak reaches past the temples, so the cap still reads as a cap in outline
      if (look.cast.hairStyle === 'cap') {
        const peak = { K: INK, H: acc.hi, D: acc.sh };
        b.stamp(head.x - 3, head.y + 4, ['KHH', 'KDD', '.KK'], peak);
        b.stamp(head.x + 20, head.y + 4, ['HDK', 'DDK', 'KK.'], peak);
      }
      b.stamp(
        11,
        24,
        ['C........C', '.C......C.', '..C....C..', '..KKKKKKK.', '.KSSSSSSSK', '.KSKKSsKK.', '.KSSSSsK..', '..KKKKK...'],
        { C: '#f6c945', K: INK, S: '#e8edf4', s: '#9aa6b8' },
      );
      break;
    }
    case 'headset': {
      drawHeadband(b, head, acc);
      const h = { K: INK, S: '#e3e9f2', s: '#97a3b6', A: acc.base, a: acc.sh, D: '#2a2f3b' };
      b.stamp(head.x - 3, head.y + 8, ['.KKK', 'KSSK', 'KAaK', 'KAaK', 'KAaK', 'KSsK', '.KKK'], h);
      b.stamp(head.x + 19, head.y + 8, ['KKK.', 'KSsK', 'KAaK', 'KAaK', 'KAaK', 'KssK', 'KKK.'], h);
      // the boom runs over the cheek and stops short of the mouth
      b.stamp(head.x + 1, head.y + 13, ['DD...', '..DKK', '...KK'], h);
      drawPass(b, acc.base);
      break;
    }
    case 'press_pass':
      drawPass(b, acc.base);
      break;
    default:
      break;
  }
}

/** Two pixels of band along the top contour of whatever hair is there. */
function drawHeadband(b: Bust, head: HeadAnchor, tone: { readonly hi: string; readonly base: string }): void {
  for (let lx = -1; lx <= 20; lx += 1) {
    const x = head.x + lx;
    let top = 0;
    while (top < 20 && b.get(x, top) === null) top += 1;
    if (top >= head.y + 8) continue;
    b.set(x, top, INK);
    b.set(x, top + 1, tone.hi);
    b.set(x, top + 2, tone.base);
  }
}

/** Lanyard and a white card on the chest. */
function drawPass(b: Bust, cord: string): void {
  b.stamp(
    12,
    24,
    ['A......A', '.A....A.', '.KKKKKK.', '.KAAAAK.', '.KDDWWK.', '.KDDWWK.', '.KWWWWK.', '.KKKKKK.'],
    { A: cord, K: INK, W: '#eef2f7', D: '#6b7688' },
  );
}

/** Props that stand behind the bust: painted only where nothing is drawn yet. */
function drawBehind(b: Bust, look: Look): void {
  if (look.style.prop !== 'glasses') return;
  // the chairman's high-backed chair
  const c = { K: INK, H: '#a9563c', C: '#84402d', D: '#5f2b20' };
  const wide = (left: string, right: string) => left + 'C'.repeat(30 - left.length - right.length) + right;
  const rows = ['K'.repeat(22).padStart(26, '.'), `${'KH'.padStart(5, '.')}${'H'.repeat(20)}CCK`, wide('..KH', 'CDK')];
  for (let i = 0; i < 26; i += 1) rows.push(i % 6 === 3 ? wide('.KHHD', 'DCDK') : wide('.KHH', 'CDK'));
  const under = b.col.slice();
  b.stamp(1, 4, rows, c);
  for (let i = 0; i < under.length; i += 1) if (under[i] !== null) b.col[i] = under[i];
}

function drawSweat(b: Bust, x: number, y: number): void {
  b.stamp(x, y, ['..K..', '.KxK.', '.KxK.', 'KxxtK', 'KxttK', '.KKK.'], { K: INK, x: '#bfe8ff', t: '#4aa8e0' });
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

function bake(look: Look, mood: PhoneMood): PhonePortraitArt {
  const slump = mood === 'troubled';
  const grid = bakeManagerPortraitGrid({
    source: rigSource(look),
    expression: slump ? 'dejected' : 'default',
    armPose: 'walk',
    accent: 'none',
  });
  const b = new Bust();
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const c = grid.get(CROP_X + x, CROP_Y + y);
      if (c) b.set(x, y, c);
    }
  }
  const head: HeadAnchor = { x: 6, y: (look.cast.gender === 'female' ? 5 : 4) + (slump ? 1 : 0) };
  const ink = faceInk(look);
  drawFace(b, look, mood, ink, head);
  drawBehind(b, look);
  drawProp(b, look, ink, head);
  if (slump) drawSweat(b, head.x + 16, head.y + 4);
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
  limitColors(cells, n > N ? PHONE_PORTRAIT_PLAYER_COLOR_LIMIT : PHONE_PORTRAIT_COLOR_LIMIT);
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
  const n = PHONE_PORTRAIT_PLAYER_CELL;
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
  const b = new Bust(n);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const c = grid.get(x0 + x, y0 + y);
      if (c) b.set(x, y, c);
    }
  }
  if (mood === 'troubled') drawPlayerSweat(b, 39, 8);
  if (mood === 'angry') drawPlayerAngerMark(b, 38, 4);
  return frame(b, backdrop({ channel, accent, style: STYLES[channel] }));
}

function drawPlayerSweat(b: Bust, x: number, y: number): void {
  b.stamp(x, y, ['...K...', '..KxK..', '..KxK..', '.KxxtK.', '.KxxtK.', 'KxxttTK', 'KxtttTK', '.KtTTK.', '..KKK..'], { K: INK, x: '#d6f1ff', t: '#7cc6f0', T: '#3f97d2' });
}

function drawPlayerAngerMark(b: Bust, x: number, y: number): void {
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
