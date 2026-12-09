import type {
  PlayerBeardStyleId,
  PlayerEyeStyleId,
  PlayerHairColorId,
  PlayerHairStyleId,
  PlayerSkinTone,
} from '../types/appearance';
import type { ManagerHairColorId, ManagerHairStyleId, ManagerSkinToneId } from '../types/game';
import {
  SD_ART_OUTLINE,
  SD_EYE_COLORS,
  SD_HAIR_RAMPS,
  SD_IRIS_TONES,
  SD_SKIN_RAMPS,
  mixSdArtHex,
  resolveSdBlushTone,
  resolveSdBrowTone,
  resolveSdLipTone,
  type SdArtRamp,
} from './sdArtDna';

// ============================================================================
// v12.38.0 — Shared 16-bit SD chibi painter
// ----------------------------------------------------------------------------
// One hand-authored head (V-line skull, jewel eyes, 4 beards, clustered hair) and
// one manager figure used by every non-pitch character renderer: clubhouse NPCs,
// drills, tunnel, injured bed, dialogue portraits (clubhouseCharacterSprites),
// the manager avatar (PixelManagerAvatar) and the academy portrait
// (PixelYouthPortraitSvg). Painting goes through a tiny `SdPaintTarget`
// interface so PixelGrid and plain SVG pixel buffers share the exact same art.
//
// Head box: 16 x 14 (cols 0..15, rows 0..13), crown on row 0, chin on row 13.
// Hair / beard patterns are authored in a 20-wide frame whose col 0 = head col -2
// and row 0 = head row -3, so every style lines up against the same skull.
// ============================================================================

export const SD_HEAD_BOX_W = 16;
export const SD_HEAD_BOX_H = 14;

export type SdView = 'front' | 'side' | 'back';

/** Anything that can take and report single pixels (PixelGrid, SdPixelBuffer). */
export interface SdPaintTarget {
  set(x: number, y: number, color: string): void;
  get(x: number, y: number): string | null;
}

/** Minimal pixel buffer with the same auto-outline rule as PixelGrid, for SVG renderers. */
export class SdPixelBuffer implements SdPaintTarget {
  readonly w: number;
  readonly h: number;
  private readonly cells: (string | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = Array.from<string | null>({ length: w * h }).fill(null);
  }

  set(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.cells[iy * this.w + ix] = color;
  }

  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.cells[y * this.w + x];
  }

  clear(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.cells[y * this.w + x] = null;
  }

  /** 4-connected 1px outline around every filled pixel (same rule as PixelGrid). */
  outline(color = SD_ART_OUTLINE): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.cells[y * this.w + x] !== null) continue;
        if (
          this.get(x - 1, y) !== null ||
          this.get(x + 1, y) !== null ||
          this.get(x, y - 1) !== null ||
          this.get(x, y + 1) !== null
        ) {
          add.push(y * this.w + x);
        }
      }
    }
    for (const i of add) this.cells[i] = color;
  }

  /** Horizontal run-length rows, the format every 1px SVG renderer in the game uses. */
  toRuns(): { x: number; y: number; w: number; fill: string }[] {
    const runs: { x: number; y: number; w: number; fill: string }[] = [];
    for (let y = 0; y < this.h; y += 1) {
      let x = 0;
      while (x < this.w) {
        const col = this.cells[y * this.w + x];
        if (!col) {
          x += 1;
          continue;
        }
        let w = 1;
        while (x + w < this.w && this.cells[y * this.w + x + w] === col) w += 1;
        runs.push({ x, y, w, fill: col });
        x += w;
      }
    }
    return runs;
  }
}

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

export interface SdHeadPalette {
  readonly skin: SdArtRamp;
  readonly hair: SdArtRamp & { readonly tip?: string };
  readonly iris: string;
  readonly gleam: string;
  readonly brow: string;
  readonly lip: string;
  readonly blush: string;
}

export function buildSdHeadPalette(
  skin: SdArtRamp,
  hair: SdArtRamp & { readonly tip?: string },
  iris: { readonly iris: string; readonly gleam: string },
): SdHeadPalette {
  return {
    skin,
    hair,
    iris: iris.iris,
    gleam: iris.gleam,
    brow: resolveSdBrowTone(hair),
    lip: resolveSdLipTone(skin),
    blush: resolveSdBlushTone(skin),
  };
}

export function sdPlayerHeadPalette(skin: PlayerSkinTone, hairColor: PlayerHairColorId): SdHeadPalette {
  return buildSdHeadPalette(
    SD_SKIN_RAMPS[skin] ?? SD_SKIN_RAMPS[2],
    SD_HAIR_RAMPS[hairColor] ?? SD_HAIR_RAMPS.black,
    SD_IRIS_TONES[hairColor] ?? SD_IRIS_TONES.black,
  );
}

/** Manager skin choices sit on the shared warm SD skin ramps. */
export const SD_MANAGER_SKIN_TONE: Readonly<Record<ManagerSkinToneId, PlayerSkinTone>> = {
  light: 1,
  peach: 2,
  warm: 3,
  tan: 4,
  deep: 5,
};

/** 4-tone ramp from a 3-tone swatch (deep = shade pushed towards the outline). */
export function sdRampFromTriad(hi: string, base: string, sh: string): SdArtRamp {
  return { hi, base, sh, deep: mixSdArtHex(sh, SD_ART_OUTLINE, 0.45) };
}

const MANAGER_HAIR_RAMPS: Readonly<Record<ManagerHairColorId, SdArtRamp>> = {
  brown: SD_HAIR_RAMPS.dark_brown,
  black: SD_HAIR_RAMPS.black,
  silver: { hi: '#ffffff', base: '#d5dce6', sh: '#8f9bb0', deep: '#5c667a' },
  blonde: SD_HAIR_RAMPS.blonde,
  auburn: { hi: '#c8664c', base: '#8b3a2b', sh: '#5c2217', deep: '#38130c' },
  crimson: sdRampFromTriad('#e11d48', '#9f1239', '#680b25'),
  navy: sdRampFromTriad('#4f7fe0', '#1e3a8a', '#122359'),
  ash_pink: sdRampFromTriad('#f5b8d4', '#d97ea8', '#9d4e74'),
  emerald: sdRampFromTriad('#2dd4bf', '#0f766e', '#084c47'),
};

const MANAGER_IRIS_KEY: Readonly<Record<ManagerHairColorId, PlayerHairColorId>> = {
  brown: 'dark_brown',
  black: 'black',
  silver: 'gray',
  blonde: 'blonde',
  auburn: 'ginger',
  crimson: 'dark_brown',
  navy: 'black',
  ash_pink: 'light_brown',
  emerald: 'dark_brown',
};

export function sdManagerHeadPalette(skinTone: ManagerSkinToneId, hairColor: ManagerHairColorId): SdHeadPalette {
  return buildSdHeadPalette(
    SD_SKIN_RAMPS[SD_MANAGER_SKIN_TONE[skinTone] ?? 2],
    MANAGER_HAIR_RAMPS[hairColor] ?? SD_HAIR_RAMPS.dark_brown,
    SD_IRIS_TONES[MANAGER_IRIS_KEY[hairColor] ?? 'black'],
  );
}

export function sdManagerHairRamp(hairColor: ManagerHairColorId): SdArtRamp {
  return MANAGER_HAIR_RAMPS[hairColor] ?? SD_HAIR_RAMPS.dark_brown;
}

// ---------------------------------------------------------------------------
// Skull, ears, eyes, mouth
// ---------------------------------------------------------------------------

/** Skull tone maps (head coords). b / h / s / d = skin base / hi / shade / deep. */
const SKULL: Readonly<Record<SdView, readonly string[]>> = {
  front: [
    '....bbbbbbbb....',
    '..bbbbbbbbbbbb..',
    '.bbbbbbbbbbbbbs.',
    '.bhbbbbbbbbbbbs.',
    '.bhbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bhbbbbbbbbbbss.',
    '..bhbbbbbbbbss..',
    '....bbbbbbbs....',
    '......sbbs......',
  ],
  side: [
    '....bbbbbbbb....',
    '..bbbbbbbbbbbb..',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbbbbbbbhb.',
    '.bbbbbbbbbbbbhb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbbbbbbbbbb',
    '.sbbbbbbbbbbhbb.',
    '..sbbbbbbbbbbbb.',
    '....ssbbbbbbbb..',
    '......ssbbbbs...',
  ],
  back: [
    '....bbbbbbbb....',
    '..bbbbbbbbbbbb..',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbbs.',
    '.bbbbbbbbbbbbss.',
    '..sbbbbbbbbbs...',
    '...ssbbbbbbss...',
    '.....ssssss.....',
  ],
};

/** [col, row, tones] ear stamps per view (front / back: both sides). */
const EARS: Readonly<Record<SdView, readonly (readonly [number, number, readonly string[]])[]>> = {
  front: [
    [0, 7, ['b', 's', 's']],
    [15, 7, ['s', 'd', 's']],
  ],
  side: [[6, 7, ['bs', 'ss', 'sb']]],
  back: [
    [0, 7, ['b', 's', 's']],
    [15, 7, ['s', 'd', 's']],
  ],
};

interface SdEyeStamp {
  readonly col: number;
  readonly row: number;
  readonly rows: readonly string[];
}

interface SdEyeArt {
  readonly left: SdEyeStamp;
  readonly right: SdEyeStamp;
  readonly side: SdEyeStamp;
  /** Brows drawn on open-forehead cuts (and always for `sharp`). */
  readonly browLeft: SdEyeStamp;
  readonly browRight: SdEyeStamp;
  readonly browSide: SdEyeStamp;
  readonly browAlways?: boolean;
  readonly blush?: boolean;
}

/**
 * 16-bit jewel eyes. L lash, W white, w soft white, P pupil, C catchlight (always
 * top-left of the pupil), I iris, G lower gleam, K lid crease (skin shade), B brow.
 */
export const SD_EYE_ART: Readonly<Record<PlayerEyeStyleId, SdEyeArt>> = {
  normal: {
    left: { col: 3, row: 6, rows: ['LLL', 'WCP', 'WPP', 'wIG'] },
    right: { col: 10, row: 6, rows: ['LLL', 'CPW', 'PPW', 'IGw'] },
    side: { col: 11, row: 6, rows: ['LLL', 'CPW', 'PPW', 'IGw'] },
    browLeft: { col: 3, row: 4, rows: ['BBB'] },
    browRight: { col: 10, row: 4, rows: ['BBB'] },
    browSide: { col: 11, row: 4, rows: ['BBB'] },
  },
  wide: {
    left: { col: 2, row: 5, rows: ['.LLL', 'LWCP', 'WWPP', 'WWPP', '.wIG'] },
    right: { col: 10, row: 5, rows: ['LLL.', 'CPWL', 'PPWW', 'PPWW', 'IGw.'] },
    side: { col: 11, row: 5, rows: ['LLL', 'CPW', 'PPW', 'PPW', 'IGw'] },
    browLeft: { col: 2, row: 3, rows: ['.BBB'] },
    browRight: { col: 10, row: 3, rows: ['BBB.'] },
    browSide: { col: 11, row: 3, rows: ['BBB'] },
  },
  gentle: {
    left: { col: 3, row: 6, rows: ['.LL', 'LCP', 'WPP', 'wIG'] },
    right: { col: 10, row: 6, rows: ['LL.', 'CPL', 'PPW', 'IGw'] },
    side: { col: 11, row: 6, rows: ['LL.', 'CPL', 'PPW', 'IGw'] },
    browLeft: { col: 3, row: 4, rows: ['.BB'] },
    browRight: { col: 10, row: 4, rows: ['BB.'] },
    browSide: { col: 11, row: 4, rows: ['BB.'] },
    blush: true,
  },
  sharp: {
    left: { col: 2, row: 6, rows: ['.LLL', 'LWCP', '.WPP', '..IG'] },
    right: { col: 10, row: 6, rows: ['LLL.', 'CPWL', 'PPW.', 'IG..'] },
    side: { col: 11, row: 6, rows: ['LLL', 'CPL', 'PPW', 'IG.'] },
    browLeft: { col: 2, row: 4, rows: ['BBB.'] },
    browRight: { col: 10, row: 4, rows: ['.BBB'] },
    browSide: { col: 11, row: 4, rows: ['BBB'] },
    browAlways: true,
  },
  narrow: {
    left: { col: 2, row: 6, rows: ['.LLL', 'WWCP', '.wIG'] },
    right: { col: 10, row: 6, rows: ['LLL.', 'CPWW', 'IGw.'] },
    side: { col: 11, row: 6, rows: ['LLL', 'CPW', 'IGw'] },
    browLeft: { col: 2, row: 4, rows: ['BBBB'] },
    browRight: { col: 10, row: 4, rows: ['BBBB'] },
    browSide: { col: 11, row: 4, rows: ['BBB'] },
  },
};

// ---------------------------------------------------------------------------
// Beards (pattern frame: col 0 = head col -2, row 0 = head row -3)
// ---------------------------------------------------------------------------

type SdBeardViews = Readonly<Record<SdView, readonly string[]>>;

