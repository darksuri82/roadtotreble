/**
 * v15.3 the coaches' faces, laid over the drawn heads the way the players' are. Rows and columns are the head
 * sheet's own: the head joint is column 17, row 20. He has long eyes under a straight heavy brow and a cut
 * jaw, she has large bright eyes, a fine brow, hardly a nose and a small full mouth.
 */
import type { PlayerBeardStyleId } from '../types/appearance';
import type { ManagerHairStyleId } from '../types/game';
import type { ManagerRigExpression, ManagerRigFaceAccent } from './clubhouseManagerRig';
import { HERO_HEAD_CX, HERO_HEAD_CY, HERO_HEAD_W } from './pitchHeroHeadArt';
import { HERO_LINE, luminance, mix } from './pitchHeroSpriteRig';
import type { HeroRamp } from './pitchHeroSpriteRig';

export interface ManagerFaceInput {
  readonly female: boolean;
  readonly view: 'front' | 'side';
  readonly expression: ManagerRigExpression;
  readonly accent: ManagerRigFaceAccent;
  readonly skin: HeroRamp;
  readonly hair: HeroRamp;
  readonly blush: number;
  readonly hairStyle: ManagerHairStyleId;
  readonly beard?: PlayerBeardStyleId;
  /** the colour of a pair of glasses */
  readonly glasses?: number;
}

export interface ManagerFace {
  /** on the skin only: a fringe or a temple covers it */
  readonly on: ReadonlyMap<number, number>;
  /** over everything: glasses, tears, earrings */
  readonly over: ReadonlyMap<number, number>;
}

/** Hair that leaves the lobe of the ear free. */
const EAR_SHOWS: ReadonlySet<ManagerHairStyleId> = new Set(['ponytail', 'updo_bun', 'twintail', 'braid', 'pixie']);

type Rows = readonly (readonly [y: number, letters: string])[];
type Mood = 'calm' | 'joy' | 'shock' | 'sad' | 'glare' | 'hope';

/** Large eyes under a lash line that runs out past the corner, the light caught high in the iris. */
const HER_EYES: Readonly<Record<Mood, Rows>> = {
  calm: [[14, '.BBBB.'], [15, 'b.....'], [17, '.LLLL.'], [18, 'LLKoKL'], [19, '.wKKKw'], [20, '.gIKIg'], [21, '..iIi.'], [22, 'q.ss..'], [23, 'qqq...']],
  joy: [[13, '.BBBB.'], [14, 'b.....'], [18, '..LLL.'], [19, '.LLsLL'], [20, 'LL...L'], [22, 'rrr...'], [23, 'rrr...']],
  shock: [[12, '.BBBB.'], [13, 'b.....'], [16, '..LLL.'], [17, '.LLLLL'], [18, 'LwKoKw'], [19, '.wKKKw'], [20, '.wIKIw'], [21, '..iIi.']],
  sad: [[13, '....BB'], [14, '.BBB..'], [17, '..sSS.'], [18, '.LLLLL'], [19, 'LgKKKg'], [20, '..IiI.'], [21, '..sss.'], [23, '.qqq..']],
  glare: [[14, 'BB....'], [15, '.BBBB.'], [16, '....BB'], [17, 'LLLL..'], [18, '.LLLLL'], [19, '.wKKKw'], [20, '..IiI.'], [21, '..sss.']],
  hope: [[13, '.BBBB.'], [14, 'b.....'], [17, '.LLLL.'], [18, 'LLoKoL'], [19, '.wKKKw'], [20, '.wIoIw'], [21, '..iIi.'], [22, 'rrr...'], [23, 'rrr...']],
};
const HER_WINK: Rows = [[14, '.BBBB.'], [15, 'b.....'], [19, 'L....L'], [20, 'LLLLL.'], [22, 'rrr...'], [23, 'rrr...']];

