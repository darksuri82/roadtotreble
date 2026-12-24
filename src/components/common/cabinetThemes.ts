import { masteryForReward } from '../../data/masteryCodex';
import type { CabinetThemeId, RelicId } from '../../types/mastery';
import { HOUSE } from './newsPhotos/photoKit';
import { PixelCanvas } from './pixelEventScenes/pixelCanvas';
import { scatter } from './pixelEventScenes/sceneTypes';

/**
 * v14.0 the looks of the trophy cabinet. 'mahogany' is the cabinet as it always was, literal by literal;
 * the others swap the same class strings and bring their own pixel art. Every class string is written out
 * in full, because Tailwind only finds whole words.
 */
interface ShelfLook {
  /** the recess behind the trophies */
  readonly box: string;
  readonly light: string;
  readonly title: string;
  readonly icon: string;
  readonly count: string;
  readonly cupActive: string;
  readonly cupIdle: string;
  readonly cupShadow: string;
  readonly plateActive: string;
  readonly plateWon: string;
  readonly plateEmpty: string;
  readonly label: string;
  readonly labelEmpty: string;
  readonly sub: string;
}

interface RelicShelfLook {
  readonly box: string;
  readonly light: string;
  readonly title: string;
  readonly icon: string;
  readonly plate: string;
  readonly label: string;
}

/** inks of the drawn mahogany; the other themes have a CabinetArt instead */
interface MahoganyInks {
  readonly cornice: readonly string[];
  readonly corniceGrain: readonly [string, string, string, string];
  readonly rivet: readonly [string, string, string];
  readonly lamp: readonly string[];
  readonly beam: string;
  readonly upperLedge: readonly string[];
  readonly upperGrain: readonly [string, string];
  readonly upperStud: string;
  readonly lowerLedge: readonly string[];
  readonly lowerGrain: readonly [string, string];
}

/** the 64x32 cabinet standing in the clubhouse office */
interface CabinetCanvasInks {
  readonly frame: readonly [outer: string, face: string, top: string];
  readonly back: readonly [wall: string, top: string];
  readonly bulb: string;
  readonly shelf: readonly [body: string, edge: string, lower: string];
  readonly empty: readonly [string, string];
  readonly plate: string;
  /** a few dots of the material: veins, studs */
  readonly marks: readonly (readonly [x: number, y: number, w: number, h: number, ink: string])[];
}

export interface CabinetTheme {
  readonly frame: string;
  readonly cornice: string;
  readonly sheen: string;
  readonly floor: string;
  readonly seasonTag: string;
  readonly timesTag: string;
  readonly upper: ShelfLook;
  readonly lower: ShelfLook;
  readonly relic: RelicShelfLook;
  readonly plaque: string;
  readonly plaqueText: string;
  readonly plaqueShadow: string;
  readonly mahogany: MahoganyInks | null;
  readonly canvas: CabinetCanvasInks;
}