/** z / Z = stubble tones; h b s d = hair ramp. */
const BEARD_ART: Readonly<Record<Exclude<PlayerBeardStyleId, 'none'>, SdBeardViews>> = {
  stubble: {
    front: [
      '', '', '', '', '', '', '', '', '', '', '',
      '...z............z...',
      '...z............z...',
      '...zZ...ZZ.Z...Zz...',
      '....zZZZZ..ZZZZz....',
      '.....zZZZZZZZZz.....',
      '........zzzz........',
    ],
    side: [
      '', '', '', '', '', '', '', '', '', '', '', '',
      '..........z.........',
      '..........zZ..ZZ....',
      '...........zZZZ.....',
      '.........zZZZZZz....',
      '..........zzzzz.....',
    ],
    back: [],
  },
  goatee: {
    front: [
      '', '', '', '', '', '', '', '', '', '', '', '', '',
      '........sbbs........',
      '........b..s........',
      '.......sbhbbs.......',
      '........sbbs........',
      '.........dd.........',
    ],
    side: [
      '', '', '', '', '', '', '', '', '', '', '', '', '',
      '..............sb....',
      '...............s....',
      '...........sbhb.....',
      '...........sbbs.....',
      '............dd......',
    ],
    back: [],
  },
  full_beard: {
    front: [
      '', '', '', '', '', '', '', '', '', '',
      '...s............s...',
      '...b............s...',
      '...bs..........ss...',
      '...hb..sbbbs...bs...',
      '....hbbb...bbbbs....',
      '.....bhbbbbbbbs.....',
      '.....sbbbbbbbbs.....',
      '.......sbbbbs.......',
      '........dssd........',
    ],
    side: [
      '', '', '', '', '', '', '', '', '',
      '..........s.........',
      '..........bs........',
      '..........bbs.......',
      '..........hbbs......',
      '..........bhbb.sbs..',
      '..........bbhbbb....',
      '.......sbbbbbbbb....',
      '.......sbbbbbbbs....',
      '.........sbbbbs.....',
      '...........dds......',
    ],
    back: [],
  },
};

// ---------------------------------------------------------------------------
// Hair (pattern frame: col 0 = head col -2, row 0 = head row -3)
// ---------------------------------------------------------------------------

export type SdHairArtKey =
  | PlayerHairStyleId
  | 'mgr_long_tied'
  | 'mgr_mohawk'
  | 'mgr_cap'
  | 'mgr_bob'
  | 'mgr_ponytail'
  | 'mgr_long_wave'
  | 'mgr_updo_bun'
  | 'mgr_pixie'
  | 'mgr_twintail'
  | 'mgr_half_up'
  | 'mgr_braid';

interface SdHairArt {
  readonly front: readonly string[];
  readonly side: readonly string[];
  readonly back: readonly string[];
  /** Front-view layer painted before the body (hair falling behind the shoulders). */
  readonly behind?: readonly string[];
  /** Side-view layer painted before the body (tails behind the neck). */
  readonly behindSide?: readonly string[];
  /** Hair hides the ears in front / back views. */
  readonly coverEar?: boolean;
  /** Short / swept cuts leave the forehead open, so brows are drawn. */
  readonly openForehead?: boolean;
  /** Pattern rows from this head row down swing with `sway` (back view) and trail (side view). */
  readonly swayRow?: number;
}