/** Long eyes set close under a straight heavy brow. */
const HIS_EYES: Readonly<Record<Mood, Rows>> = {
  calm: [[14, 'BBBB..'], [15, '.BBBBB'], [17, 'LLLLL.'], [18, '.wKKwL'], [19, '..KIg.'], [20, '..sss.']],
  joy: [[13, 'BBBB..'], [14, '.BBBBB'], [17, '..LLL.'], [18, '.LLsLL'], [19, 'L.....'], [20, '..SS..']],
  shock: [[12, 'BBBBB.'], [13, '.BBBBB'], [16, '.LLLL.'], [17, 'LwKKwL'], [18, '.wKKw.'], [19, '.gIIg.'], [20, '..ss..']],
  sad: [[14, '...BBB'], [15, 'BBBBB.'], [17, '..sSS.'], [18, 'LLLLLL'], [19, '..KIg.'], [20, '..SSs.']],
  glare: [[14, 'BBB...'], [15, 'BBBBB.'], [16, '..BBBB'], [17, 'LLLLLL'], [18, '.wKKwL'], [19, '..KIg.'], [20, '.SDDSs']],
  hope: [[13, 'BBBB..'], [14, '.BBBBB'], [16, '.LLLL.'], [17, 'LwKKwL'], [18, '.wKKw.'], [19, '..IIg.'], [20, '..sss.']],
};
const HIS_WINK: Rows = [[14, 'BBBB..'], [15, '.BBBBB'], [18, 'L....L'], [19, '.LLLL.'], [20, '..ss..']];

type SideMood = Exclude<Mood, 'hope'>;
type SideRows = readonly (readonly [y: number, x: number, letters: string])[];
const HER_SIDE: Readonly<Record<SideMood, SideRows>> = {
  calm: [[14, 21, 'BBB'], [15, 20, 'b'], [17, 20, 'LLLL'], [18, 19, 'LLKoL'], [19, 20, 'wKK'], [20, 20, 'gIK'], [21, 21, 'iI'], [22, 18, 'qqq'], [23, 18, 'qqq']],
  joy: [[13, 21, 'BBB'], [18, 21, 'LL'], [19, 20, 'LLLL'], [20, 19, 'L'], [22, 18, 'rrr'], [23, 18, 'rrr']],
  shock: [[12, 21, 'BBB'], [16, 20, 'LLLL'], [17, 19, 'LwKoL'], [18, 20, 'wKK'], [19, 20, 'wIK'], [20, 21, 'iI']],
  sad: [[13, 22, 'BB'], [14, 20, 'BB'], [17, 21, 'SS'], [18, 19, 'LLLLL'], [19, 20, 'gKK'], [20, 21, 'IK']],
  glare: [[14, 20, 'BB'], [15, 21, 'BBB'], [17, 19, 'LLL'], [18, 20, 'LLoL'], [19, 20, 'wKK'], [20, 21, 'IK']],
};
const HIS_SIDE: Readonly<Record<SideMood, SideRows>> = {
  calm: [[14, 21, 'BBB'], [15, 21, 'BBBBB'], [17, 21, 'LLLL'], [18, 21, 'wKKL'], [19, 22, 'KI'], [20, 21, 'ss']],
  joy: [[13, 21, 'BBB'], [14, 21, 'BBBBB'], [17, 22, 'LLL'], [18, 21, 'LLsL'], [19, 20, 'L']],
  shock: [[12, 21, 'BBBBB'], [16, 21, 'LLLL'], [17, 21, 'wKK'], [18, 21, 'wKK'], [19, 22, 'II']],
  sad: [[14, 23, 'BBB'], [15, 21, 'BBB'], [17, 21, 'SSS'], [18, 21, 'LLLL'], [19, 22, 'KI']],
  glare: [[14, 21, 'BB'], [15, 21, 'BBBB'], [16, 23, 'BBB'], [17, 21, 'LLLL'], [18, 21, 'wKKL'], [19, 22, 'KI']],
};

const reversed = (s: string): string => [...s].reverse().join('');