export const CABINET_THEMES: Readonly<Record<CabinetThemeId, CabinetTheme>> = {
  mahogany: {
    frame: 'border-line bg-gradient-to-b from-[#16110e] via-panel to-canvas',
    cornice: 'h-8 w-full border-b border-amber-500/45 bg-[#1b120c]',
    sheen:
      'bg-[linear-gradient(122deg,rgba(255,255,255,0.055)_0%,transparent_22%,rgba(253,224,71,0.03)_42%,transparent_58%,rgba(148,163,184,0.035)_84%,transparent_100%)]',
    floor: 'bg-amber-400/20',
    seasonTag: 'bg-amber-950/95 border border-amber-400/60 px-1.5 text-[10px] font-black text-amber-200',
    timesTag: 'bg-amber-400',
    upper: {
      box: 'bg-gradient-to-b from-[#0d131d] via-[#101621] to-[#17120d]',
      light:
        'bg-[radial-gradient(ellipse_at_17%_0%,rgba(254,240,138,0.2),transparent_60%),radial-gradient(ellipse_at_50%_0%,rgba(254,240,138,0.2),transparent_60%),radial-gradient(ellipse_at_83%_0%,rgba(56,189,248,0.22),transparent_60%)]',
      title: 'text-amber-300',
      icon: 'text-amber-400',
      count: 'text-amber-200/75',
      cupActive: 'bg-amber-400/20 ring-2 ring-amber-300/85',
      cupIdle: 'hover:bg-amber-400/10',
      cupShadow: 'drop-shadow-[0_2px_6px_rgba(251,191,36,0.32)]',
      plateActive: 'border-amber-300 bg-amber-500/25',
      plateWon: 'border-amber-500/55 bg-gradient-to-b from-[#2f2213] to-[#19120a]',
      plateEmpty: 'border-line bg-canvas',
      label: 'text-amber-100',
      labelEmpty: 'text-slate-600',
      sub: 'text-amber-300/90',
    },
    lower: {
      box: 'bg-gradient-to-b from-[#0b111b] via-[#0e141d] to-[#16110c]',
      light:
        'bg-[radial-gradient(ellipse_at_25%_0%,rgba(253,224,71,0.14),transparent_65%),radial-gradient(ellipse_at_75%_0%,rgba(56,189,248,0.15),transparent_65%)]',
      title: 'text-sky-300',
      icon: 'text-sky-400',
      count: 'text-sky-200/75',
      cupActive: 'bg-amber-400/20 ring-2 ring-amber-300/80',
      cupIdle: 'hover:bg-amber-400/10',
      cupShadow: 'drop-shadow-[0_2px_6px_rgba(251,191,36,0.3)]',
      plateActive: 'border-amber-300 bg-amber-500/25',
      plateWon: 'border-amber-500/45 bg-gradient-to-b from-[#2b2013] to-[#17110a]',
      plateEmpty: 'border-line bg-canvas',
      label: 'text-amber-100',
      labelEmpty: 'text-slate-600',
      sub: 'text-sky-200/90',
    },
    relic: {
      box: 'bg-gradient-to-b from-[#0b111b] via-[#0e141d] to-[#16110c]',
      light: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(253,224,71,0.14),transparent_70%)]',
      title: 'text-amber-200',
      icon: 'text-amber-300',
      plate: 'border-line bg-canvas',
      label: 'text-amber-100',
    },
    plaque: 'border-amber-400/55 bg-gradient-to-r from-[#3a2712] via-[#5c3e18] to-[#3a2712]',
    plaqueText: 'text-amber-100',
    plaqueShadow: 'shadow-amber-950/50',
    mahogany: {
      cornice: ['#23160e', '#92400e', '#fde047', '#3a2315', '#54331f', '#2b1a10', '#1a100a', '#78350f', '#090d13'],
      corniceGrain: ['#4f301d', '#23150d', '#3a2315', '#140c07'],
      rivet: ['#78350f', '#fbbf24', '#fef9c3'],
      lamp: ['#0f0906', '#451a03', '#d97706', '#b45309', '#fde047', '#ffffff'],
      beam: '#fef08a',
      upperLedge: ['#fde047', '#92582c', '#5e361a', '#321b0c', '#120905'],
      upperGrain: ['#7c4a26', '#422410'],
      upperStud: '#d97706',
      lowerLedge: ['#fbbf24', '#854f27', '#563117', '#2e190b', '#120905'],
      lowerGrain: ['#734423', '#3a200f'],
    },
    canvas: {
      frame: ['#2b1b11', '#543521', '#7c5134'],
      back: ['#111d32', '#1f3356'],
      bulb: '#fef08a',
      shelf: ['#926c2d', '#e6be67', '#b48a3e'],
      empty: ['#1e304d', '#2f4973'],
      plate: '#eab308',
      marks: [],
    },
  },

  obsidian_marble: {
    frame: 'border-[#6d7889] bg-[#0b0d12]',
    cornice: 'h-[33px] w-full border-b border-[#050608] bg-[#12151c]',
    sheen: 'bg-[linear-gradient(122deg,rgba(232,238,246,0.05)_0%,transparent_20%,transparent_60%,rgba(232,238,246,0.035)_82%,transparent_100%)]',
    floor: 'bg-slate-300/15',
    seasonTag: 'bg-[#0b0d12] border border-[#7d879a] px-1.5 text-[10px] font-black text-[#dfe6ee]',
    timesTag: 'bg-[#cdd6e2]',
    upper: {
      box: 'border border-[#5b6677] bg-[#0f1218]',
      light:
        'bg-[radial-gradient(ellipse_at_17%_0%,rgba(205,214,226,0.15),transparent_60%),radial-gradient(ellipse_at_50%_0%,rgba(205,214,226,0.15),transparent_60%),radial-gradient(ellipse_at_83%_0%,rgba(205,214,226,0.15),transparent_60%)]',
      title: 'text-[#e8eef6]',
      icon: 'text-[#b9c6d8]',
      count: 'text-[#aab6c7]',
      cupActive: 'bg-slate-200/12 ring-2 ring-[#cdd6e2]',
      cupIdle: 'hover:bg-slate-200/8',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]',
      plateActive: 'border-[#cdd6e2] bg-[#2f3745]',
      plateWon: 'border-[#7d879a] bg-[#1b2029]',
      plateEmpty: 'border-[#2a303b] bg-[#0b0d12]',
      label: 'text-[#f2f5f9]',
      labelEmpty: 'text-[#7d879a]',
      sub: 'text-[#b9c6d8]',
    },
    lower: {
      box: 'border border-[#5b6677] bg-[#0f1218]',
      light:
        'bg-[radial-gradient(ellipse_at_25%_0%,rgba(205,214,226,0.12),transparent_65%),radial-gradient(ellipse_at_75%_0%,rgba(205,214,226,0.12),transparent_65%)]',
      title: 'text-[#e8eef6]',
      icon: 'text-[#b9c6d8]',
      count: 'text-[#aab6c7]',
      cupActive: 'bg-slate-200/12 ring-2 ring-[#cdd6e2]',
      cupIdle: 'hover:bg-slate-200/8',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]',
      plateActive: 'border-[#cdd6e2] bg-[#2f3745]',
      plateWon: 'border-[#7d879a] bg-[#1b2029]',
      plateEmpty: 'border-[#2a303b] bg-[#0b0d12]',
      label: 'text-[#f2f5f9]',
      labelEmpty: 'text-[#7d879a]',
      sub: 'text-[#b9c6d8]',
    },
    relic: {
      box: 'border border-[#5b6677] bg-[#0f1218]',
      light: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(205,214,226,0.12),transparent_70%)]',
      title: 'text-[#e8eef6]',
      icon: 'text-[#b9c6d8]',
      plate: 'border-[#3a4250] bg-[#0b0d12]',
      label: 'text-[#dfe6ee]',
    },
    plaque: 'border-[#aab4c2] bg-[#12151c]',
    plaqueText: 'text-[#f2f5f9]',
    plaqueShadow: 'shadow-black/50',
    mahogany: null,
    canvas: {
      frame: ['#08090d', '#1b2029', '#8f98a8'],
      back: ['#0d1015', '#1b2029'],
      bulb: '#e8eef6',
      shelf: ['#3a4250', '#aab4c2', '#6d7889'],
      empty: ['#1f2530', '#343c4a'],
      plate: '#cdd6e2',
      marks: [
        [13, 9, 3, 1, '#2c333f'],
        [16, 10, 4, 1, '#2c333f'],
        [35, 12, 4, 1, '#2c333f'],
        [38, 13, 5, 1, '#2c333f'],
        [23, 19, 3, 1, '#2c333f'],
        [26, 20, 4, 1, '#2c333f'],
        [46, 21, 4, 1, '#2c333f'],
      ],
    },
  },

  royal_navy_brass: {
    frame: 'border-[#a8742a] bg-[#101c38]',
    cornice: 'h-[33px] w-full border-b border-[#070b14] bg-[#13203a]',
    sheen: 'bg-[linear-gradient(122deg,rgba(251,231,161,0.05)_0%,transparent_20%,transparent_60%,rgba(185,198,216,0.04)_82%,transparent_100%)]',
    floor: 'bg-amber-300/15',
    seasonTag: 'bg-[#0c1424] border border-[#c9973a] px-1.5 text-[10px] font-black text-[#fbe7a1]',
    timesTag: 'bg-[#f0bd45]',
    upper: {
      box: 'border-2 border-[#a8742a] bg-[#15254a]',
      light:
        'bg-[radial-gradient(ellipse_at_17%_0%,rgba(251,231,161,0.15),transparent_58%),radial-gradient(ellipse_at_50%_0%,rgba(251,231,161,0.15),transparent_58%),radial-gradient(ellipse_at_83%_0%,rgba(251,231,161,0.15),transparent_58%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      count: 'text-[#dfc98a]',
      cupActive: 'bg-[#f0bd45]/20 ring-2 ring-[#f0bd45]',
      cupIdle: 'hover:bg-[#f0bd45]/10',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(7,11,20,0.6)]',
      plateActive: 'border-[#fbe7a1] bg-[#2c4579]',
      plateWon: 'border-[#c9973a] bg-[#1b2f5c]',
      plateEmpty: 'border-[#2e4468] bg-[#0f1a33]',
      label: 'text-[#fbe7a1]',
      labelEmpty: 'text-[#8398b8]',
      sub: 'text-[#f0bd45]',
    },
    lower: {
      box: 'border-2 border-[#a8742a] bg-[#15254a]',
      light:
        'bg-[radial-gradient(ellipse_at_25%_0%,rgba(251,231,161,0.12),transparent_65%),radial-gradient(ellipse_at_75%_0%,rgba(251,231,161,0.12),transparent_65%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      count: 'text-[#dfc98a]',
      cupActive: 'bg-[#f0bd45]/20 ring-2 ring-[#f0bd45]',
      cupIdle: 'hover:bg-[#f0bd45]/10',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(7,11,20,0.6)]',
      plateActive: 'border-[#fbe7a1] bg-[#2c4579]',
      plateWon: 'border-[#c9973a] bg-[#1b2f5c]',
      plateEmpty: 'border-[#2e4468] bg-[#0f1a33]',
      label: 'text-[#fbe7a1]',
      labelEmpty: 'text-[#8398b8]',
      sub: 'text-[#dbe6f5]',
    },
    relic: {
      box: 'border-2 border-[#a8742a] bg-[#15254a]',
      light: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(251,231,161,0.12),transparent_70%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      plate: 'border-[#2e4468] bg-[#0f1a33]',
      label: 'text-[#fbe7a1]',
    },
    plaque: 'border-[#f0bd45] bg-[#1b2f5c]',
    plaqueText: 'text-[#fbe7a1]',
    plaqueShadow: 'shadow-black/40',
    mahogany: null,
    canvas: {
      frame: ['#0c1424', '#1b2f5c', '#c9973a'],
      back: ['#15254a', '#223a6e'],
      bulb: '#fbe7a1',
      shelf: ['#a8742a', '#f0bd45', '#a8742a'],
      empty: ['#22386a', '#34508a'],
      plate: '#f0bd45',
      marks: [
        [4, 5, 1, 21, '#a8742a'],
        [59, 5, 1, 21, '#a8742a'],
        [4, 5, 1, 1, '#fbe7a1'],
        [59, 5, 1, 1, '#fbe7a1'],
      ],
    },
  },

  champions_gold_gallery: {
    frame: 'border-[#c9973a] bg-[#20150e]',
    cornice: 'h-[33px] w-full border-b border-[#0f0906] bg-[#2a1c12]',
    sheen: 'bg-[linear-gradient(122deg,rgba(251,231,161,0.06)_0%,transparent_20%,transparent_60%,rgba(251,231,161,0.035)_82%,transparent_100%)]',
    floor: 'bg-amber-200/15',
    seasonTag: 'bg-[#1d1512] border border-[#c9973a] px-1.5 text-[10px] font-black text-[#fbe7a1]',
    timesTag: 'bg-[#fbe7a1]',
    upper: {
      box: 'border-[3px] border-[#c9973a] bg-[#241710]',
      light:
        'bg-[radial-gradient(ellipse_at_17%_0%,rgba(251,231,161,0.17),transparent_58%),radial-gradient(ellipse_at_50%_0%,rgba(251,231,161,0.17),transparent_58%),radial-gradient(ellipse_at_83%_0%,rgba(251,231,161,0.17),transparent_58%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      count: 'text-[#dfc98a]',
      cupActive: 'bg-[#fbe7a1]/15 ring-2 ring-[#fbe7a1]',
      cupIdle: 'hover:bg-[#fbe7a1]/8',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(15,9,6,0.6)]',
      plateActive: 'border-[#fbe7a1] bg-[#cf9f45]',
      plateWon: 'border-[#d9ab52] bg-[#ab7f34]',
      plateEmpty: 'border-[#66452a] bg-[#1d1512]',
      label: 'text-[#1a110b]',
      labelEmpty: 'text-[#a88f72]',
      sub: 'text-[#2a1a0f]',
    },
    lower: {
      box: 'border-[3px] border-[#c9973a] bg-[#241710]',
      light:
        'bg-[radial-gradient(ellipse_at_25%_0%,rgba(251,231,161,0.14),transparent_65%),radial-gradient(ellipse_at_75%_0%,rgba(251,231,161,0.14),transparent_65%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      count: 'text-[#dfc98a]',
      cupActive: 'bg-[#fbe7a1]/15 ring-2 ring-[#fbe7a1]',
      cupIdle: 'hover:bg-[#fbe7a1]/8',
      cupShadow: 'drop-shadow-[0_2px_2px_rgba(15,9,6,0.6)]',
      plateActive: 'border-[#fbe7a1] bg-[#cf9f45]',
      plateWon: 'border-[#d9ab52] bg-[#ab7f34]',
      plateEmpty: 'border-[#66452a] bg-[#1d1512]',
      label: 'text-[#1a110b]',
      labelEmpty: 'text-[#a88f72]',
      sub: 'text-[#2a1a0f]',
    },
    relic: {
      box: 'border-[3px] border-[#c9973a] bg-[#241710]',
      light: 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(251,231,161,0.14),transparent_70%)]',
      title: 'text-[#fbe7a1]',
      icon: 'text-[#f0bd45]',
      plate: 'border-[#66452a] bg-[#1d1512]',
      label: 'text-[#fbe7a1]',
    },
    plaque: 'border-[#fbe7a1] bg-[#b98a38]',
    plaqueText: 'text-[#1a110b]',
    plaqueShadow: 'shadow-black/40',
    mahogany: null,
    canvas: {
      frame: ['#1d1512', '#c1903a', '#fbe7a1'],
      back: ['#2a1c12', '#3b281c'],
      bulb: '#fbe7a1',
      shelf: ['#a8742a', '#fbe7a1', '#c9973a'],
      empty: ['#3b281c', '#66452a'],
      plate: '#fbe7a1',
      marks: [],
    },
  },
};