const HAIR_ART: Readonly<Record<SdHairArtKey, SdHairArt>> = {
  bald: {
    openForehead: true,
    front: [
      '', '', '',
      '......zzzz..........',
      '.....zz.............',
    ],
    side: ['', '', '', '.......zzzz.........', '......zz............'],
    back: ['', '', '', '......zzzz..........', '.....zz.............'],
  },
  short_neat: {
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhbbbbbs....',
      '...bbhhhbbbbdbbbs...',
      '..bbhhbbbbdbbbdbbs..',
      '..bbhbbbbdbbbdbbbs..',
      '..sbbbbbdbbbbdbbss..',
      '..sbbs.bbb.bbb.sbs..',
      '..sb............bs..',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhbbbbs.....',
      '....bhhhbbbbdbbs....',
      '...bbhbbbbbdbbbbs...',
      '..bbbbbbbbdbbbdbbs..',
      '..sbbbbbbdbbbdbbbs..',
      '..sbbbbbbbbbbbsbbs..',
      '..ssbbbbs.s.....s...',
      '..dsbbbs..s.........',
      '...dsbs.............',
      '...dss..............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbdbbs...',
      '..bbhbbbbdbbbbdbbs..',
      '..bbbbbdbbbbdbbbbs..',
      '..bbbbdbbbbdbbbbbs..',
      '..sbbbbbbdbbbbbdbs..',
      '...bbbbbbbbbbbbbs...',
      '...bdbbbdbbbbdbbs...',
      '...sbbbsbbbsbbbs....',
      '....ssbbsbbsbss.....',
      '.....ddsssssdd......',
    ],
  },
  afro: {
    coverEar: true,
    front: [
      '......cccccccc......',
      '...cccccccccccccc...',
      '..cccccccccccccccc..',
      '.cccccccccccccccccc.',
      '.cccccccccccccccccc.',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'ccccccsssssssscccccC',
      'cccccs........sccccC',
      'ccccs..........scccC',
      'Cccs............sCCC',
      'CCcs............sCC.',
      '.CCs............sC..',
      '..C..............C..',
    ],
    side: [
      '......cccccccc......',
      '...cccccccccccccc...',
      '..cccccccccccccccc..',
      '.cccccccccccccccccc.',
      '.cccccccccccccccccc.',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'ccccccccccccccssss..',
      'cccccccccccs........',
      'ccccccccccs.........',
      'CcccccccccC.........',
      'CCccccccCC..........',
      '.CCCccCCC...........',
      '...CCCC.............',
    ],
    back: [
      '......cccccccc......',
      '...cccccccccccccc...',
      '..cccccccccccccccc..',
      '.cccccccccccccccccc.',
      '.cccccccccccccccccc.',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'cccccccccccccccccccC',
      'CcccccccccccccccccCC',
      'CCccccccccccccccCCC.',
      '.CCCccccccccccCCC...',
      '...CCCCCCCCCCCC.....',
    ],
  },
  long_flow: {
    coverEar: true,
    swayRow: 8,
    behind: [
      '', '', '', '', '', '', '', '', '', '',
      '..sb............bs..',
      '..sb............bs..',
      '..sb............bs..',
      '..sbb..........bbs..',
      '..sbbs........sbbs..',
      '..sbbs........sbbs..',
      '...sbs........sbs...',
      '...ss..........ss...',
    ],
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbdbbs...',
      '..bbhhbbbbbdbbbbbs..',
      '..bbhbbbbbdbbbbbbs..',
      '..bbbbbbbdbb.bbbbs..',
      '..bbbbbbd....bdbbs..',
      '..bbbdb.......dbbs..',
      '..hbbd.........bbs..',
      '..hbs...........bs..',
      '..bbs...........bs..',
      '..bs............sb..',
      '..bs............sb..',
      '..ss............ss..',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbdbs....',
      '...bbhbbbbbbdbbbs...',
      '..bbbbbbbbbdbbbbbs..',
      '..bbbbbbbbdbbbbbbs..',
      '..bbbbbbbbbbbbsbbs..',
      '..bbhbbbbs...s......',
      '..bhbbbbs...........',
      '..bhbbbs............',
      '..bbbbbs............',
      '..sbbbbs............',
      '..sbbbs.............',
      '...sbbs.............',
      '...sss..............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bbhbbbbsbbbbsbbs..',
      '..bbbbbbsbbbbbsbbs..',
      '..bhbbbbsbbbbbsbbs..',
      '..bhbbbsbbbbbbsbbs..',
      '..bbbbbsbbbbbbbsbs..',
      '..bbbbbsbbbbbbbsbs..',
      '..bbbbsbbbbbbbbsbs..',
      '..sbbbsbbbbhbbbsss..',
      '..sbbbsbbbbbbbbsss..',
      '..sbbsbbbbsbbbbdss..',
      '...sbsbbbsbsbbbds...',
      '....ss.sss.sssss....',
    ],
  },
  buzz: {
    openForehead: true,
    front: [
      '', '', '',
      '......kkkuuuuu......',
      '....kkkkuuuuuuuv....',
      '...ukkuuuuuuuuuuv...',
      '...uuuuuuuuuuuuuv...',
      '...vuuuuuuuuuuuvv...',
      '...v............v...',
    ],
    side: [
      '', '', '',
      '......kkkuuuuu......',
      '....kkkkuuuuuuu.....',
      '...ukkuuuuuuuuuv....',
      '...uuuuuuuuuuuuv....',
      '...vuuuuuuuuu.vv....',
      '...vuuuuv.v.........',
      '...vvuuv............',
      '....vvv.............',
    ],
    back: [
      '', '', '',
      '......kkkuuuuu......',
      '....kkkkuuuuuuuv....',
      '...ukkuuuuuuuuuuv...',
      '...uuuuuuuuuuuuuv...',
      '...uuuuuuuuuuuuuv...',
      '...uuuuuuuuuuuuuv...',
      '...uuuuuuuuuuuuuv...',
      '...vuuuuuuuuuuuvv...',
      '....vvuuuuuuuuvv....',
      '.....vvvvvvvvvv.....',
    ],
  },
  two_block: {
    front: [
      '',
      '',
      '......bbhhhbbb......',
      '....bbhhhhbbbbbs....',
      '...bhhhbbbbbbdbbs...',
      '..bbhbbbbbdbbbdbbs..',
      '..ubbbbbdbbbdbbbsv..',
      '..ubbbbdbbbbdbbbsv..',
      '..uusbb.bbs.bbs.vv..',
      '..uu............vv..',
    ],
    side: [
      '',
      '',
      '.......bbhhhbb......',
      '.....bbhhhhbbbbs....',
      '....bhhhbbbbbbbbs...',
      '...bbhbbbbbdbbbbbs..',
      '..bbbbbbbbdbbbdbbbs.',
      '..ubbbbbbdbbbdbbsbs.',
      '..uuuuubbbbbs..s.s..',
      '..uuuuuu.s..........',
      '..vuuuu.............',
      '..vvuu..............',
      '...vv...............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbdbbs...',
      '..bbhbbbbdbbbbdbbs..',
      '..bbbbbdbbbbdbbbbs..',
      '..sbbbbbbbbbbbbbss..',
      '..ssbbsbbsbbsbbsss..',
      '..uuuuuuuuuuuuuuuv..',
      '..uuuuuuuuuuuuuuuv..',
      '..uuuuuuuuuuuuuuuv..',
      '...vuuuuuuuuuuuuv...',
      '....vvuuuuuuuuvv....',
      '.....vvvvvvvvvv.....',
    ],
  },
  parted: {
    front: [
      '',
      '',
      '......bbbbhhhbb.....',
      '....bbhbbsbhhhhbbs..',
      '...bhhbbbsbbbhhbbbs.',
      '..bhhbbbbsbbbbbhbbs.',
      '..bhbbbbs.sbbbbbbbs.',
      '..bbbbs....sbbbbbbs.',
      '..sbbs......sbbbbs..',
      '..sbs.........ssbs..',
      '..ss................',
    ],
    side: [
      '',
      '',
      '.......bbhhhbb......',
      '.....bbhhhhhbbbs....',
      '....bhhhbbbbbhhbbs..',
      '...bbhbbbbbbbbbhbbs.',
      '..bbbbbbbbbbbbbbbbs.',
      '..sbbbbbbbbbbbbsbbs.',
      '..sbbbbbbbbbs..s.s..',
      '..ssbbbbs.s.........',
      '..dsbbbs............',
      '...dsbs.............',
      '...dss..............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhbbbsbbbbdbbbs..',
      '..bbbbbsbbbbdbbbbs..',
      '..bbbbsbbbbdbbbbbs..',
      '..sbbbbbbbbbbbbdbs..',
      '...bbbbbbbbbbbbbs...',
      '...bdbbbdbbbbdbbs...',
      '...sbbbsbbbsbbbs....',
      '....ssbbsbbsbss.....',
      '.....ddsssssdd......',
    ],
  },
  spiky: {
    front: [
      '....h.....h....h....',
      '....hb...hbs..hbs...',
      '..s.bhb.hbbbshbbs...',
      '..bhbhbbhbbbbbbbbs..',
      '..bhhbbbbbbbdbbbbs..',
      '.bhhbbbbdbbbbdbbbbs.',
      '..bhbbbdbbbbdbbbbs..',
      '..sbbdbbsbbdbbsbbs..',
      '..sbs.sb..sbs..sbs..',
      '..s...s....s.....s..',
    ],
    side: [
      '..h....h...h........',
      '..hb...hb..hb.......',
      '...bb..hbb.hbb......',
      '...bbhbbbbbbbbbs....',
      '..bbhhbbbbbbbdbbs...',
      '..bhbbbbbbdbbbbbbs..',
      '..bbbbbbbdbbbdbbbbs.',
      '..sbbbbbdbbbdbbsbs..',
      '..sbbbbbbbbs.s..s...',
      '..ssbbbbs...........',
      '...ssbbs............',
      '....ss..............',
    ],
    back: [
      '....h.....h....h....',
      '....hb...hb...hbs...',
      '...bhbb.hbbb.hbbs...',
      '..bhbbbbbbbbbbbbbs..',
      '..bhbbbdbbbbbdbbbs..',
      '.bbbbbdbbbbbdbbbbbs.',
      '..bbbdbbbbbdbbbbbs..',
      '..sbbbbbdbbbbbdbbs..',
      '..sbbbbbbbbbbbbbss..',
      '...sbbsbbbsbbbsbs...',
      '...ssbsbbsbsbbss....',
      '....ss.ss.s.ss......',
    ],
  },
  curly: {
    front: [
      '',
      '......cccccccc......',
      '....cccccccccccc....',
      '...cccccccccccccC...',
      '..ccccccccccccccCC..',
      '..ccccccccccccccCC..',
      '..cccccccccccccccC..',
      '..ccccsccsccscccCC..',
      '..ccs..s..s...sCC...',
      '..cs............Cs..',
    ],
    side: [
      '',
      '......cccccccc......',
      '....cccccccccccc....',
      '...cccccccccccccc...',
      '..cccccccccccccccC..',
      '..ccccccccccccccccC.',
      '..cccccccccccccccCC.',
      '..ccccccccccccsscC..',
      '..cccccccc.s....s...',
      '..Cccccccc..........',
      '..CCcccC............',
      '...CCCC.............',
    ],
    back: [
      '',
      '......cccccccc......',
      '....cccccccccccc....',
      '...cccccccccccccC...',
      '..ccccccccccccccCC..',
      '..ccccccccccccccCC..',
      '..ccccccccccccccCC..',
      '..ccccccccccccccCC..',
      '..ccccccccccccccCC..',
      '..CcccccccccccccCC..',
      '..CCccccccccccCCC...',
      '...CCCccccccCCC.....',
      '.....CCCCCCCC.......',
    ],
  },
  braids: {
    coverEar: true,
    front: [
      '',
      '',
      '......bsbhbsbb......',
      '....bsbhbsbhbsbs....',
      '...sbsbhbsbhbsbbs...',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbs.hb.bh.bsbsb..',
      '..bs.............sb.',
      'hbs..............sbh',
      'bs................sb',
      'hb................bh',
      'bs................sb',
      'hb................bh',
      'bs................sb',
      'hb................bh',
      'bs................sb',
      'hb................bh',
      'bs................sb',
      '.d................d.',
    ],
    side: [
      '',
      '',
      '.......bsbsbb.......',
      '.....bsbsbsbsbs.....',
      '....sbbbbbbbbbbs....',
      '...ssssssssssssss...',
      '..bbbbbbbbbbbbbbbs..',
      '..sssssssssssssss...',
      '..bbbbbbbbbbbs......',
      '..hbssssss..........',
      '..bshbs.............',
      '..hb.hb.............',
      '..bs.bs.............',
      '..hb.hb.............',
      '..bs.bs.............',
      '..hb.hb.............',
      '..bs.bs.............',
      '..hb.hb.............',
      '..bs.bs.............',
      '..d..d..............',
    ],
    back: [
      '',
      '',
      '......bsbhbsbb......',
      '....bsbhbsbhbsbs....',
      '...sbsbhbsbhbsbbs...',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbsbhbsbhbsbsbs..',
      '..bsbsbhbsbhbsbsbs..',
      '..hbshbshbshbshbsb..',
      '..bs.bs.bs.bs.bs.s..',
      '..hb.hb.hb.hb.hb.h..',
      '..bs.bs.bs.bs.bs.s..',
      '..hb.hb.hb.hb.hb.h..',
      '..bs.bs.bs.bs.bs.s..',
      '..hb.hb.hb.hb.hb.h..',
      '..bs.bs.bs.bs.bs.s..',
      '..d..d..d..d..d..d..',
    ],
  },
  dreads: {
    coverEar: true,
    front: [
      '',
      '......hbdhbdhb......',
      '....hbdhbdhbdhbd....',
      '...hbdhbdhbdhbdhb...',
      '..hbdhbdhbdhbdhbdh..',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbd.hbd.hbdhbdh.',
      '.hbdhb...b....dhbdh.',
      '.hbdh..........hbdh.',
      '.hbd............hbd.',
      '.hbd............hbd.',
      '.hbd............hbd.',
      '.hbd............hbd.',
      '..bd............hb..',
      '..d..............b..',
    ],
    side: [
      '',
      '......hbdhbdhb......',
      '....hbdhbdhbdhbd....',
      '...hbdhbdhbdhbdhb...',
      '..hbdhbdhbdhbdhbdh..',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbs.',
      '.hbdhbdhbdhbdhbsss..',
      '.hbdhbdhbdhb........',
      '.hbdhbdhbd..........',
      '.hbdhbdhb...........',
      '.hbdhbdh............',
      '.hbdhbdh............',
      '.hbdhbd.............',
      '..bdhbd.............',
      '..d..bd.............',
      '......d.............',
    ],
    back: [
      '',
      '......hbdhbdhb......',
      '....hbdhbdhbdhbd....',
      '...hbdhbdhbdhbdhb...',
      '..hbdhbdhbdhbdhbdh..',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '.hbdhbdhbdhbdhbdhbd.',
      '..bdhbdhbdhbdhbdhb..',
      '..d..bd.hbd.hb..b...',
      '......d...d.........',
    ],
  },
  ponytail: {
    openForehead: true,
    swayRow: 9,
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhbbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbbbs..',
      '..sbs..........sbs..',
      '..ss............ss..',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..sbbbbbbbbbbbsss...',
      '.dsbbbbbbbss........',
      'hbdsbbbbs...........',
      'hbbsssbs............',
      'hbbs................',
      '.bbs................',
      '.hbs................',
      '.bs.................',
      '..s.................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhbbbbbbbbbbbbs..',
      '..bhbbbbsbbbbsbbbs..',
      '..bbbbbbbsbbsbbbbs..',
      '..sbbbbbbbsbbbbbss..',
      '...sbbbbbbbbbbbss...',
      '....ssbbbbbbbbss....',
      '.......sdddds.......',
      '.......bhhbbs.......',
      '.......bhbbbs.......',
      '.......bhbbs........',
      '........hbbs........',
      '........bbs.........',
      '........bs..........',
      '.........s..........',
    ],
  },
  fade_top: {
    openForehead: true,
    front: [
      '',
      '',
      '',
      '......bbhhhbbb......',
      '....bbhhhbbbbbbs....',
      '...ubhhbbbdbbbdbv...',
      '...ubbbbdbbbdbbbv...',
      '...kubbbbbbbbbbuv...',
      '...k............u...',
    ],
    side: [
      '',
      '',
      '',
      '......bbhhhbbb......',
      '....bbhhhbbbbbbs....',
      '...ubhhbbbdbbbdbbs..',
      '...uubbbbdbbbdbbbs..',
      '...kuuubbbbbbbs.s...',
      '...kkuuuu...........',
      '...kkuuu............',
      '...kkuu.............',
      '....kk..............',
    ],
    back: [
      '',
      '',
      '',
      '......bbhhhbbb......',
      '....bbhhhbbbbbbs....',
      '...ubhhbbbdbbbdbv...',
      '...ubbbbdbbbdbbbuv..',
      '...uuubbbbbbbbbuuv..',
      '...uuuuuuuuuuuuuuv..',
      '...kuuuuuuuuuuuuuk..',
      '...kkuuuuuuuuuuukk..',
      '....kkkuuuuuuukkk...',
      '.....kkkkkkkkkkk....',
    ],
  },
  swept_back: {
    openForehead: true,
    front: [
      '',
      '',
      '......bbhhhhbb......',
      '....bbhhhhhhbbbs....',
      '...bhhhbbbbbbbbbs...',
      '..bbhbbbsbbbsbbbbs..',
      '..bbbbbs.bbs..sbbs..',
      '..sbbs.........sbs..',
      '..sbs...........ss..',
      '..ss................',
    ],
    side: [
      '',
      '',
      '.......bbhhhhb......',
      '.....bbhhhhhhbbs....',
      '....bhhhhbbbbbbbs...',
      '...bbbbbbbbbbsbbbs..',
      '..bbbbbbbbbbs..ss...',
      '..sbbbbbbbbs........',
      '..sbbbbbbs..........',
      '..ssbbbbs...........',
      '..dsbbbs............',
      '...dsss.............',
    ],
    back: [
      '',
      '',
      '......bbhhhhbb......',
      '....bbhhhhhhbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhbbbsbbbbsbbbs..',
      '..bbbbbsbbbbbbsbbs..',
      '..bbbbsbbbbbbbbsbs..',
      '..sbbbsbbbbbbbbsbs..',
      '...bbbsbbbbbbbsbs...',
      '...sbbbsbbbbbsbbs...',
      '....sbbbsbbbsbbs....',
      '.....ssbbbbbbss.....',
      '.......ssssss.......',
    ],
  },
  mgr_long_tied: {
    coverEar: true,
    swayRow: 9,
    front: [
      '',
      '',
      '.......bbhbbbb......',
      '.....bbhhhsbbbbs....',
      '...bbhhhbs.sbbbbs...',
      '..bbhhbbs...sbbbbs..',
      '..bhhbbs.....sbbbs..',
      '..bhbbs.......sbbs..',
      '..bhbs.........sbs..',
      '..bbs...........bs..',
      '..bs............sb..',
      '..bs............sb..',
      '..ss............ss..',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbbss...',
      '..sbbbbbbbbsss......',
      '.dsbbbbbbs..........',
      '.bdsbbbs............',
      '.hbssss.............',
      '.hbs................',
      '.bs.................',
      '..s.................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbsbbsbbbbs..',
      '..bbhbbbsbbbbsbbbs..',
      '..bbbbbsbbbbbbsbbs..',
      '..bbbbbbsbbbbsbbbs..',
      '..sbbbbbbsbbsbbbss..',
      '...sbbbbbbssbbbbs...',
      '....ssbbbbbbbbss....',
      '......ssddddss......',
      '.......hbbbs........',
      '.......bhbbs........',
      '.......hbbs.........',
      '........bs..........',
    ],
  },
  mgr_mohawk: {
    openForehead: true,
    front: [
      '........hhbs........',
      '.......hhbbbs.......',
      '.......hbbbbs.......',
      '.....uuhbbbbsuu.....',
      '...uuuuhbbbbsuuuv...',
      '..kuuuuhbbbbsuuuuv..',
      '..kuuuusbbbssuuuuv..',
      '..kkuuuussssuuuuvv..',
      '..kk............vv..',
    ],
    side: [
      '.....hhhhbbb........',
      '....hhbbbbbbbs......',
      '...hbbbbbbbbbbs.....',
      '..uhbbbbbbbbbbbsu...',
      '..uubbbbbbbbbbbsuu..',
      '..uuussssssssssuuu..',
      '..kuuuuuuuuuuuuuuv..',
      '..kuuuuuuuuuuuuu....',
      '..kkuuuuuu..........',
      '..kkuuuu............',
      '...kkuu.............',
      '....kk..............',
    ],
    back: [
      '........hhbs........',
      '.......hhbbbs.......',
      '.......hbbbbs.......',
      '.....uuhbbbbsuu.....',
      '...uuuuhbbbbsuuuv...',
      '..kuuuuhbbbbsuuuuv..',
      '..kuuuuhbbbbsuuuuv..',
      '..kuuuuhbbbbsuuuuv..',
      '..kuuuuubbbbsuuuuv..',
      '..kkuuuusbbssuuuvv..',
      '...kkuuuussuuuuvv...',
      '....kkkuuuuuuvvv....',
      '.....kkkkkkkkkk.....',
    ],
  },
  mgr_cap: {
    front: [
      '',
      '.......RRPPPPP......',
      '.....RRRPPPPPPPQ....',
      '...RRPPPPSSPPPPPQ...',
      '..RPPPPPPSSPPPPPPQ..',
      '..PPPPPPPPPPPPPPPQ..',
      '..PPPPPPPPPPPPPPPQ..',
      '.QQQQQQQQQQQQQQQQQQ.',
      '..sbyyyyyyyyyyyybs..',
      '..sb............bs..',
      '..s..............s..',
    ],
    side: [
      '',
      '......RRPPPP........',
      '....RRPPPPPPPQ......',
      '...RPPPPPPPPPPQ.....',
      '..RPPPPPPPPPPPPQ....',
      '..PPPPPPPPPPPPPPQ...',
      '..PPPPPPPPPPPPPPPQ..',
      '..QPPPPPPPPPQQQQQQQQ',
      '..sbbbbbbbbyyyy.....',
      '..sbbbbs............',
      '...sbbs.............',
      '...ss...............',
    ],
    back: [
      '',
      '.......RRPPPPP......',
      '.....RRPPPPPPPPQ....',
      '...RPPPPPPPPPPPPQ...',
      '..RPPPPPPPPPPPPPPQ..',
      '..PPPPPPPPPPPPPPPQ..',
      '..PPPPPPPQQQPPPPPQ..',
      '..QQQQQQQSSSQQQQQQ..',
      '..sbbbbbbbbbbbbbss..',
      '..sbbbsbbbbsbbbbss..',
      '...sbbbbsbbbbbbs....',
      '....ssbbbbbbss......',
      '......ssssss........',
    ],
  },
  mgr_bob: {
    coverEar: true,
    front: [
      '',
      '',
      '......bbbhhbbb......',
      '....bbhhhhhbbbbs....',
      '...bhhhbbbbbbbbbs...',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbbbs..',
      '..bbbbsbbbsbbbsbbs..',
      '..bbbs.sbs.sbs.sbs..',
      '..bbs...........sb..',
      '.hbs............sbs.',
      '.hbs............sbs.',
      '.bbs............sbs.',
      '.bbbs..........sbbs.',
      '..sbbb........bbbs..',
      '...sss........sss...',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbsbbbbs.',
      '..bbbbbbbbbs.s.sbs..',
      '..bhbbbbbbs.........',
      '..bhbbbbbbs.........',
      '..bbbbbbbbs.........',
      '..bbbsbbbbs.........',
      '..sbbsbbbbs.........',
      '...sbbbbbbbs........',
      '....sssssss.........',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bbhbbbbsbbbbbbbs..',
      '..bbhbbbsbbbbsbbbs..',
      '..bbbbbbsbbbbsbbbs..',
      '.bbbbbbsbbbbbbsbbbs.',
      '.bhbbbbsbbbbbbsbbbs.',
      '.bhbbbbsbbbbbbbsbbs.',
      '.bbbbbsbbbbbbbbsbbs.',
      '.sbbbbsbbbbbbbbsbss.',
      '..sbbbbbbbbbbbbbss..',
      '...ssssssssssssss...',
    ],
  },
  mgr_ponytail: {
    swayRow: 8,
    behind: [
      '', '', '', '', '', '', '', '', '',
      '.................hb.',
      '.................hbs',
      '.................bbs',
      '.................bs.',
      '................bs..',
      '................s...',
    ],
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbbbs..',
      '..bbbbbbbbbsss.sbs..',
      '..bbbbbbss......ss..',
      '..sbbss.........s...',
      '..ss................',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '..sdbhhhbbbbbbbs....',
      '.hbbbhbbbbbbbbbbs...',
      'hbbsbbbbbbbbbbbbbs..',
      'hbbsbbbbbbbbbbbsbs..',
      'hbbssbbbbbbbbs.s....',
      'hbbs.sbbbbs.........',
      '.bbs..sbs...........',
      '.hbs................',
      '.bbs................',
      '..bs................',
      '..bs................',
      '...s................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbsdsbbbbbs..',
      '..bbhbbbhbbsbbbbbs..',
      '..bbbbbbhbbbsbbbbs..',
      '..sbbbbbhbbbsbbbss..',
      '...sbbbbhbbbsbbss...',
      '....ssbbhbbbsss.....',
      '.......hbbbs........',
      '.......hbbbs........',
      '.......bhbbs........',
      '........hbs.........',
      '........bs..........',
      '.........s..........',
    ],
  },
  mgr_long_wave: {
    coverEar: true,
    swayRow: 9,
    behind: [
      '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      '.bhbs..........sbhb.',
      '.hbbs..........sbbh.',
      '.bhbs..........sbhb.',
      '..hbs..........sbh..',
      '..sbs..........sbs..',
      '...s............s...',
    ],
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbsbbbbsbbbs..',
      '..bbbbbs..sbs..sbbs.',
      '.bbbbs.........sbbs.',
      '.hbs............sbs.',
      '.bhbs..........sbhb.',
      '.hbs............sbh.',
      '.bhs............shb.',
      '.hbs............sbh.',
      '.sbs............sbs.',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbsbbbs.',
      '..bhbbbbbbbbs..sbs..',
      '..bhbbbbbbs.........',
      '.bhbbbbbbbs.........',
      '.hbbbbbbbs..........',
      '.bhbbbbbbs..........',
      '.hbbbbbbs...........',
      '.bhbbbbs............',
      '.hbbbbs.............',
      '.bhbbs..............',
      '.hbbs...............',
      '.bhs................',
      '..s.................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bbhbbbbsbbbbbsbs..',
      '..bbbbbbsbbbbbbsbs..',
      '..bbhbbbsbbbbbbbsbs.',
      '.bbhbbbsbbbbbbbsbbs.',
      '.bhbbbbsbbbhbbbsbbs.',
      '.hbbbbsbbbbbhbbsbbs.',
      '.bhbbbsbbbbhbbbbsbs.',
      '.bbhbbsbbbhbbbbbsbs.',
      '.sbhbbsbbbbhbbbbsbs.',
      '.sbbhbsbbbbbhbbbsss.',
      '.sbbbhsbbbbhbbbbdss.',
      '..sbhbsbbbhbbbbbds..',
      '..sbbhsbbbbhbbbds...',
      '...sbbsbbbbbhbss....',
      '....ss.sss.sssss....',
    ],
  },
  mgr_updo_bun: {
    front: [
      '........hhbs........',
      '.......hhbbbs.......',
      '.......bbbbss.......',
      '.....bbssssssbb.....',
      '....bbhhhbbbbbbs....',
      '...bhhhbbbbbbbbbs...',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbsbs..',
      '..bbbbbbbbbss...ss..',
      '..sbbbbss...........',
      '..sb................',
    ],
    side: [
      '...hhbs.............',
      '..hhbbbs............',
      '..bbbbss............',
      '...sssbbhhbb........',
      '....bbhhhhbbbs......',
      '...bhhhbbbbbbbs.....',
      '..bbhbbbbbbbbbbs....',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbsss...',
      '..sbbbbbbs..........',
      '..ssbbbs............',
      '...sss..............',
    ],
    back: [
      '........hhbs........',
      '.......hhbbbs.......',
      '.......bbbbss.......',
      '.....bbssssssbb.....',
      '.....bbhhbbbbbbs....',
      '...bbhhbbsbbsbbbs...',
      '..bbhbbbsbbbbsbbbs..',
      '..bbhbbsbbbbbbsbbs..',
      '..bbbbsbbbbbbbbsbs..',
      '..sbbbbsbbbbbbsbss..',
      '...sbbbbsbbbbsbbs...',
      '....ssbbbbbbbbss....',
      '......ssssssss......',
    ],
  },
  mgr_pixie: {
    front: [
      '',
      '',
      '......bbbhhbbb......',
      '....bbhhhhhbbbbs....',
      '...bhhhbbbbbbbbbs...',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbsbbs..',
      '..sbbbbbbbbs..sbs...',
      '..sbbbbbs.......s...',
      '..sbs...............',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbbbbbs.',
      '..sbbbbbbbbbs.sbbs..',
      '..sbbbbbbs.....s....',
      '..ssbbbs............',
      '...ssbs.............',
      '....ss..............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhbbbbsbbbsbbbs..',
      '..bbbbbbsbbbsbbbbs..',
      '..sbbbbsbbbsbbbbbs..',
      '..sbbbbbbbbbbbbbss..',
      '...sbbsbbbsbbbbs....',
      '....sbbsbbsbbss.....',
      '.....ssbbbbss.......',
      '......ssss..........',
    ],
  },
  mgr_twintail: {
    swayRow: 9,
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bhbbbbbbbbbbbbbs..',
      '..bbbbsbbbsbbbsbbs..',
      '..bbbs.sbs.sbs.sbs..',
      '..bbs...........sb..',
      '..bs............sb..',
      '.rr..............rr.',
      'hbs..............sbh',
      'hbs..............sbh',
      'bhs..............shb',
      'hbs..............sbh',
      'bhs..............shb',
      'hbs..............sbh',
      '.bs..............sb.',
      '.s................s.',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbsbbbbs.',
      '..sbbbbbbbbs.s.sbs..',
      '..sbbbbbbs..........',
      '..ssbbbbs...........',
      '..rrsss.............',
      '.hbs................',
      '.hbs................',
      '.bhs................',
      '.hbs................',
      '.bhs................',
      '.hbs................',
      '..bs................',
      '..s.................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbsbbbbbs...',
      '..bbhhbbbbsbbbbbbs..',
      '..bbhbbbbbsbbbbbbs..',
      '..bbhbbbbbsbbbbbbs..',
      '..bbbbbbbbsbbbbbbs..',
      '..sbbbbbbbsbbbbbss..',
      '...sbbbbbbsbbbbbs...',
      '.rrssbbbbbsbbbssrr..',
      'hbs..ssssssssss..sbh',
      'hbs..............sbh',
      'bhs..............shb',
      'hbs..............sbh',
      'bhs..............shb',
      'hbs..............sbh',
      '.bs..............sb.',
      '.s................s.',
    ],
  },
  mgr_half_up: {
    coverEar: true,
    swayRow: 9,
    behind: [
      '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      '.sbs............sbs.',
      '.sbs............sbs.',
      '.sbs............sbs.',
      '..ss............ss..',
    ],
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbbbbbbsbbbs..',
      '..bbbbbbbsss...sbs..',
      '.bbbbss.........sbs.',
      '.hbbs...........sbs.',
      '.hbs............sbs.',
      '.hbs............sbs.',
      '.bbs............sbs.',
      '.bbs............sbs.',
      '.sbs............sbs.',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '..rrbhbbbbbbbbbbs...',
      '..rbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbbbbbs.',
      '..bhbbbbbbbbs.sbbs..',
      '..bhbbbbbbs.........',
      '.bhbbbbbbbs.........',
      '.hbbbbbbbs..........',
      '.hbbbbbbbs..........',
      '.hbbbbbbs...........',
      '.bbbbbbs............',
      '.bbbbbs.............',
      '.sbbbs..............',
      '.sbbs...............',
      '..ss................',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bbhbbbbqrrqbbbbs..',
      '..bbbbbbbbrrbbbbbs..',
      '..bbhbbbbbhbbbbbsbs.',
      '.bbhbbbbbbhbbbbbsbs.',
      '.bhbbbbsbbhbbbbsbbs.',
      '.hbbbbbsbbbbbbbsbbs.',
      '.hbbbbbsbbbbbbbsbbs.',
      '.hbbbbsbbbbbbbbbsbs.',
      '.bbbbbsbbbbbbbbbsbs.',
      '.sbbbbsbbbbbbbbbsss.',
      '.sbbbbsbbbbbbbbbdss.',
      '..sbbbsbbbbbbbbbds..',
      '..sbbbsbbbbbbbbds...',
      '...sbbsbbbbbbbss....',
      '....ss.sssssssss....',
    ],
  },
  mgr_braid: {
    swayRow: 10,
    front: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhhbbbbbbbbs...',
      '..bbhhbbbbbbbbbbbs..',
      '..bhhbbbbbbbbbbbbs..',
      '..bhbbbbbbbsbbbbbs..',
      '..bbbbbbss..sbbbbs..',
      '..sbbss......sbbbs..',
      '..ss..........sbbs..',
      '..............sbbs..',
      '..............hbs...',
      '..............bhbs..',
      '..............hbs...',
      '..............bhbs..',
      '..............hbs...',
      '..............bhbs..',
      '..............hbs...',
      '...............rr...',
      '...............bs...',
      '................s...',
    ],
    side: [
      '',
      '',
      '.......bbhhbb.......',
      '.....bbhhhhbbbs.....',
      '....bhhhbbbbbbbs....',
      '...bbhbbbbbbbbbbs...',
      '..bbbbbbbbbbbbbbbs..',
      '..bbbbbbbbbbbbsbbbs.',
      '..sbbbbbbbbs..sbs...',
      '..sbbbbbbs..........',
      '..ssbbbbs...........',
      '...ssbbs............',
      '....hbs.............',
      '....bhbs............',
      '....hbs.............',
      '....bhbs............',
      '....hbs.............',
      '.....rr.............',
      '.....bs.............',
    ],
    back: [
      '',
      '',
      '.......bbhhbbb......',
      '.....bbhhhhbbbbs....',
      '...bbhhbbbbbbbbbs...',
      '..bbhhbbbbbbsbbbbs..',
      '..bbhbbbbbbsbbbbbs..',
      '..bbbbbbbbsbbbbbbs..',
      '..sbbbbbbsbbbbbbss..',
      '...sbbbbsbbbbbbss...',
      '....ssbbbbbbbsss....',
      '..hbsssssssss.......',
      '..bhbs..............',
      '..hbs...............',
      '..bhbs..............',
      '..hbs...............',
      '..bhbs..............',
      '..hbs...............',
      '...rr...............',
      '...bs...............',
      '....s...............',
    ],
  },
};