export function drawManagerFace(o: ManagerFaceInput): ManagerFace {
  const S = o.skin;
  const H = o.hair;
  const her = o.female;
  const dark = luminance(S[3]) < 0.4;
  const white = dark ? 0xe9e5df : 0xfbfbfc;
  const iris = mix(H[2], her ? 0x6a3d24 : 0x4c3322, 0.62);
  const lip = her ? mix(0xc7415c, S[2], dark ? 0.12 : 0.22) : mix(S[2], 0xb35a52, 0.4);
  const ink: Readonly<Record<string, number>> = {
    B: mix(H[2], S[1], her ? 0.36 : 0.08),
    b: mix(mix(H[2], S[1], 0.3), S[3], 0.5),
    L: her ? mix(0x120b12, S[0], 0.12) : mix(HERO_LINE, S[0], 0.2),
    l: mix(S[1], S[3], 0.35),
    w: white,
    o: 0xffffff,
    g: mix(white, S[2], 0.35),
    K: mix(iris, 0x0e0a10, 0.74),
    I: mix(iris, 0x0e0a10, 0.22),
    i: mix(iris, 0xf0b27a, 0.42),
    s: mix(S[3], S[2], 0.6),
    S: S[2],
    D: S[1],
    a: S[3],
    h: S[4],
    r: mix(S[3], o.blush, dark ? 0.3 : 0.5),
    q: mix(S[3], o.blush, dark ? 0.16 : 0.26),
    M: her ? mix(lip, 0x5a1426, 0.32) : mix(S[1], 0x5e2028, 0.5),
    P: lip,
    p: mix(lip, her ? 0xffd3d6 : S[3], her ? 0.42 : 0.5),
    T: 0xfaf4ec,
    R: 0x6b1f28,
    t: 0xc4606a,
    G: 0x16181f,
    H: 0x56607a,
    F: 0x9fc0ea,
    c: 0x8fd4f5,
    C: 0xe4f7ff,
    y: 0xf3c84e,
    Y: 0xb8862a,
  };
  const on = new Map<number, number>();
  const over = new Map<number, number>();
  const row = (y: number, x: number, letters: string, to = on, flat?: number): void => {
    for (let i = 0; i < letters.length; i += 1) {
      const c = letters[i] === 'n' ? flat : ink[letters[i]];
      if (c !== undefined) to.set((y - 20 + HERO_HEAD_CY) * HERO_HEAD_W + (x + i - 17 + HERO_HEAD_CX), c);
    }
  };
  const joy = o.expression === 'celebrate';
  const shock = o.expression === 'shocked';
  const sad = o.expression === 'dejected';
  const glare = o.accent === 'glare';
  const shades = o.accent === 'shades';
  const hope = o.accent === 'hope';
  const fury = o.accent === 'fury';

  /** rows of one eye with its brow; drawn for his right eye, mirrored for the other */
  const eye = (rows: Rows, x: number, flip: boolean): void => {
    for (const [y, s] of rows) row(y, flip ? 34 - x - s.length + 1 : x, flip ? reversed(s) : s);
  };
  const eyes = (her ? HER_EYES : HIS_EYES)[joy ? 'joy' : shock ? 'shock' : sad ? 'sad' : hope ? 'hope' : glare || fury ? 'glare' : 'calm'];

  if (o.beard && o.beard !== 'none' && o.view === 'front') growBeard(o.beard, S, H, joy || shock || fury, (y, x, c) => row(y, x, 'n', on, c));
  if (o.view === 'front') {
    if (o.glasses !== undefined) {
      // thin round frames: the lids and the brows lie over them
      const rim = o.glasses;
      for (const x of [8, 19]) {
        row(16, x + 1, 'nnnnnn', on, rim);
        row(21, x + 1, 'nnnnnn', on, rim);
        for (let y = 17; y <= 20; y += 1) {
          row(y, x, 'n', on, rim);
          row(y, x + 7, 'n', on, rim);
        }
      }
      row(18, 16, 'nnn', on, rim);
      row(18, 7, 'n', on, rim);
      row(18, 27, 'n', on, rim);
    }
    row(12, 14, 'hhh');
    eye(eyes, 9, false);
    // a wink: the eye on the far side closes
    eye(o.accent === 'wink' ? (her ? HER_WINK : HIS_WINK) : eyes, 9, true);
    if (glare || fury) {
      // the frown pinches the skin between the brows
      row(14, 16, 's.s');
      row(15, 16, 'S.S');
    }
    if (her) {
      // hardly a nose: the light on its tip and a shade under it
      row(22, 17, 'h');
      row(23, 17, 'hs');
    } else {
      row(17, 19, 's');
      row(18, 19, 's');
      row(20, 17, 'h');
      row(21, 17, 'hs');
      row(22, 17, 'hs');
      row(23, 16, 'hhS');
      row(24, 16, 'sSs');
      // the cheekbones run down into the jaw
      row(22, 8, 'h');
      row(24, 8, 's');
      row(25, 8, 'ss');
      row(26, 9, 's');
      row(27, 10, 's');
      row(24, 25, 'S');
      row(25, 24, 'SS');
      row(26, 24, 'S');
    }
    if (her) {
      if (joy) {
        row(25, 14, 'M.....M');
        row(26, 14, 'MTTTTTM');
        row(27, 15, 'PTTTP');
        row(28, 16, 'PPP');
      } else if (shock) {
        row(25, 16, 'PPP');
        row(26, 15, 'PRRRP');
        row(27, 16, 'PtP');
      } else if (sad) {
        row(26, 16, 'MMM');
        row(27, 15, 'M.p.M');
      } else if (fury) {
        row(25, 15, 'MMMMM');
        row(26, 14, 'MTTTTTM');
        row(27, 14, 'MRtttRM');
        row(28, 15, 'PPPPP');
      } else if (glare) {
        row(26, 15, 'MMMMM');
        row(27, 14, 'M.PpP.M');
      } else if (hope) {
        row(25, 14, 's.....s');
        row(26, 15, 'MTTTM');
        row(27, 16, 'PpP');
      } else {
        // a small full mouth, the corners just lifting
        row(25, 14, 'p.....p');
        row(26, 15, 'PMMMP');
        row(27, 16, 'PpP');
      }
    } else if (joy) {
      row(25, 12, 's.........s');
      row(26, 13, 'MMMMMMMMM');
      row(27, 13, 'MTTTTTTTM');
      row(28, 14, 'MTTTTTM');
      row(29, 15, 'MMMMM');
    } else if (shock) {
      row(26, 15, 'MMMMM');
      row(27, 15, 'MRRRM');
      row(28, 15, 'MRtRM');
      row(29, 16, 'MMM');
    } else if (sad) {
      row(27, 15, 'MMMMM');
      row(28, 14, 'M.ppp.M');
    } else if (fury) {
      row(26, 14, 'MMMMMMM');
      row(27, 13, 'MTTTTTTTM');
      row(28, 13, 'MRRtttRRM');
      row(29, 14, 'MTTTTTM');
      row(30, 15, 'MMMMM');
    } else if (hope) {
      row(26, 13, 'M.......M');
      row(27, 14, 'MMMMMMM');
      row(28, 15, 'ppppp');
    } else if (glare) {
      row(27, 14, 'MMMMMMM');
      row(28, 13, 'M.ppppp.M');
      row(30, 15, 'sSSSs');
      // hard lines from the nose to the mouth
      row(24, 13, 's.......s');
      row(25, 12, 'S.........S');
    } else {
      // one corner lifts
      row(26, 20, 'M');
      row(27, 14, 'MMMMMM');
      row(28, 15, 'pppp');
      row(30, 16, 'ss');
    }
    if (shades) {
      const y = her ? 17 : 16;
      row(y, 7, 'GGGGGGGGGGGGGGGGGGGGG', over);
      for (const x of [8, 19]) {
        row(y + 1, x, 'GHHGGGGG', over);
        row(y + 2, x, 'GHGGGGGG', over);
        row(y + 3, x, 'GGGGGGHG', over);
        row(y + 4, x + 1, 'GGGGGG', over);
      }
      row(y + 1, 16, 'GGG', over);
    }
    if (o.accent === 'tears') {
      for (const x of [11, 22]) {
        row(20, x, 'cc', over);
        row(21, x, 'cC', over);
        row(22, x, 'cc', over);
        row(23, x, 'Cc', over);
        row(24, x, 'c', over);
      }
    }
    if (her && EAR_SHOWS.has(o.hairStyle)) for (const x of [7, 27]) {
      row(24, x, 'y', over);
      row(25, x, 'Y', over);
    }
  } else {
    // one eye, the brow over it, the mouth at the edge of the profile
    const rows = (her ? HER_SIDE : HIS_SIDE)[joy ? 'joy' : shock ? 'shock' : sad ? 'sad' : glare ? 'glare' : 'calm'];
    for (const [y, x, s] of rows) row(y, x, s);
    if (her) {
      row(24, 23, 'S');
      if (joy) {
        row(25, 21, 'M');
        row(26, 22, 'MTT');
        row(27, 23, 'P');
      } else if (shock) {
        row(25, 23, 'PP');
        row(26, 22, 'PRR');
        row(27, 23, 'p');
      } else if (sad) {
        row(26, 23, 'MM');
        row(27, 22, 'M');
      } else {
        row(25, 22, glare ? '..P' : 'p.P');
        row(26, 23, 'MM');
        row(27, 23, 'pp');
      }
    } else {
      row(23, 26, 'h');
      row(24, 25, 'S');
      row(26, 17, 'S');
      row(27, 18, 'SS');
      row(28, 19, 'SS');
      if (joy) {
        row(26, 21, 'M');
        row(27, 22, 'MTTT');
        row(28, 22, 'MTTT');
        row(29, 23, 'MM');
      } else if (shock) {
        row(26, 23, 'MM');
        row(27, 22, 'MRRR');
        row(28, 22, 'MRtt');
        row(29, 23, 'MM');
      } else if (sad) {
        row(27, 23, 'MMM');
        row(28, 22, 'M.pp');
      } else {
        row(26, 22, glare ? '.' : 'M');
        row(27, 23, 'MMM');
        row(28, 24, 'pp');
      }
    }
    if (shades) {
      row(16, 14, 'GGGGGGGGGGGG', over);
      row(17, 20, 'GHHGGG', over);
      row(18, 20, 'GHGGGG', over);
      row(19, 20, 'GGGGG', over);
      row(20, 21, 'GGG', over);
    }
    if (o.accent === 'tears') for (let y = 20; y <= 24; y += 1) row(y, 22, y % 2 === 0 ? 'cC' : 'cc', over);
    if (her && EAR_SHOWS.has(o.hairStyle)) {
      row(24, 15, 'y', over);
      row(25, 15, 'Y', over);
    }
  }
  return { on, over };
}