// ── Pixel art of the unlocked themes ────────────────────────────────────────

/** one picture: a base colour and one path per ink. Drawn at 2 css pixels a dot, like the trophies */
export interface CabinetSheet {
  readonly width: number;
  readonly height: number;
  readonly paths: readonly (readonly [fill: string, d: string])[];
}

interface CabinetArt {
  readonly cornice: CabinetSheet;
  readonly wall: CabinetSheet;
  readonly back: CabinetSheet;
  readonly ledge: CabinetSheet;
}

/** wide enough for the widest dialog; narrower ones crop the sides */
const W = 720;
/** lamps hang every 56 dots from the middle, so a phone shows one above each of its three cups */
const LAMPS: readonly number[] = Array.from({ length: 13 }, (_, i) => W / 2 + (i - 6) * 56);

function sheet(
  height: number,
  base: string,
  inks: Readonly<Record<string, string>>,
  paint: (c: PixelCanvas) => void,
): CabinetSheet {
  const canvas = new PixelCanvas(W, height);
  paint(canvas);
  return {
    width: W,
    height,
    paths: [[base, `M0 0h${W}v${height}h-${W}z`], ...[...canvas.bake()].map(([ink, d]) => [inks[ink], d] as const)],
  };
}

const bandsAt = (c: PixelCanvas, rows: readonly (readonly [y: number, h: number, ink: string])[]) => {
  for (const [y, h, ink] of rows) c.rect(0, y, W, h, ink);
};

