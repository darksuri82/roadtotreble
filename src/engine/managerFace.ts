/**
 * v15.3 the coaches' faces, laid over the drawn heads the way the players' are. Rows and columns are the head
 * sheet's own: the head joint is column 17, row 20. He has a straight heavy brow and a level look, she has
 * larger eyes under lashes, a fine brow and coloured lips.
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
    B: mix(H[2], S[1], her ? 0.34 : 0.1),
    b: mix(mix(H[2], S[1], 0.3), S[3], 0.45),
    L: her ? mix(0x120b12, S[0], 0.12) : mix(HERO_LINE, S[0], 0.2),
    l: mix(S[1], S[3], 0.35),
    w: white,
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
    M: her ? mix(lip, 0x4a1020, 0.42) : mix(S[1], 0x5e2028, 0.5),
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
  const eye = (rows: readonly (readonly [number, string])[], x: number, flip: boolean): void => {
    for (const [y, s] of rows) row(y, flip ? 34 - x - s.length + 1 : x, flip ? reversed(s) : s);
  };
  const herEyes: readonly (readonly [number, string])[] = joy
    ? [[14, '..BBB.'], [15, '.B....'], [18, '..LLL.'], [19, '.LsssL'], [20, 'L.....'], [23, 'rrr...']]
    : shock
      ? [[12, '..BBB.'], [13, '.B....'], [16, '..LLL.'], [17, '.LwwwL'], [18, 'LLwKIw'], [19, '.LwKIw'], [20, '..wIiw'], [21, '..LLL.']]
      : sad
        ? [[14, '...BBB'], [15, '.BB...'], [18, '.sSSS.'], [19, '.LLLLL'], [20, 'LgKIig'], [21, '..sss.']]
        : hope
          ? [[13, '..BBB.'], [14, '.B...b'], [17, '..LLL.'], [18, '.LwKKL'], [19, 'LLwKKw'], [20, '..wIiw'], [21, '..sls.'], [23, '.rrr..']]
        : glare || fury
          ? [[15, '.BB...'], [16, '...BBB'], [17, '.LLLL.'], [18, 'LLwKIL'], [19, '.LwIKw'], [20, '..giig'], [21, '..ss..']]
          : [[14, '..BBB.'], [15, '.B...b'], [17, '..LLL.'], [18, '.LLKKL'], [19, 'LLwKIw'], [20, '..wIiw'], [21, '..sls.'], [23, '.qqq..']];
  const hisEyes: readonly (readonly [number, string])[] = joy
    ? [[14, '.BBBBB'], [15, '.BB...'], [18, '..LLL.'], [19, '.LsssL'], [20, '..SS..']]
    : shock
      ? [[13, '.BBBBB'], [14, '.BB...'], [17, '.LLLLL'], [18, '.LwwwL'], [19, '.wwKIw'], [20, '.gwIKg'], [21, '..sss.']]
      : sad
        ? [[15, '...BBB'], [16, '.BBBB.'], [18, '.sSSSs'], [19, '.LLLLL'], [20, '..gKIg'], [21, '..SSs.']]
        : hope
          ? [[13, '..BBBB'], [14, '.BB...'], [17, '.LLLLL'], [18, '.LwwKw'], [19, '..wKIw'], [20, '..gIKg'], [21, '..sss.']]
        : glare || fury
          ? [[15, '.BBB..'], [16, '.BBBBB'], [17, '....BB'], [18, '.LLLLL'], [19, '.LwKIw'], [20, '..gIKg'], [21, '..SSs.']]
          : [[15, '.BBBBB'], [16, '.BB..B'], [18, '.LLLLL'], [19, '.LwKIw'], [20, '..gIKg'], [21, '..sss.']];
  const eyes = her ? herEyes : hisEyes;

  if (o.beard && o.beard !== 'none' && o.view === 'front') growBeard(o.beard, S, H, joy || shock || fury, (y, x, c) => row(y, x, 'n', on, c));
  if (o.view === 'front') {
    if (o.glasses !== undefined) {
      // thin round frames: the lids and the brows lie over them
      const rim = o.glasses;
      for (const x of [8, 19]) {
        row(16, x + 1, 'nnnnnn', on, rim);
        row(22, x + 1, 'nnnnnn', on, rim);
        for (let y = 17; y <= 21; y += 1) {
          row(y, x, 'n', on, rim);
          row(y, x + 7, 'n', on, rim);
        }
      }
      row(18, 16, 'nnn', on, rim);
      row(18, 5, 'nnn', on, rim);
      row(18, 27, 'nnn', on, rim);
    }
    row(12, 13, 'hhhh');
    row(13, 13, 'hhh');
    eye(eyes, 9, false);
    if (o.accent === 'wink') {
      // the eye on his left closes
      const shut: readonly (readonly [number, string])[] = her ? [[14, '..BBB.'], [15, '.B....'], [18, 'aaaaaa'], [19, 'L....L'], [20, '.LLLL.'], [21, 'aaaaaa'], [23, '.qqq..']] : [[15, '.BBBBB'], [16, '.BB...'], [19, '.....L'], [20, '.LLLL.'], [21, '..SS..']];
      eye(shut, 9, true);
    } else eye(eyes, 9, true);
    if (glare || fury) {
      // the frown pinches the skin between the brows
      row(15, 16, 's.s');
      row(16, 16, 'S.S');
    }
    // the nose: lit down the bridge, a shade under the tip
    if (her) {
      row(22, 17, 'h');
      row(23, 17, 'h');
      row(24, 16, 'hh');
      row(25, 16, 'sSs');
    } else {
      row(18, 15, 's');
      row(18, 19, 's');
      row(20, 18, 's');
      row(21, 17, 'hs');
      row(22, 17, 'hs');
      row(23, 16, 'hhs');
      row(24, 15, 's.hhS');
      row(25, 15, 'sSDSs');
      // the cheekbones and a square jaw
      row(24, 9, 'hh');
      row(27, 7, 'ss');
      row(28, 8, 'ss');
      row(27, 26, 'S');
      row(28, 25, 'SS');
    }
    if (her) {
      if (joy) {
        row(27, 13, 'MPPPPPPPM');
        row(28, 14, 'MTTTTTM');
        row(29, 15, 'PttpP');
      } else if (shock) {
        row(27, 16, 'PPP');
        row(28, 15, 'PRRRP');
        row(29, 15, 'PRttP');
        row(30, 16, 'ppp');
      } else if (sad) {
        row(28, 15, 'MMMMM');
        row(29, 14, 'M.PpP.M');
      } else if (fury) {
        row(27, 15, 'PMMMP');
        row(28, 14, 'MTTTTTM');
        row(29, 14, 'MRtttRM');
        row(30, 15, 'PpppP');
      } else if (glare) {
        row(28, 14, '.MMMMM.');
        row(29, 14, 'M.PpP.M');
        row(31, 16, 'sss');
      } else if (hope) {
        row(27, 14, 'M.....M');
        row(28, 15, 'MTTTM');
        row(29, 16, 'PpP');
      } else {
        // the corners turn up
        row(27, 14, 'P.....P');
        row(28, 15, 'PMMMP');
        row(29, 16, 'ppp');
      }
    } else if (joy) {
      row(27, 12, 'M.........M');
      row(28, 13, 'MTTTTTTTM');
      row(29, 13, 'MTTTTTTTM');
      row(30, 14, 'MRtttRM');
      row(31, 15, 'MMMMM');
    } else if (shock) {
      row(27, 15, 'MMMMM');
      row(28, 14, 'MRRRRRM');
      row(29, 14, 'MRRtRRM');
      row(30, 14, 'MRtttRM');
      row(31, 15, 'MMMMM');
    } else if (sad) {
      row(28, 15, 'MMMMM');
      row(29, 13, 'MM.ppp.MM');
    } else if (fury) {
      row(27, 14, 'MMMMMMM');
      row(28, 13, 'MTTTTTTTM');
      row(29, 13, 'MRRtttRRM');
      row(30, 13, 'MTTTTTTTM');
      row(31, 14, 'MMMMMMM');
      row(22, 9, 'rrr');
      row(22, 23, 'rrr');
    } else if (hope) {
      row(26, 12, 'M.........M');
      row(27, 13, 'M.......M');
      row(28, 14, 'MMMMMMM');
      row(29, 15, 'ppppp');
    } else if (glare) {
      // pressed flat, the corners pulled down, the lines beside the nose showing
      row(26, 12, 'S');
      row(26, 22, 'S');
      row(28, 13, 'MMMMMMMMM');
      row(29, 12, 'M..ppppp..M');
      row(31, 15, 'sSSSs');
    } else {
      // a calm half smile
      row(27, 21, 'M');
      row(28, 14, 'MMMMMMM');
      row(29, 15, 'ppppp');
      row(31, 16, 'sss');
    }
    if (shades) {
      row(16, 6, 'GGGGGGGGGGGGGGGGGGGGGGG', over);
      for (const x of [8, 19]) {
        row(17, x, 'GHHGGGGG', over);
        row(18, x, 'GHGGGGGG', over);
        row(19, x, 'GGGGGGHG', over);
        row(20, x + 1, 'GGGGGG', over);
      }
      row(17, 16, 'GGG', over);
    }
    if (o.accent === 'tears') {
      for (const x of [11, 22]) {
        row(21, x, 'cc', over);
        row(22, x, 'cC', over);
        row(23, x, 'cc', over);
        row(24, x, 'Cc', over);
        row(25, x, 'cc', over);
        row(26, x, 'c', over);
      }
    }
    if (her && EAR_SHOWS.has(o.hairStyle)) for (const x of [4, 30]) {
      row(24, x, 'y', over);
      row(25, x, 'Y', over);
    }
  } else {
    // one eye, the brow over it, the mouth at the edge of the profile
    if (her) {
      const rows: readonly (readonly [number, number, string])[] = joy
        ? [[14, 22, 'BBBB'], [18, 23, 'LLL'], [19, 22, 'LssL']]
        : shock
          ? [[12, 22, 'BBBB'], [16, 23, 'LLL'], [17, 22, 'LwwL'], [18, 21, 'LwKI'], [19, 22, 'wKI'], [20, 22, 'gIi']]
          : sad
            ? [[14, 24, 'BB'], [15, 22, 'BB'], [18, 22, 'SSS'], [19, 21, 'LLLL'], [20, 23, 'KI']]
            : glare
              ? [[15, 22, 'BB'], [16, 24, 'BBB'], [17, 22, 'LLLL'], [18, 21, 'LwKI'], [19, 22, 'wIK'], [20, 23, 'gi']]
              : [[14, 22, 'BBBB'], [15, 21, 'B'], [17, 22, 'LLL'], [18, 21, 'LLKKL'], [19, 21, 'LwKI'], [20, 22, 'wIi'], [23, 20, 'qqq']];
      for (const [y, x, s] of rows) row(y, x, s);
      row(25, 26, 'S');
      if (joy) {
        row(27, 23, 'MPPP');
        row(28, 24, 'MTTT');
        row(29, 25, 'PP');
      } else if (shock) {
        row(27, 25, 'PP');
        row(28, 24, 'PRR');
        row(29, 25, 'pp');
      } else if (sad) {
        row(28, 24, 'MMM');
        row(29, 25, 'Pp');
      } else {
        row(27, 24, 'P');
        row(28, 25, 'MMP');
        row(29, 25, 'pp');
      }
    } else {
      const rows: readonly (readonly [number, number, string])[] = joy
        ? [[14, 23, 'BBBBB'], [18, 24, 'LLL'], [19, 23, 'LssL']]
        : shock
          ? [[13, 23, 'BBBBB'], [17, 23, 'LLLL'], [18, 23, 'LwwK'], [19, 24, 'wKI'], [20, 24, 'gIK']]
          : sad
            ? [[15, 25, 'BBB'], [16, 23, 'BBB'], [18, 23, 'SSSS'], [19, 23, 'LLLL'], [20, 24, 'gKI']]
            : glare
              ? [[15, 23, 'BBB'], [16, 23, 'BBBBB'], [17, 26, 'BB'], [18, 23, 'LLLL'], [19, 24, 'wKI'], [20, 24, 'gIK']]
              : [[15, 23, 'BBBBB'], [16, 23, 'BB'], [18, 23, 'LLLL'], [19, 24, 'wKI'], [20, 24, 'gIK']];
      for (const [y, x, s] of rows) row(y, x, s);
      row(23, 28, 'hh');
      row(25, 27, 'S');
      row(26, 27, 'S');
      row(27, 20, 'SS');
      row(28, 21, 'SS');
      if (joy) {
        row(27, 23, 'M');
        row(28, 24, 'MTTT');
        row(29, 24, 'MTTT');
        row(30, 25, 'MMM');
      } else if (shock) {
        row(28, 25, 'MMM');
        row(29, 25, 'MRR');
        row(30, 25, 'MRt');
        row(31, 25, 'MMM');
      } else if (sad) {
        row(28, 25, 'MMM');
        row(29, 24, 'M.pp');
      } else {
        row(27, 24, glare ? '.' : 'M');
        row(28, 25, 'MMM');
        row(29, 26, 'pp');
      }
    }
    if (shades) {
      row(16, 13, 'GGGGGGGGGGGGGGG', over);
      row(17, 21, 'GHHGGGG', over);
      row(18, 21, 'GHGGGGG', over);
      row(19, 21, 'GGGGHG', over);
      row(20, 22, 'GGGG', over);
    }
    if (o.accent === 'tears') for (let y = 21; y <= 26; y += 1) row(y, 24, y % 2 === 0 ? 'cC' : 'cc', over);
    if (her && EAR_SHOWS.has(o.hairStyle)) {
      row(25, 15, 'y', over);
      row(26, 15, 'Y', over);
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
  for (let y = 21; y <= 34; y += 1) {
    const inFrom = y < 22 ? 0 : y < 25 ? 1 : y < 27 ? 2 : y < 28 ? 3 : y < 30 ? 6 : 14;
    for (let x = 3; x <= 31; x += 1) {
      if (x >= 13 && x <= 21 && y >= (open ? 27 : 28) && y <= 30) continue;
      const lip = y === (open ? 26 : 27) && x >= 14 && x <= 20;
      const beside = (x === 12 || x === 22) && y >= 27 && y <= 31;
      const chin = y >= 31 && x >= 13 && x <= 21;
      const off = Math.min(x - 5, 29 - x);
      if (lip || beside || chin || (full && off >= 0 && off < inFrom)) put(y, x, y >= 32 || x > 26 ? deep : lit);
      else if (full && off === inFrom && y >= 22 && y < 30) put(y, x, rim);
    }
  }
}