/** A beard on the front of the face, cut like the players': a full one in from the ears, or round the mouth only. */
function growBeard(beard: PlayerBeardStyleId, S: HeroRamp, H: HeroRamp, open: boolean, put: (y: number, x: number, c: number) => void): void {
  const light = beard === 'stubble';
  const lit = light ? mix(S[3], H[2], 0.24) : mix(S[2], H[3], 0.74);
  const deep = light ? mix(S[2], H[2], 0.34) : mix(S[1], H[2], 0.85);
  const rim = mix(S[3], H[3], light ? 0.1 : 0.36);
  const full = beard !== 'goatee';
  for (let y = 21; y <= 32; y += 1) {
    const half = y < 23 ? 10 : y < 26 ? 9 : y < 28 ? 8 : 36 - y - (y > 31 ? 2 : 1);
    const inFrom = y < 22 ? 0 : y < 24 ? 1 : y < 26 ? 2 : y < 27 ? 3 : y < 29 ? 5 : 14;
    for (let x = 17 - half; x <= 17 + half; x += 1) {
      if (x >= 13 && x <= 21 && y >= (open ? 26 : 27) && y <= (open ? 29 : 28)) continue;
      const lip = y === (open ? 25 : 26) && x >= 14 && x <= 20;
      const beside = (x === 12 || x === 22) && y >= 26 && y <= 30;
      const chin = y >= 29 && x >= 13 && x <= 21;
      const off = half - Math.abs(x - 17);
      if (lip || beside || chin || (full && off < inFrom)) put(y, x, y >= 31 || x > 24 ? deep : lit);
      else if (full && off === inFrom && y >= 22 && y < 29) put(y, x, rim);
    }
  }
}