/** a recessed ceiling lamp: housing, trim, lit glass */
const lamp = (c: PixelCanvas, x: number, y: number, [body, trim, glass, core]: string) =>
  c.rect(x - 7, y, 14, 2, body).rect(x - 7, y, 14, 1, trim).rect(x - 5, y + 2, 10, 1, glass).rect(x - 3, y + 2, 6, 1, core);

/** one quiet vein running down across the stone: a soft band, a thin line inside it, a branch now and then */
function vein(c: PixelCanvas, x: number, y: number, length: number, lean: -1 | 1, salt: number, [soft, main, core]: string): void {
  let row = y;
  for (let i = 0; i < length; i++) {
    const at = x + i * lean;
    // long lazy bends: every dozen dots the slope changes between flat and steep
    const slope = scatter(Math.floor(i / 13), salt, 3);
    const drop = slope === 0 ? i % 3 === 0 : slope === 1 ? i % 3 !== 0 : true;
    if (drop) row += 1;
    const swell = scatter(Math.floor(i / 11), salt + 5, 4);
    if (swell > 0) c.rect(at, row - 1, 1, 2 + (swell > 2 ? 1 : 0), soft);
    c.px(at, row, scatter(Math.floor(i / 9), salt + 9, 5) === 0 ? core : main);
    if (i > 14 && scatter(i, salt + 17, 72) === 0) {
      let side = row;
      for (let j = 1; j < 12 + scatter(i, salt, 18); j++) {
        if (j % 2 === 0) side += 1;
        c.px(at - j * lean, side + 1, soft);
      }
    }
  }
}