export function sdHairArtKeyForManager(style: ManagerHairStyleId): SdHairArtKey {
  switch (style) {
    case 'fluffy':
      return 'short_neat';
    case 'parted':
      return 'parted';
    case 'slick':
      return 'swept_back';
    case 'buzz':
      return 'buzz';
    case 'curly':
      return 'curly';
    case 'bald':
      return 'bald';
    case 'mohawk':
      return 'mgr_mohawk';
    case 'long_tied':
      return 'mgr_long_tied';
    case 'cap':
      return 'mgr_cap';
    case 'bob':
      return 'mgr_bob';
    case 'ponytail':
      return 'mgr_ponytail';
    case 'long_wave':
      return 'mgr_long_wave';
    case 'updo_bun':
      return 'mgr_updo_bun';
    case 'pixie':
      return 'mgr_pixie';
    case 'twintail':
      return 'mgr_twintail';
    case 'half_up':
      return 'mgr_half_up';
    case 'braid':
      return 'mgr_braid';
    default:
      return 'short_neat';
  }
}

export function sdHairCoversEars(key: SdHairArtKey): boolean {
  return HAIR_ART[key]?.coverEar === true;
}

// ---------------------------------------------------------------------------
// Head painter
// ---------------------------------------------------------------------------

export interface SdCapColors {
  readonly main: string;
  readonly shade: string;
  readonly hi: string;
  readonly badge: string;
}