const obsidianArt = (): CabinetArt => {
  const inks = { s: '#1a1f28', m: '#262c37', c: '#3a4250', e: '#aab4c2', E: '#6d7889', d: '#07080b', p: '#1d222c', w: '#b9c6d8', W: '#e8eef6', k: '#2f3745' };
  /** slabs are cut from one block, so every vein leans the same way but for the odd one */
  const veins = (c: PixelCanvas, h: number, step: number, salt: number) => {
    for (let i = 0, x = -60; x < W + 60; i++, x += step + scatter(i, salt, step >> 1)) {
      const lean = scatter(i, salt + 8, 5) === 0 ? -1 : 1;
      vein(c, x, scatter(i, salt + 5, h >> 1) - (h >> 2), h + scatter(i, salt + 2, h), lean, salt + i * 13, 'smc');
    }
  };
  return {
    cornice: sheet(16, '#12151c', inks, (c) => {
      veins(c, 10, 60, 11);
      bandsAt(c, [[0, 1, 'e'], [1, 1, 'E'], [10, 1, 'd'], [11, 3, 'p'], [14, 1, 'E'], [15, 1, 'd']]);
      for (const x of LAMPS) lamp(c, x, 11, 'kEwW');
    }),
    wall: sheet(480, '#0b0d12', inks, (c) => {
      veins(c, 480, 150, 7);
    }),
    back: sheet(140, '#0f1218', inks, (c) => veins(c, 140, 84, 31)),
    ledge: sheet(6, '#151920', inks, (c) => {
      veins(c, 5, 70, 41);
      bandsAt(c, [[0, 1, 'e'], [1, 1, 'k'], [5, 1, 'd']]);
    }),
  };
};

const navyArt = (): CabinetArt => {
  const inks = { a: HOUSE.a, y: HOUSE.y, b: HOUSE.b, n: '#1b2f5c', N: '#22396d', l: '#182a54', d: '#0c1424', D: '#070b14', q: '#13203f' };
  return {
    cornice: sheet(16, '#1b2f5c', inks, (c) => {
      bandsAt(c, [[0, 1, 'y'], [1, 1, 'b'], [2, 1, 'd'], [7, 1, 'd'], [8, 3, 'q'], [11, 1, 'y'], [12, 1, 'b'], [13, 2, 'q'], [15, 1, 'D']]);
      // a row of brass teeth under the top rail
      for (let x = 2; x < W; x += 8) c.rect(x, 3, 4, 3, 'b').rect(x, 3, 4, 1, 'y');
      for (const x of LAMPS) lamp(c, x, 11, 'byaa');
    }),
    // a panelled wall: boards with a dark joint and a lit edge
    wall: sheet(480, '#101c38', inks, (c) => {
      for (let x = 4; x < W; x += 16) c.rect(x, 0, 1, 480, 'd').rect(x + 1, 0, 1, 480, 'l');
    }),
    // small diamonds woven into the cloth
    back: sheet(140, '#15254a', inks, (c) => {
      for (let y = 6, r = 0; y < 140; y += 12, r++) {
        for (let x = r % 2 === 0 ? 8 : 20; x < W; x += 24) c.rect(x, y - 1, 1, 3, 'l').rect(x - 1, y, 3, 1, 'l').px(x, y, 'N');
      }
      bandsAt(c, [[2, 1, 'b']]);
    }),
    ledge: sheet(6, '#1b2f5c', inks, (c) => {
      bandsAt(c, [[0, 1, 'a'], [1, 1, 'y'], [2, 1, 'b'], [5, 1, 'D']]);
      for (let x = 14; x < W; x += 28) c.rect(x, 3, 2, 2, 'y').rect(x, 4, 2, 1, 'b');
    }),
  };
};