/** Touchline cap in the club colour (exact primary) with the trim as the badge. */
export function sdCapColors(primary: string, badge: string): SdCapColors {
  return {
    main: primary,
    shade: mixSdArtHex(primary, '#1c1534', 0.34),
    hi: mixSdArtHex(primary, '#fff4dc', 0.3),
    badge,
  };
}

export interface SdHeadSpec {
  readonly view: SdView;
  readonly hair: SdHairArtKey;
  readonly eye: PlayerEyeStyleId;
  readonly beard: PlayerBeardStyleId;
  readonly pal: SdHeadPalette;
  readonly female?: boolean;
  /** Back-view hair swing / side-view trail in px (walk frames). */
  readonly sway?: number;
  readonly cap?: SdCapColors;
  /** Skip eyes / brows / mouth (expression overlays paint their own). */
  readonly noFace?: boolean;
}

const ACCENT_TONES: Readonly<Record<string, string>> = {
  r: '#e11d48',
  q: '#fb7185',
  g: '#f2b632',
  G: '#fde68a',
  e: '#cbd5e1',
  w: '#f8fafc',
  O: SD_ART_OUTLINE,
};

function hairTone(ch: string, spec: SdHeadSpec, hx = 0, hy = 0): string | null {
  const { hair, skin } = spec.pal;
  switch (ch) {
    case 'c':
      return curlTone(hx, hy, hair);
    case 'C':
      return mixSdArtHex(curlTone(hx, hy, hair), hair.sh, 0.5);
    case 'h':
      return hair.hi;
    case 'b':
      return hair.base;
    case 's':
      return hair.sh;
    case 'd':
      return hair.deep;
    case 't':
      return hair.tip ?? hair.hi;
    case 'k':
      return mixSdArtHex(hair.base, skin.base, 0.45);
    case 'u':
      return mixSdArtHex(hair.base, skin.sh, 0.3);
    case 'v':
      return mixSdArtHex(hair.sh, skin.deep, 0.35);
    case 'x':
      return skin.base;
    case 'y':
      return skin.sh;
    case 'z':
      return skin.hi;
    case 'P':
      return spec.cap?.main ?? hair.base;
    case 'Q':
      return spec.cap?.shade ?? hair.sh;
    case 'R':
      return spec.cap?.hi ?? hair.hi;
    case 'S':
      return spec.cap?.badge ?? '#f8fafc';
    case 'V':
      return '#1a1f2b';
    default:
      return ACCENT_TONES[ch] ?? null;
  }
}

function beardTone(ch: string, pal: SdHeadPalette): string | null {
  switch (ch) {
    case 'z':
      return mixSdArtHex(pal.skin.sh, pal.hair.sh, 0.42);
    case 'Z':
      return mixSdArtHex(pal.skin.base, pal.hair.base, 0.3);
    case 'h':
      return mixSdArtHex(pal.hair.hi, pal.hair.base, 0.35);
    case 'b':
      return pal.hair.base;
    case 's':
      return pal.hair.sh;
    case 'd':
      return pal.hair.deep;
    default:
      return null;
  }
}

function paintFramePattern(
  t: SdPaintTarget,
  ox: number,
  oy: number,
  rows: readonly string[],
  tone: (ch: string, hx: number, hy: number) => string | null,
  shiftFromRow = 99,
  shift = 0,
): void {
  for (let j = 0; j < rows.length; j += 1) {
    const row = rows[j];
    const headRow = j - 3;
    const dx = headRow >= shiftFromRow ? shift : 0;
    for (let i = 0; i < row.length; i += 1) {
      const ch = row[i];
      if (ch === '.' || ch === ' ') continue;
      const c = tone(ch, i - 2, headRow);
      if (c) t.set(ox + i - 2 + dx, oy + headRow, c);
    }
  }
}

/** Tileable curl clusters (afro / curly): staggered 4x3 blobs lit from the top-left. */
export const SD_CURL_TILE: string[] = ['bhbs', 'hbbs', 'sbsd'];

function curlTone(hx: number, hy: number, hair: SdArtRamp): string {
  const band = Math.floor((hy + 30) / SD_CURL_TILE.length);
  const off = (band & 1) * 2;
  const lx = (hx + 40 + off) % SD_CURL_TILE[0].length;
  const ly = (hy + 30) % SD_CURL_TILE.length;
  const ch = SD_CURL_TILE[ly][lx];
  return ch === 'h' ? hair.hi : ch === 's' ? hair.sh : ch === 'd' ? hair.deep : hair.base;
}

function paintStamp(
  t: SdPaintTarget,
  ox: number,
  oy: number,
  stamp: SdEyeStamp,
  tone: (ch: string) => string | null,
): void {
  for (let j = 0; j < stamp.rows.length; j += 1) {
    const row = stamp.rows[j];
    for (let i = 0; i < row.length; i += 1) {
      const ch = row[i];
      if (ch === '.') continue;
      const c = tone(ch);
      if (c) t.set(ox + stamp.col + i, oy + stamp.row + j, c);
    }
  }
}

function skinTone(ch: string, skin: SdArtRamp): string | null {
  switch (ch) {
    case 'h':
      return skin.hi;
    case 'b':
      return skin.base;
    case 's':
      return skin.sh;
    case 'd':
      return skin.deep;
    default:
      return null;
  }
}

function eyeTone(ch: string, pal: SdHeadPalette): string | null {
  switch (ch) {
    case 'L':
      return SD_EYE_COLORS.lash;
    case 'W':
      return SD_EYE_COLORS.white;
    case 'w':
      return SD_EYE_COLORS.softWhite;
    case 'P':
      return SD_EYE_COLORS.pupil;
    case 'C':
      return SD_EYE_COLORS.catchlight;
    case 'I':
      return pal.iris;
    case 'G':
      return pal.gleam;
    case 'K':
      return pal.skin.sh;
    case 'B':
      return pal.brow;
    default:
      return null;
  }
}

/** Long hair layers that sit behind the body (call before painting the torso). */
export function paintSdHeadBehind(t: SdPaintTarget, ox: number, oy: number, spec: SdHeadSpec): void {
  const art = HAIR_ART[spec.hair];
  if (!art) return;
  const rows = spec.view === 'front' ? art.behind : spec.view === 'side' ? art.behindSide : undefined;
  if (!rows || rows.length === 0) return;
  const sway = spec.sway ?? 0;
  paintFramePattern(t, ox, oy, rows, (ch, hx, hy) => hairTone(ch, spec, hx, hy), art.swayRow ?? 99, spec.view === 'side' ? -Math.abs(sway) : 0);
}

/** Paints skull, ears, face, beard and hair with the head box origin at (ox, oy). */
export function paintSdHead(t: SdPaintTarget, ox: number, oy: number, spec: SdHeadSpec): void {
  const { view, pal } = spec;
  const art = HAIR_ART[spec.hair] ?? HAIR_ART.short_neat;
  const skull = SKULL[view];
  for (let r = 0; r < skull.length; r += 1) {
    const row = skull[r];
    for (let c = 0; c < row.length; c += 1) {
      const tone = skinTone(row[c], pal.skin);
      if (tone) t.set(ox + c, oy + r, tone);
    }
  }

  if (!art.coverEar) {
    for (const [col, row, tones] of EARS[view]) {
      for (let j = 0; j < tones.length; j += 1) {
        for (let i = 0; i < tones[j].length; i += 1) {
          const tone = skinTone(tones[j][i], pal.skin);
          if (tone) t.set(ox + col + i, oy + row + j, tone);
        }
      }
    }
  }

  const eyes = SD_EYE_ART[spec.eye] ?? SD_EYE_ART.normal;
  const eTone = (ch: string) => eyeTone(ch, pal);
  if (view !== 'back' && !spec.noFace) {
    const showBrow = eyes.browAlways === true || art.openForehead === true;
    if (view === 'front') {
      paintStamp(t, ox, oy, eyes.left, eTone);
      paintStamp(t, ox, oy, eyes.right, eTone);
      if (showBrow) {
        paintStamp(t, ox, oy, eyes.browLeft, eTone);
        paintStamp(t, ox, oy, eyes.browRight, eTone);
      }
      if (spec.female) {
        // outer lash flicks
        t.set(ox + eyes.left.col - 1, oy + eyes.left.row + 1, SD_EYE_COLORS.lash);
        t.set(ox + eyes.right.col + eyes.right.rows[0].length, oy + eyes.right.row + 1, SD_EYE_COLORS.lash);
      }
      if (eyes.blush || spec.female) {
        t.set(ox + 2, oy + 10, pal.blush);
        t.set(ox + 3, oy + 10, pal.blush);
        t.set(ox + 12, oy + 10, pal.blush);
        t.set(ox + 13, oy + 10, pal.blush);
      }
      t.set(ox + 8, oy + 10, pal.skin.sh);
      const lip = spec.female ? mixSdArtHex(pal.lip, '#e0607a', 0.35) : pal.lip;
      t.set(ox + 7, oy + 11, lip);
      t.set(ox + 8, oy + 11, mixSdArtHex(lip, pal.skin.sh, 0.4));
    } else {
      paintStamp(t, ox, oy, eyes.side, eTone);
      if (showBrow) paintStamp(t, ox, oy, eyes.browSide, eTone);
      if (spec.female) t.set(ox + eyes.side.col + eyes.side.rows[0].length, oy + eyes.side.row + 1, SD_EYE_COLORS.lash);
      if (eyes.blush || spec.female) t.set(ox + 12, oy + 10, pal.blush);
      t.set(ox + 13, oy + 11, spec.female ? mixSdArtHex(pal.lip, '#e0607a', 0.35) : pal.lip);
    }
  }

  if (spec.beard !== 'none' && view !== 'back') {
    const beard = BEARD_ART[spec.beard];
    if (beard) paintFramePattern(t, ox, oy, beard[view], (ch) => beardTone(ch, pal));
  }

  const rows = view === 'front' ? art.front : view === 'side' ? art.side : art.back;
  const sway = spec.sway ?? 0;
  const shift = view === 'back' ? sway : view === 'side' ? -Math.abs(sway) : 0;
  const hairPixels: [number, number][] = [];
  const skinSet = new Set([pal.skin.hi, pal.skin.base, pal.skin.sh, pal.skin.deep]);
  paintFramePattern(
    {
      set: (x, y, c) => {
        t.set(x, y, c);
        if (!skinSet.has(c)) hairPixels.push([x, y]);
      },
      get: (x, y) => t.get(x, y),
    },
    ox,
    oy,
    rows,
    (ch, hx, hy) => hairTone(ch, spec, hx, hy),
    art.swayRow ?? 99,
    shift,
  );

  // Hair casts a 1px shadow on the forehead / temples right under the fringe.
  if (view !== 'back') {
    const isHair = new Set(hairPixels.map(([x, y]) => `${x},${y}`));
    for (const [x, y] of hairPixels) {
      if (isHair.has(`${x},${y + 1}`)) continue;
      if (y + 1 > oy + 6) continue;
      const below = t.get(x, y + 1);
      if (below === pal.skin.base || below === pal.skin.hi) t.set(x, y + 1, pal.skin.sh);
    }
  }
}

// ---------------------------------------------------------------------------
// Expressions (avatar celebrations): painted over a `noFace` head
// ---------------------------------------------------------------------------

export type SdExpressionId =
  | 'default'
  | 'cheer_grin'
  | 'smug_wink'
  | 'cool_shades'
  | 'crying_wail'
  | 'dizzy_shock'
  | 'fierce_glare';

/** Head-box pixel stamps per expression: [col, row, tone key]. */
const EXPRESSION_ART: Readonly<
  Record<Exclude<SdExpressionId, 'default'>, readonly (readonly [number, number, string])[]>