const goldArt = (): CabinetArt => {
  const inks = { a: HOUSE.a, y: HOUSE.y, b: HOUSE.b, m: '#c9973a', f: '#35241a', d: '#180f0a', D: '#0f0906' };
  const planks = (c: PixelCanvas, h: number, wide: number) => {
    for (let x = 6; x < W; x += wide) c.rect(x, 0, 1, h, 'd').rect(x + 1, 0, 1, h, 'f');
  };
  return {
    cornice: sheet(16, '#2a1c12', inks, (c) => {
      bandsAt(c, [[0, 1, 'a'], [1, 1, 'y'], [2, 1, 'b'], [3, 1, 'D'], [9, 1, 'D'], [10, 1, 'a'], [11, 2, 'm'], [13, 1, 'b'], [14, 2, 'D']]);
      // cut diamonds along the frieze
      for (let x = 4; x < W; x += 12) c.art(x, 4, ['..y..', '.yay.', 'ymamb', '.mmb.', '..b..']);
      for (const x of LAMPS) lamp(c, x, 12, 'baaa');
    }),
    wall: sheet(480, '#20150e', inks, (c) => planks(c, 480, 26)),
    back: sheet(140, '#2b1b11', inks, (c) => {
      planks(c, 140, 20);
      bandsAt(c, [[0, 1, 'D'], [1, 1, 'f']]);
    }),
    ledge: sheet(6, '#c9973a', inks, (c) => {
      bandsAt(c, [[0, 1, 'a'], [1, 1, 'y'], [4, 1, 'b'], [5, 1, 'D']]);
      for (let x = 10; x < W; x += 20) c.rect(x, 2, 1, 2, 'b').rect(x + 1, 2, 1, 2, 'y');
    }),
  };
};

const ART_PAINTERS: Readonly<Record<Exclude<CabinetThemeId, 'mahogany'>, () => CabinetArt>> = {
  obsidian_marble: obsidianArt,
  royal_navy_brass: navyArt,
  champions_gold_gallery: goldArt,
};

const artCache = new Map<CabinetThemeId, CabinetArt>();

/** null for the default cabinet, which keeps its own drawing. Painted once, on first sight. */
export function getCabinetArt(id: CabinetThemeId): CabinetArt | null {
  if (id === 'mahogany') return null;
  let art = artCache.get(id);
  if (!art) {
    art = ART_PAINTERS[id]();
    artCache.set(id, art);
  }
  return art;
}

/** the name the mastery codex gives a relic */
export function getRelicLabel(id: RelicId): string {
  return masteryForReward('relic', id)?.reward?.label ?? '';
}