> = {
  cheer_grin: [
    [3, 8, 'L'], [4, 7, 'L'], [5, 8, 'L'],
    [10, 8, 'L'], [11, 7, 'L'], [12, 8, 'L'],
    [2, 10, 'r'], [3, 10, 'r'], [12, 10, 'r'], [13, 10, 'r'],
    [6, 11, 'W'], [7, 11, 'W'], [8, 11, 'W'], [9, 11, 'W'],
    [7, 12, 'm'], [8, 12, 'm'],
  ],
  smug_wink: [
    [3, 8, 'L'], [4, 7, 'L'], [5, 8, 'L'],
    [10, 6, 'L'], [11, 6, 'L'], [12, 6, 'L'],
    [10, 7, 'C'], [11, 7, 'P'], [12, 7, 'W'],
    [10, 8, 'P'], [11, 8, 'P'], [12, 8, 'W'],
    [10, 9, 'I'], [11, 9, 'G'], [12, 9, 'w'],
    [6, 11, 'l'], [7, 11, 'l'], [8, 11, 'l'], [9, 10, 'l'],
  ],
  cool_shades: [
    [1, 6, 'O'], [2, 6, 'O'], [3, 6, 'O'], [4, 6, 'O'], [5, 6, 'O'], [6, 6, 'O'], [7, 6, 'O'],
    [8, 6, 'O'], [9, 6, 'O'], [10, 6, 'O'], [11, 6, 'O'], [12, 6, 'O'], [13, 6, 'O'], [14, 6, 'O'],
    [2, 7, 'S'], [3, 7, 'W'], [4, 7, 'S'], [5, 7, 'S'], [6, 7, 'S'],
    [9, 7, 'S'], [10, 7, 'W'], [11, 7, 'S'], [12, 7, 'S'], [13, 7, 'S'],
    [2, 8, 'S'], [3, 8, 'S'], [4, 8, 'c'], [5, 8, 'S'], [6, 8, 'S'],
    [9, 8, 'S'], [10, 8, 'S'], [11, 8, 'c'], [12, 8, 'S'], [13, 8, 'S'],
    [3, 9, 'S'], [4, 9, 'S'], [5, 9, 'S'], [10, 9, 'S'], [11, 9, 'S'], [12, 9, 'S'],
    [6, 11, 'W'], [7, 11, 'W'], [8, 11, 'W'], [9, 11, 'W'],
  ],
  crying_wail: [
    [3, 5, 'B'], [4, 4, 'B'], [11, 4, 'B'], [12, 5, 'B'],
    [3, 7, 'L'], [4, 8, 'L'], [5, 8, 'L'], [10, 8, 'L'], [11, 8, 'L'], [12, 7, 'L'],
    [4, 9, 't'], [4, 10, 'T'], [4, 11, 't'], [4, 12, 't'],
    [11, 9, 't'], [11, 10, 'T'], [11, 11, 't'], [11, 12, 't'],
    [6, 10, 'W'], [7, 10, 'W'], [8, 10, 'W'], [9, 10, 'W'],
    [6, 11, 'm'], [7, 11, 'M'], [8, 11, 'M'], [9, 11, 'm'],
  ],
  dizzy_shock: [
    [3, 6, 'L'], [5, 6, 'L'], [4, 7, 'L'], [3, 8, 'L'], [5, 8, 'L'],
    [10, 6, 'L'], [12, 6, 'L'], [11, 7, 'L'], [10, 8, 'L'], [12, 8, 'L'],
    [7, 10, 'D'], [8, 10, 'D'], [7, 11, 'D'], [8, 11, 'q'],
  ],
  fierce_glare: [
    [2, 5, 'B'], [3, 5, 'B'], [4, 6, 'B'], [5, 6, 'B'],
    [10, 6, 'B'], [11, 6, 'B'], [12, 5, 'B'], [13, 5, 'B'],
    [3, 7, 'P'], [4, 7, 'Y'], [5, 7, 'P'], [10, 7, 'P'], [11, 7, 'Y'], [12, 7, 'P'],
    [3, 8, 'I'], [4, 8, 'P'], [5, 8, 'I'], [10, 8, 'I'], [11, 8, 'P'], [12, 8, 'I'],
    [6, 10, 'O'], [7, 10, 'O'], [8, 10, 'O'], [9, 10, 'O'],
    [6, 11, 'W'], [7, 11, 'W'], [8, 11, 'W'], [9, 11, 'W'],
  ],
};

function expressionTone(ch: string, pal: SdHeadPalette): string {
  switch (ch) {
    case 'L':
      return SD_EYE_COLORS.lash;
    case 'W':
      return SD_EYE_COLORS.white;
    case 'w':
      return SD_EYE_COLORS.softWhite;
    case 'P':
      return SD_EYE_COLORS.pupil;
    case 'C':
      return SD_EYE_COLORS.catchlight;
    case 'I':
      return pal.iris;
    case 'G':
      return pal.gleam;
    case 'B':
      return pal.brow;
    case 'l':
      return pal.lip;
    case 'r':
      return mixSdArtHex(pal.blush, '#f43f5e', 0.45);
    case 'm':
      return '#be123c';
    case 'M':
      return '#881337';
    case 'q':
      return '#fb7185';
    case 't':
    case 'c':
      return '#38bdf8';
    case 'T':
      return '#bae6fd';
    case 'S':
      return '#090d16';
    case 'D':
      return '#1e293b';
    case 'Y':
      return '#fbbf24';
    default:
      return SD_ART_OUTLINE;
  }
}

/** Paints a celebration / despair face on a front head painted with `noFace: true`. */
export function paintSdExpression(
  t: SdPaintTarget,
  ox: number,
  oy: number,
  expression: SdExpressionId,
  pal: SdHeadPalette,
): void {
  if (expression === 'default') return;
  for (const [c, r, ch] of EXPRESSION_ART[expression]) t.set(ox + c, oy + r, expressionTone(ch, pal));
  if (expression !== 'cool_shades') t.set(ox + 8, oy + 9, pal.skin.sh);
}

// ---------------------------------------------------------------------------
// Bodies (kit players, managers indoor / outdoor, busts)
// ---------------------------------------------------------------------------

export type SdTorsoStyle =
  | 'jersey'
  | 'suit'
  | 'tux'
  | 'coat'
  | 'track'
  | 'polo'
  | 'shirt'
  | 'puffer'
  | 'vest'
  | 'leather'
  | 'blazer'
  | 'trench'
  | 'knit'
  | 'scarf_coat'
  | 'cardigan';

export type SdLegStyle = 'kit' | 'trousers' | 'skirt';
export type SdShoeStyle = 'boot' | 'sneaker' | 'dress' | 'flat';
export type SdArmPose =
  | 'down'
  | 'arms_up_cheer'
  | 'fist_pump'
  | 'arms_crossed_smug'
  | 'hands_on_head_despair';

export interface SdBodySpec {
  readonly torso: SdTorsoStyle;
  readonly legs: SdLegStyle;
  readonly shoes: SdShoeStyle;
  readonly female: boolean;
  readonly skin: SdArtRamp;
  readonly top: SdArtRamp;
  readonly inner: string;
  readonly accent: string;
  readonly bottom: SdArtRamp;
  readonly shoe: SdArtRamp;
  /** Sleeve ramp when it differs from the top (shirt sleeves under a knit vest). */
  readonly sleeve?: SdArtRamp;
  /** Kit socks. */
  readonly sock?: SdArtRamp;
  /** Goalkeeper gloves. */
  readonly glove?: string;
  /** Training bib worn over the kit. */
  readonly bib?: SdArtRamp | null;
  /** Shirt number on the back (kit only). */
  readonly number?: number;
  readonly numberColor?: string;
  readonly shortSleeve: boolean;
  /** Coat rows hanging over the legs. */
  readonly coatLen?: number;
  readonly scarf?: { readonly main: string; readonly stripe: string };
}

/** Hue-shifted 4-tone ramp from one flat colour (warm light, cool shadow); base stays exact. */
export function sdRampFromBase(base: string): SdArtRamp {
  return {
    hi: mixSdArtHex(base, '#fff4dc', 0.3),
    base,
    sh: mixSdArtHex(base, '#1c1534', 0.34),
    deep: mixSdArtHex(base, '#120c1e', 0.58),
  };
}

/**
 * 10-wide torso art (front view, light from the top-left). j J K D = top ramp,
 * I inner, A accent, W white, O bow tie, n neck skin, b button.
 */
const TORSO_FRONT: Readonly<Record<SdTorsoStyle, readonly string[]>> = {
  jersey: ['jJJAnnAJJK', 'jjJJAAJJJK', 'jJJJJJAJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  suit: ['jJIInnIIJK', 'jJJIAAIJJK', 'jJJJAAJJJK', 'jJJJJAJJKK', 'jJJJJbJJJK', 'jJJJJJJJKK', 'jJJJJbJJJK', 'KKKKKKKKKD'],
  tux: ['jJWWnnWWJK', 'jjJWOOWJKK', 'jjJJWWJJKK', 'jjJJWWJJKK', 'jJJJWbJJKK', 'jJJJJJJJKK', 'jJJJJbJJJK', 'KKKKKKKKKD'],
  coat: ['jJIIIIIIJK', 'jJJIIIIJJK', 'jJJJIIJJJK', 'jJbJJJJbJK', 'jJJJJJJJKK', 'jJbJJJJbJK', 'jJJJJJJJKK', 'jJJJJJJJKK'],
  track: ['jJJAnnAJJK', 'jjJJJAJJJK', 'jJJJJAJJJK', 'jJJJJAJJKK', 'jJJJJAJJJK', 'jJJJJAJJKK', 'jJJJJAJJKK', 'KKKKKAKKKD'],
  polo: ['jJAAnnAAJK', 'jJJJAAJJJK', 'jJJJJbJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  shirt: ['jJWWnnWWJK', 'jJJJWWJJJK', 'jJKKJbJJJK', 'jJJJJJJJKK', 'jJJJJbJJJK', 'jJJJJJJJKK', 'jJJJJbJJKK', 'KKKKKKKKKD'],
  puffer: ['jJJJnnJJJK', 'jjJJJAJJJK', 'KKKKKAKKKD', 'jjJJJAJJJK', 'KKKKKAKKKD', 'jjJJJAJJJK', 'KKKKKAKKKD', 'jJJJJAJJJK'],
  vest: ['WWWWnnWWWW', 'jJJWAAWJJK', 'jJJJAAJJJK', 'jJJJJJJJKK', 'jKJJJJJJKK', 'jJJJJJJJKK', 'jJJJKJJJKK', 'KKKKKKKKKD'],
  leather: ['jjJInnIJJK', 'jJJIIIIJJK', 'jjJJIIJJKK', 'jJJJIAJJJK', 'jJJJJAJJKK', 'jJJJJAJJJK', 'jJJJJAJJKK', 'DDDDDDDDDD'],
  blazer: ['jJIInnIIJK', 'jJJIIIIJJK', 'jJAJIIJJJK', 'jJJJJJJJKK', 'jJJJJbJJJK', 'jJJJJJJJKK', 'jJJJJbJJJK', 'KKKKKKKKKD'],
  trench: ['jJIInnIIJK', 'jjJIIIIJKK', 'jJbJIIJbJK', 'jJJJJJJJKK', 'jJbJJJJbJK', 'DDDDADDDDD', 'jJJJJJJJKK', 'jJJJKJJJKK'],
  knit: ['jJWWnnWWJK', 'jJJJWWJJJK', 'jJJJJJJJJK', 'jJKJJKJJKK', 'jJJJJJJJJK', 'jJKJJKJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  scarf_coat: ['jJIInnIIJK', 'jJJIIIIJJK', 'jJJJIIJJJK', 'jJbJJJJbJK', 'jJJJJJJJKK', 'jJbJJJJbJK', 'jJJJJJJJKK', 'jJJJJJJJKK'],
  cardigan: ['jJIInnIIJK', 'jJJIIIIJJK', 'jJAIIIIJJK', 'jJJIIIIJKK', 'jJAIIIIJJK', 'jJJIIIIJKK', 'jJAIIIIJKK', 'KKKIIIIKKD'],
};

const TORSO_BACK: Readonly<Record<SdTorsoStyle, readonly string[]>> = {
  jersey: ['jJJJAAJJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  suit: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'KKKKKKKKKD'],
  tux: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'KKKKKKKKKD'],
  coat: ['jJJIIIIJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJKK'],
  track: ['jJJJAAJJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  polo: ['jJJAAAAJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  shirt: ['jJJWWWWJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  puffer: ['jJJJJJJJJK', 'jjJJJJJJJK', 'KKKKKKKKKD', 'jjJJJJJJJK', 'KKKKKKKKKD', 'jjJJJJJJJK', 'KKKKKKKKKD', 'jJJJJJJJJK'],
  vest: ['WWWWWWWWWW', 'jJJJJJJJJK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jKJJJJJJKK', 'jJJJJJJJKK', 'jJJJKJJJKK', 'KKKKKKKKKD'],
  leather: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'DDDDDDDDDD'],
  blazer: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'KKKKKKKKKD'],
  trench: ['jJJJDDJJJK', 'jjJJJJJJKK', 'jJJJJJJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'DDDDADDDDD', 'jJJJJKJJKK', 'jJJJJKJJKK'],
  knit: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJKJJKJJKK', 'jJJJJJJJJK', 'jJKJJKJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
  scarf_coat: ['jJJJJJJJJK', 'jjJJJJJJJK', 'jJJJJJJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJJK', 'jJJJJKJJKK', 'jJJJJKJJKK'],
  cardigan: ['jJJJDDJJJK', 'jjJJJJJJJK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJJK', 'jJJJJJJJKK', 'jJJJJJJJKK', 'KKKKKKKKKD'],
};

/** Side view (facing right): the chest column of the top three rows. */
const TORSO_SIDE_FRONT_EDGE: Readonly<Record<SdTorsoStyle, readonly string[]>> = {
  jersey: ['A', 'J', 'J'],
  suit: ['I', 'A', 'A'],
  tux: ['W', 'O', 'W'],
  coat: ['I', 'I', 'b'],
  track: ['A', 'A', 'A'],
  polo: ['A', 'A', 'b'],
  shirt: ['W', 'b', 'J'],
  puffer: ['J', 'A', 'K'],
  vest: ['W', 'A', 'J'],
  leather: ['I', 'I', 'A'],
  blazer: ['I', 'I', 'b'],
  trench: ['I', 'b', 'J'],
  knit: ['W', 'J', 'J'],
  scarf_coat: ['I', 'I', 'b'],
  cardigan: ['I', 'I', 'A'],
};

const LONG_COATS = new Set<SdTorsoStyle>(['coat', 'trench', 'scarf_coat', 'puffer']);

/** Stretches / squeezes an 8-row torso pattern to the height tier (S 7, M 8, L 9). */
function fitTorsoRows(rows: readonly string[], n: number): readonly string[] {
  if (n === rows.length) return rows;
  if (n < rows.length) {
    const drop = rows.length - n;
    return rows.filter((_, i) => !(i >= 3 && i < 3 + drop));
  }
  const out = rows.slice(0, 4);
  for (let i = 0; i < n - rows.length; i += 1) out.push(rows[4]);
  return out.concat(rows.slice(4));
}

function torsoTone(ch: string, spec: SdBodySpec): string | null {
  const { top, skin } = spec;
  switch (ch) {
    case 'j':
      return top.hi;
    case 'J':
      return top.base;
    case 'K':
      return top.sh;
    case 'D':
      return top.deep;
    case 'I':
      return spec.inner;
    case 'A':
      return spec.accent;
    case 'W':
      return spec.torso === 'vest' ? (spec.sleeve?.base ?? '#f1f5f9') : '#f8fafc';
    case 'O':
      return '#0b0e14';
    case 'n':
      return skin.sh;
    case 'b':
      return mixSdArtHex(top.base, '#eef2f7', 0.55);
    default:
      return null;
  }
}

/** 3x5 shirt digits for the back of kits. */
const DIGITS: readonly (readonly string[])[] = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '.##', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '..#', '.#.', '.#.'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
];

export interface SdFigureLayout {
  /** Head box origin x (torso = ox+3 .. ox+12, arms ox+1..2 / ox+13..14). */
  readonly ox: number;
  /** First torso row (collar). The head box sits 14 rows above. */
  readonly torsoTop: number;
  readonly torsoRows: number;
}

export interface SdFigureFrame {
  /** 0..3 walk cycle (1 / 3 = steps). */
  readonly frame: number;
  /** Bottom row of the shoes (sole). */
  readonly footY: number;
  readonly pose?: SdArmPose;
}

function set2(t: SdPaintTarget, x: number, y: number, a: string, b: string): void {
  t.set(x, y, a);
  t.set(x + 1, y, b);
}

function handRamp(spec: SdBodySpec): SdArtRamp {
  return spec.glove ? sdRampFromBase(spec.glove) : spec.skin;
}

/** Front / back arms. `dy` lifts a hand on walk steps; poses replace the arms. */
function paintArms(
  t: SdPaintTarget,
  L: SdFigureLayout,
  spec: SdBodySpec,
  dyL: number,
  dyR: number,
  pose: SdArmPose,
): void {
  const bx = L.ox + 3;
  const sl = spec.sleeve ?? spec.top;
  const T = L.torsoTop;
  const armRows = L.torsoRows - 2;
  const sleeveRows = spec.shortSleeve ? Math.max(2, Math.floor(armRows / 2)) : armRows;
  const hand = handRamp(spec);

  const paintArm = (x: number, lit: boolean, dy: number) => {
    for (let r = 0; r < armRows; r += 1) {
      const y = T + 1 + r + dy;
      if (r < sleeveRows) {
        const cuff = !spec.shortSleeve && r === armRows - 1;
        if (lit) set2(t, x, y, cuff ? sl.sh : sl.hi, cuff ? sl.deep : sl.sh);
        else set2(t, x, y, cuff ? sl.sh : sl.base, cuff ? sl.deep : sl.sh);
      } else if (r === sleeveRows && spec.shortSleeve) {
        set2(t, x, y, lit ? sl.sh : sl.sh, sl.deep);
      } else {
        set2(t, x, y, spec.skin.base, spec.skin.sh);
      }
    }
    set2(t, x, T + 1 + armRows + dy, lit ? hand.hi : hand.base, hand.sh);
  };

  if (pose === 'down') {
    paintArm(bx - 2, true, dyL);
    paintArm(bx + 10, false, dyR);
    return;
  }

  const sleeveC = (k: number) => (spec.shortSleeve && k >= 2 ? spec.skin.base : sl.base);
  const sleeveS = (k: number) => (spec.shortSleeve && k >= 2 ? spec.skin.sh : sl.sh);
  /** Raised arm: hand on top, `n` sleeve rows down to the shoulder (k = distance from shoulder). */
  const raised = (x: number, topY: number, n: number) => {
    set2(t, x, topY, hand.hi, hand.base);
    set2(t, x, topY + 1, hand.base, hand.sh);
    for (let r = 0; r < n; r += 1) set2(t, x, topY + 2 + r, sleeveC(n - 1 - r), sleeveS(n - 1 - r));
  };
  const shoulderL = () => {
    for (let x = bx - 6; x <= bx - 1; x += 1) t.set(x, T, x === bx - 6 ? sl.hi : sl.base);
  };
  const shoulderR = () => {
    for (let x = bx + 10; x <= bx + 15; x += 1) t.set(x, T, x === bx + 15 ? sl.sh : sl.base);
  };
  if (pose === 'arms_up_cheer') {
    raised(bx - 6, T - 11, 10);
    raised(bx + 14, T - 11, 10);
    shoulderL();
    shoulderR();
  } else if (pose === 'fist_pump') {
    for (let r = 0; r < 3; r += 1) set2(t, bx - 2, T + 1 + r, sl.hi, sl.sh);
    set2(t, bx - 2, T + 4, sleeveC(3), sleeveS(3));
    set2(t, bx - 1, T + 5, hand.hi, hand.base);
    raised(bx + 14, T - 10, 9);
    shoulderR();
  } else if (pose === 'arms_crossed_smug') {
    for (let r = 0; r < 2; r += 1) {
      set2(t, bx - 2, T + 1 + r, sl.hi, sl.sh);
      set2(t, bx + 10, T + 1 + r, sl.base, sl.sh);
    }
    for (let x = bx - 1; x <= bx + 10; x += 1) {
      t.set(x, T + 3, sleeveC(3));
      t.set(x, T + 4, sleeveS(3));
    }
    set2(t, bx + 1, T + 3, hand.hi, hand.base);
    set2(t, bx + 7, T + 3, hand.hi, hand.base);
  } else if (pose === 'hands_on_head_despair') {
    raised(bx - 6, T - 9, 8);
    raised(bx + 14, T - 9, 8);
    shoulderL();
    shoulderR();
  }
}

function paintBib(t: SdPaintTarget, bx: number, top: number, rows: number, bib: SdArtRamp): void {
  for (let r = 1; r < rows - 1; r += 1) {
    for (let i = 1; i <= 8; i += 1) {
      const edge = i === 1 || i === 8;
      t.set(bx + i, top + r, r === 1 ? bib.sh : edge ? bib.sh : (i + r) % 3 === 0 ? bib.hi : bib.base);
    }
  }
}

function paintTorso(t: SdPaintTarget, L: SdFigureLayout, spec: SdBodySpec, view: 'front' | 'back'): void {
  const bx = L.ox + 3;
  const src = view === 'front' ? TORSO_FRONT[spec.torso] : TORSO_BACK[spec.torso];
  const rows = fitTorsoRows(src, L.torsoRows);
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    for (let i = 0; i < row.length; i += 1) {
      // softly tapered waist on female cuts
      if (spec.female && (i === 0 || i === 9) && r >= rows.length - 3 && r < rows.length - 1) continue;
      const c = torsoTone(row[i], spec);
      if (c) t.set(bx + i, L.torsoTop + r, c);
    }
  }
  if (spec.bib) paintBib(t, bx, L.torsoTop, rows.length, spec.bib);
  if (view === 'back' && spec.torso === 'jersey' && spec.number !== undefined && !spec.bib) {
    const col = spec.numberColor ?? '#f8fafc';
    const n = Math.max(1, Math.min(99, Math.round(spec.number)));
    const digits = n >= 10 ? [Math.floor(n / 10), n % 10] : [n];
    const startX = digits.length === 2 ? bx + 1 : bx + 3;
    const glyphRows = Math.min(5, L.torsoRows - 2);
    digits.forEach((d, k) => {
      const glyph = DIGITS[d];
      for (let gy = 0; gy < glyphRows; gy += 1) {
        const srcRow = glyphRows < 5 && gy >= 2 ? gy + (5 - glyphRows) : gy;
        for (let gx = 0; gx < 3; gx += 1) {
          if (glyph[srcRow][gx] === '#') t.set(startX + k * 4 + gx, L.torsoTop + 1 + gy, col);
        }
      }
    });
  }
  if (spec.scarf) {
    const { main, stripe } = spec.scarf;
    const dark = mixSdArtHex(main, '#1c1534', 0.28);
    for (let x = bx + 1; x <= bx + 8; x += 1) {
      t.set(x, L.torsoTop, x === bx + 1 ? mixSdArtHex(main, '#ffffff', 0.2) : main);
      if (view === 'front') t.set(x, L.torsoTop + 1, dark);
    }
    if (view === 'front') {
      for (let r = 2; r <= 5; r += 1) {
        t.set(bx + 6, L.torsoTop + r, r === 5 ? stripe : main);
        t.set(bx + 7, L.torsoTop + r, r === 5 ? stripe : dark);
      }
    }
  }
}

/** Legs + shoes for front / back views. The shoe sole always sits on `footY`. */
function paintLegsFront(
  t: SdPaintTarget,
  L: SdFigureLayout,
  spec: SdBodySpec,
  footY: number,
  liftL: number,
  liftR: number,
): void {
  const bx = L.ox + 3;
  const top = L.torsoTop + L.torsoRows;
  const b = spec.bottom;
  const shoe = spec.shoe;
  const sole = spec.shoes === 'boot' || spec.shoes === 'sneaker' ? mixSdArtHex(shoe.sh, '#94a3b8', 0.25) : shoe.deep;
  const paintShoe = (x: number, w: number, lift: number) => {
    const y = footY - 1 - lift;
    for (let i = 0; i < w; i += 1) {
      t.set(x + i, y, i === 1 ? shoe.hi : i === w - 1 ? shoe.sh : shoe.base);
      t.set(x + i, y + 1, i === 0 || i === w - 1 ? shoe.deep : sole);
    }
    if (spec.shoes === 'boot') t.set(x + w - 2, y, spec.accent);
  };
  const legBottom = (lift: number) => footY - 2 - lift;

  if (spec.legs === 'kit') {
    const sock = spec.sock ?? sdRampFromBase('#f8fafc');
    for (let i = 0; i < 10; i += 1) t.set(bx + i, top, i === 0 ? b.hi : i >= 8 ? b.sh : b.base);
    for (let i = 0; i < 10; i += 1) t.set(bx + i, top + 1, i === 4 || i === 5 ? b.deep : i === 0 ? b.hi : i >= 8 ? b.sh : b.base);
    for (const [x0, lift, left] of [[bx, liftL, true], [bx + 6, liftR, false]] as const) {
      const lb = legBottom(lift);
      for (let i = 0; i < 4; i += 1) t.set(x0 + i, top + 2, i === 0 && left ? b.hi : i === 3 ? b.sh : b.base);
      const lx = left ? x0 + 1 : x0;
      for (let y = top + 3; y <= lb; y += 1) {
        const fromSole = lb - y;
        if (fromSole < 4) {
          const band = fromSole === 3;
          t.set(lx, y, band ? spec.accent : sock.hi);
          t.set(lx + 1, y, band ? spec.accent : sock.base);
          t.set(lx + 2, y, band ? mixSdArtHex(spec.accent, '#1c1534', 0.3) : sock.sh);
        } else {
          t.set(lx, y, spec.skin.hi);
          t.set(lx + 1, y, spec.skin.base);
          t.set(lx + 2, y, spec.skin.sh);
        }
      }
      paintShoe(x0, 4, lift);
    }
    return;
  }

  if (spec.legs === 'skirt') {
    const skirtRows = 4;
    for (let r = 0; r < skirtRows; r += 1) {
      const flare = r >= 2 ? 1 : 0;
      for (let i = -flare; i < 10 + flare; i += 1) {
        const pleat = r >= 1 && (i === 3 || i === 6);
        const hem = r === skirtRows - 1;
        const c = hem ? (i <= 0 ? b.base : b.sh) : i <= 0 ? b.hi : i >= 9 ? b.sh : pleat ? b.sh : b.base;
        t.set(bx + i, top + r, c);
      }
    }
    for (const [x0, lift] of [[bx + 2, liftL], [bx + 6, liftR]] as const) {
      for (let y = top + skirtRows; y <= legBottom(lift); y += 1) {
        t.set(x0, y, spec.skin.base);
        t.set(x0 + 1, y, spec.skin.sh);
      }
      paintShoe(x0 - 1, 3, lift);
    }
    return;
  }

  // trousers: hip row, two creased legs, crisp hem
  for (let i = 0; i < 10; i += 1) t.set(bx + i, top, i === 0 ? b.hi : i >= 8 ? b.sh : b.base);
  for (const [x0, lift, left] of [[bx, liftL, true], [bx + 6, liftR, false]] as const) {
    const lb = legBottom(lift);
    for (let y = top + 1; y <= lb; y += 1) {
      const hem = y === lb;
      t.set(x0, y, hem ? b.sh : left ? b.hi : b.base);
      t.set(x0 + 1, y, hem ? b.sh : b.base);
      t.set(x0 + 2, y, hem ? b.deep : left ? b.base : b.sh);
      t.set(x0 + 3, y, hem ? b.deep : b.sh);
    }
    paintShoe(x0, 4, lift);
  }
}

function paintCoatTail(t: SdPaintTarget, L: SdFigureLayout, spec: SdBodySpec, view: SdView): void {
  const n = spec.coatLen ?? 0;
  if (n <= 0) return;
  const top = L.torsoTop + L.torsoRows;
  const bx = L.ox + 3;
  const { top: c } = spec;
  for (let r = 0; r < n; r += 1) {
    const hem = r === n - 1;
    if (view === 'side') {
      for (let i = 1; i <= 8; i += 1) t.set(bx + i, top + r, hem ? c.sh : i === 1 ? c.hi : i >= 7 ? c.sh : c.base);
      continue;
    }
    for (let i = 0; i < 10; i += 1) {
      const slit = r >= 1 && (view === 'front' ? i === 4 || i === 5 : i === 5);
      t.set(bx + i, top + r, slit ? c.deep : hem ? c.sh : i === 0 ? c.hi : i >= 8 ? c.sh : c.base);
    }
  }
}

/** Front or back figure body (legs, torso, arms) — paint the head afterwards. */
export function paintSdBodyFrontBack(
  t: SdPaintTarget,
  L: SdFigureLayout,
  spec: SdBodySpec,
  view: 'front' | 'back',
  f: SdFigureFrame,
): void {
  const stepL = f.frame === 1;
  const stepR = f.frame === 3;
  paintLegsFront(t, L, spec, f.footY, stepL ? 1 : 0, stepR ? 1 : 0);
  paintTorso(t, L, spec, view);
  paintCoatTail(t, L, spec, view);
  // the arm opposite the stepping leg swings forward (reads as 1px shorter)
  paintArms(t, L, spec, stepR ? -1 : 0, stepL ? -1 : 0, f.pose ?? 'down');
}

/** Side figure body facing right (mirror the canvas for left). */
export function paintSdBodySide(t: SdPaintTarget, L: SdFigureLayout, spec: SdBodySpec, f: SdFigureFrame): void {
  const bx = L.ox + 3;
  const top = L.torsoTop + L.torsoRows;
  const b = spec.bottom;
  const shoe = spec.shoe;
  const stride = f.frame === 1 ? 2 : f.frame === 3 ? -2 : 0;
  const lb = f.footY - 2;
  const legs: readonly (readonly [number, boolean])[] = [
    [bx + 3 - stride, false],
    [bx + 4 + stride, true],
  ];
  for (const [x0, near] of legs) {
    const dim = (c: string) => (near ? c : mixSdArtHex(c, '#1c1534', 0.3));
    if (spec.legs === 'kit') {
      const sock = spec.sock ?? sdRampFromBase('#f8fafc');
      for (let y = top; y <= lb; y += 1) {
        const k = y - top;
        const fromSole = lb - y;
        if (k <= 2) {
          t.set(x0 - 1, y, dim(k === 0 ? b.hi : b.base));
          t.set(x0, y, dim(b.base));
          t.set(x0 + 1, y, dim(b.base));
          t.set(x0 + 2, y, dim(b.sh));
        } else if (fromSole < 4) {
          const band = fromSole === 3;
          t.set(x0, y, dim(band ? spec.accent : sock.hi));
          t.set(x0 + 1, y, dim(band ? spec.accent : sock.sh));
        } else {
          t.set(x0, y, dim(spec.skin.base));
          t.set(x0 + 1, y, dim(spec.skin.sh));
        }
      }
    } else if (spec.legs === 'skirt') {
      for (let y = top + 3; y <= lb; y += 1) {
        t.set(x0, y, dim(spec.skin.base));
        t.set(x0 + 1, y, dim(spec.skin.sh));
      }
    } else {
      for (let y = top; y <= lb; y += 1) {
        t.set(x0, y, dim(y === lb ? b.sh : b.hi));
        t.set(x0 + 1, y, dim(y === lb ? b.sh : b.base));
        t.set(x0 + 2, y, dim(y === lb ? b.deep : b.sh));
      }
    }
    const w = spec.legs === 'skirt' ? 3 : 4;
    for (let i = 0; i < w; i += 1) {
      t.set(x0 + i, lb + 1, dim(i === 1 ? shoe.hi : shoe.base));
      t.set(x0 + i, lb + 2, dim(i === w - 1 ? shoe.deep : mixSdArtHex(shoe.sh, '#94a3b8', spec.shoes === 'dress' || spec.shoes === 'flat' ? 0 : 0.25)));
    }
  }
  if (spec.legs === 'skirt') {
    for (let r = 0; r < 4; r += 1) {
      const x0 = bx + 1 - (r >= 2 ? 1 : 0);
      const x1 = bx + 8 + (r >= 2 ? 1 : 0);
      for (let x = x0; x <= x1; x += 1) t.set(x, top + r, r === 3 ? b.sh : x === x0 ? b.hi : x === x1 || (x - x0) % 3 === 2 ? b.sh : b.base);
    }
  } else {
    for (let x = bx + 1; x <= bx + 8; x += 1) t.set(x, top, x === bx + 1 ? b.hi : x >= bx + 7 ? b.sh : b.base);
  }

  // torso (8 wide, chest on the right)
  const rows = L.torsoRows;
  const edge = TORSO_SIDE_FRONT_EDGE[spec.torso];
  const long = LONG_COATS.has(spec.torso);
  for (let r = 0; r < rows; r += 1) {
    const last = r === rows - 1;
    for (let i = 0; i < 8; i += 1) {
      let ch = i === 0 ? 'j' : i >= 6 ? 'K' : 'J';
      if (last && !long) ch = i === 7 ? 'D' : 'K';
      if (spec.torso === 'puffer' && (r === 2 || r === 4 || r === 6)) ch = i === 7 ? 'D' : 'K';
      if (spec.torso === 'trench' && r === rows - 3) ch = 'D';
      if (i === 7 && r < edge.length) ch = edge[r];
      const c = torsoTone(ch, spec);
      if (c) t.set(bx + 1 + i, L.torsoTop + r, c);
    }
  }
  if (spec.bib) {
    for (let r = 1; r < rows - 1; r += 1) {
      for (let i = 2; i <= 7; i += 1) t.set(bx + 1 + i, L.torsoTop + r, r === 1 ? spec.bib.sh : spec.bib.base);
    }
  }
  if (spec.scarf) {
    for (let i = 2; i <= 7; i += 1) t.set(bx + 1 + i, L.torsoTop, spec.scarf.main);
    for (let r = 1; r <= 4; r += 1) t.set(bx + 8, L.torsoTop + r, r === 4 ? spec.scarf.stripe : spec.scarf.main);
  }
  paintCoatTail(t, L, spec, 'side');

  // near arm swings against the near leg
  const sl = spec.sleeve ?? spec.top;
  const hand = handRamp(spec);
  const armRows = L.torsoRows - 2;
  const sleeveRows = spec.shortSleeve ? Math.max(2, Math.floor(armRows / 2)) : armRows;
  const swing = -Math.sign(stride);
  const contour = mixSdArtHex(spec.top.deep, SD_ART_OUTLINE, 0.5);
  for (let r = 0; r < armRows; r += 1) {
    const dx = r >= armRows - 2 ? swing * (r - (armRows - 3)) : 0;
    const x = bx + 3 + dx;
    const y = L.torsoTop + 1 + r;
    // 1px contour behind the arm so it reads against the torso
    if (r > 0) t.set(x - 1, y, contour);
    if (r < sleeveRows) {
      t.set(x, y, sl.hi);
      t.set(x + 1, y, sl.base);
      t.set(x + 2, y, sl.sh);
    } else if (r === sleeveRows) {
      t.set(x, y, sl.sh);
      t.set(x + 1, y, sl.sh);
      t.set(x + 2, y, sl.deep);
    } else {
      t.set(x, y, spec.skin.hi);
      t.set(x + 1, y, spec.skin.base);
      t.set(x + 2, y, spec.skin.sh);
    }
  }
  const hx = bx + 3 + swing * 2;
  const hy = L.torsoTop + 1 + armRows;
  t.set(hx - 1, hy, contour);
  t.set(hx, hy, hand.hi);
  t.set(hx + 1, hy, hand.base);
  t.set(hx + 2, hy, hand.sh);
  t.set(hx, hy + 1, contour);
  t.set(hx + 1, hy + 1, contour);
}

// ---------------------------------------------------------------------------
// Bust (dialogue close-up, academy portrait)
// ---------------------------------------------------------------------------

/**
 * Head-and-shoulders bust under the shared head: `cx` is the left of the two
 * centre columns, `chinY` the head's chin row. Paint the head afterwards.
 */
export function paintSdBust(t: SdPaintTarget, cx: number, chinY: number, bottomY: number, spec: SdBodySpec): void {
  const { top, skin } = spec;
  for (let y = chinY - 1; y <= chinY + 1; y += 1) {
    t.set(cx - 2, y, skin.sh);
    t.set(cx - 1, y, skin.base);
    t.set(cx, y, skin.base);
    t.set(cx + 1, y, skin.sh);
    t.set(cx + 2, y, skin.sh);
  }
  const s = chinY + 2;
  for (let y = s; y <= bottomY; y += 1) {
    const k = y - s;
    const half = Math.min(11, 6 + k * 2);
    const x0 = cx + 1 - half;
    const x1 = cx + half;
    for (let x = x0; x <= x1; x += 1) {
      const rel = x - x0;
      const w = x1 - x0;
      let c = rel <= 1 ? top.hi : rel >= w - 1 ? top.sh : top.base;
      if (k === 0 && rel > 1 && rel < w - 1) c = top.hi;
      if (k >= 3 && (x === cx - 6 || x === cx + 7)) c = top.sh;
      t.set(x, y, c);
    }
  }
  switch (spec.torso) {
    case 'jersey':
    case 'track':
      for (let i = 0; i < 3; i += 1) {
        t.set(cx - 2 + i, s + i, spec.accent);
        t.set(cx + 3 - i, s + i, spec.accent);
      }
      t.set(cx, s, skin.sh);
      t.set(cx + 1, s, skin.sh);
      t.set(cx, s + 1, skin.sh);
      t.set(cx + 1, s + 1, skin.deep);
      if (spec.torso === 'track') for (let y = s + 3; y <= bottomY; y += 1) t.set(cx + 1, y, spec.accent);
      else {
        t.set(cx + 5, s + 3, spec.accent);
        t.set(cx + 5, s + 4, mixSdArtHex(spec.accent, '#1c1534', 0.3));
      }
      break;
    case 'polo':
      for (let i = 0; i < 2; i += 1) {
        t.set(cx - 2 + i, s + i, spec.accent);
        t.set(cx - 3 + i, s + i, spec.accent);
        t.set(cx + 3 - i, s + i, spec.accent);
        t.set(cx + 4 - i, s + i, spec.accent);
      }
      t.set(cx, s, skin.sh);
      t.set(cx + 1, s, skin.sh);
      for (let y = s + 2; y <= Math.min(bottomY, s + 4); y += 1) t.set(cx + 1, y, top.sh);
      break;
    default: {
      const white = spec.torso === 'tux' || spec.torso === 'shirt' || spec.torso === 'vest' || spec.torso === 'knit';
      const inner = white ? '#f8fafc' : spec.inner;
      for (let i = 0; i < 6 && s + i <= bottomY; i += 1) {
        const w = Math.max(0, 3 - Math.floor(i / 2));
        for (let x = cx + 1 - w; x <= cx + w; x += 1) t.set(x, s + i, inner);
        if (w > 0) {
          t.set(cx - w, s + i, top.sh);
          t.set(cx + w + 1, s + i, top.sh);
        }
      }
      if (spec.torso === 'suit' || spec.torso === 'vest' || spec.torso === 'shirt' || spec.torso === 'blazer') {
        if (spec.torso !== 'blazer') {
          for (let y = s; y <= bottomY; y += 1) {
            t.set(cx, y, y === s ? mixSdArtHex(spec.accent, '#ffffff', 0.2) : spec.accent);
            t.set(cx + 1, y, mixSdArtHex(spec.accent, '#1c1534', 0.3));
          }
        }
      } else if (spec.torso === 'tux') {
        for (let x = cx - 1; x <= cx + 2; x += 1) t.set(x, s + 1, '#0b0e14');
      }
      t.set(cx, s - 1, skin.sh);
      t.set(cx + 1, s - 1, skin.sh);
      break;
    }
  }
  if (spec.bib) {
    for (let y = s + 3; y <= bottomY; y += 1) {
      for (let x = cx - 4; x <= cx + 5; x += 1) t.set(x, y, y === s + 3 ? spec.bib.sh : (x + y) % 3 === 0 ? spec.bib.hi : spec.bib.base);
    }
  }
  if (spec.scarf) {
    const dark = mixSdArtHex(spec.scarf.main, '#1c1534', 0.28);
    for (let x = cx - 4; x <= cx + 5; x += 1) {
      t.set(x, s, spec.scarf.main);
      t.set(x, s + 1, dark);
    }
    for (let y = s + 2; y <= Math.min(bottomY, s + 6); y += 1) {
      t.set(cx + 2, y, y === s + 6 ? spec.scarf.stripe : spec.scarf.main);
      t.set(cx + 3, y, y === s + 6 ? spec.scarf.stripe : dark);
    }
  }
}
