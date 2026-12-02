import type { LeagueId } from '../../types/league';

export type PixelTrophyVariant =
  | 'league'
  | 'epl_league'
  | 'laliga_league'
  | 'seriea_league'
  | 'bundesliga_league'
  | 'ligue1_league'
  | 'cup'
  | 'fa_cup'
  | 'copa_del_rey'
  | 'coppa_italia'
  | 'dfb_pokal'
  | 'coupe_de_france'
  | 'ucl'
  | 'ballon_dor'
  | 'league_mvp'
  | 'best_defender'
  | 'golden_boot'
  | 'playmaker'
  | 'golden_glove';

interface PixelTrophySvgProps {
  variant: PixelTrophyVariant;
  size?: number;
  className?: string;
  animate?: boolean;
}

export function getLeagueTrophyVariant(
  leagueId: LeagueId | string,
): PixelTrophyVariant {
  switch (leagueId) {
    case 'epl':
      return 'epl_league';
    case 'laliga':
      return 'laliga_league';
    case 'seriea':
      return 'seriea_league';
    case 'bundesliga':
      return 'bundesliga_league';
    case 'ligue1':
      return 'ligue1_league';
    default:
      return 'league';
  }
}

export function getDomesticCupTrophyVariant(
  leagueId: LeagueId | string,
): PixelTrophyVariant {
  switch (leagueId) {
    case 'epl':
      return 'fa_cup';
    case 'laliga':
      return 'copa_del_rey';
    case 'seriea':
      return 'coppa_italia';
    case 'bundesliga':
      return 'dfb_pokal';
    case 'ligue1':
      return 'coupe_de_france';
    default:
      return 'fa_cup';
  }
}

interface Palette {
  O: string; // dark outline
  H: string; // bright highlight
  M: string; // main metallic tone
  S: string; // metallic shadow
  D: string; // deep shadow
  A: string; // accent 1 (gem / ribbon / gold trim)
  B: string; // accent 2 (base wood / plinth / secondary ribbon)
  P: string; // plinth highlight / plaque
  W: string; // specular white sparkle
}

const PALETTES: Record<PixelTrophyVariant, Palette> = {
  league: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#92400e',
    A: '#38bdf8',
    B: '#262b36',
    P: '#fde047',
    W: '#ffffff',
  },
  epl_league: {
    O: '#141016',
    H: '#f8fafc',
    M: '#e2e8f0',
    S: '#94a3b8',
    D: '#475569',
    A: '#f59e0b', // Golden Crown & Trim
    B: '#1e1b4b', // Royal Purple/Navy Plinth
    P: '#10b981', // Premier Emerald Band
    W: '#ffffff',
  },
  laliga_league: {
    O: '#141016',
    H: '#ffffff',
    M: '#e2e8f0',
    S: '#94a3b8',
    D: '#475569',
    A: '#ef4444', // LaLiga Coral/Crimson Accent
    B: '#27272a',
    P: '#fbbf24', // Gold Plaque
    W: '#ffffff',
  },
  seriea_league: {
    O: '#141016',
    H: '#fef08a',
    M: '#facc15',
    S: '#ca8a04',
    D: '#854d0e',
    A: '#16a34a', // Italian Green Ring
    B: '#1e293b',
    P: '#ef4444', // Italian Red Ring
    W: '#ffffff',
  },
  bundesliga_league: {
    O: '#141016',
    H: '#f8fafc',
    M: '#cbd5e1',
    S: '#94a3b8',
    D: '#475569',
    A: '#f59e0b', // Tourmaline Gold Gems
    B: '#7f1d1d', // Bundesliga Crimson Core
    P: '#fde047',
    W: '#ffffff',
  },
  ligue1_league: {
    O: '#141016',
    H: '#fef08a',
    M: '#eab308',
    S: '#a16207',
    D: '#713f12',
    A: '#38bdf8', // Hexagoal Blue Accent
    B: '#1e293b',
    P: '#e2e8f0',
    W: '#ffffff',
  },
  cup: {
    O: '#141016',
    H: '#f8fafc',
    M: '#cbd5e1',
    S: '#94a3b8',
    D: '#475569',
    A: '#ef4444',
    B: '#3b2416',
    P: '#e2e8f0',
    W: '#ffffff',
  },
  fa_cup: {
    O: '#141016',
    H: '#f8fafc',
    M: '#cbd5e1',
    S: '#94a3b8',
    D: '#475569',
    A: '#dc2626',
    B: '#331f14',
    P: '#e2e8f0',
    W: '#ffffff',
  },
  copa_del_rey: {
    O: '#141016',
    H: '#f8fafc',
    M: '#d1d5db',
    S: '#9ca3af',
    D: '#4b5563',
    A: '#f59e0b',
    B: '#3c1e16',
    P: '#fbbf24',
    W: '#ffffff',
  },
  coppa_italia: {
    O: '#141016',
    H: '#fef08a',
    M: '#eab308',
    S: '#ca8a04',
    D: '#854d0e',
    A: '#16a34a',
    B: '#1e293b',
    P: '#f8fafc',
    W: '#ffffff',
  },
  dfb_pokal: {
    O: '#141016',
    H: '#fef08a',
    M: '#f59e0b',
    S: '#d97706',
    D: '#92400e',
    A: '#10b981',
    B: '#1b2622',
    P: '#34d399',
    W: '#ffffff',
  },
  coupe_de_france: {
    O: '#141016',
    H: '#f8fafc',
    M: '#cbd5e1',
    S: '#94a3b8',
    D: '#475569',
    A: '#2563eb',
    B: '#262030',
    P: '#ef4444',
    W: '#ffffff',
  },
  ucl: {
    O: '#141016',
    H: '#ffffff',
    M: '#dbeafe',
    S: '#94a3b8',
    D: '#475569',
    A: '#38bdf8',
    B: '#1e293b',
    P: '#e0f2fe',
    W: '#ffffff',
  },
  ballon_dor: {
    O: '#141016',
    H: '#fef9c3',
    M: '#facc15',
    S: '#d97706',
    D: '#78350f',
    A: '#b45309',
    B: '#3f3f46',
    P: '#71717a',
    W: '#ffffff',
  },
  league_mvp: {
    O: '#141016',
    H: '#fef9c3',
    M: '#f59e0b',
    S: '#d97706',
    D: '#78350f',
    A: '#38bdf8', // Royal Blue Star Core Accent
    B: '#1e1b2e', // Dark Obsidian Plinth
    P: '#fde047', // Gold Plaque
    W: '#ffffff',
  },
  best_defender: {
    O: '#141016',
    H: '#fef3c7',
    M: '#eab308',
    S: '#b45309',
    D: '#713f12',
    A: '#10b981', // Emerald Defensive Crest Gem
    B: '#1c2430',
    P: '#facc15',
    W: '#ffffff',
  },
  golden_boot: {
    O: '#141016',
    H: '#fef9c3',
    M: '#facc15',
    S: '#ca8a04',
    D: '#854d0e',
    A: '#f8fafc', // White Laces & Studs Accent
    B: '#271e18', // Mahogany Wood Base
    P: '#fde047',
    W: '#ffffff',
  },
  playmaker: {
    O: '#141016',
    H: '#e0f2fe',
    M: '#f59e0b',
    S: '#b45309',
    D: '#78350f',
    A: '#22d3ee', // Cyan Playmaker Vision Gem
    B: '#182230',
    P: '#67e8f9',
    W: '#ffffff',
  },
  golden_glove: {
    O: '#141016',
    H: '#fef9c3',
    M: '#f59e0b',
    S: '#d97706',
    D: '#92400e',
    A: '#f8fafc', // Wrist Strap / Palm Highlight
    B: '#1e293b',
    P: '#fbbf24',
    W: '#ffffff',
  },
};

// 24x28 crisp pixel templates (5-tone metallic shading: W > H > M > S > D + O outline)
const LEAGUE_GRID = [
  '........................',
  '........O..OO..O........',
  '.......OAOOHHOOAO.......',
  '.......OAAWWWWAAO.......',
  '......OOAAAAAAAHOO......',
  '......O.OHOOOOH.O.......',
  '....OOOOHWHMMMSDO.OOO...',
  '...OHO.OHWMMMMSSDO.OHO..',
  '..OHO..OHWMMMMSSDO..OHO.',
  '..OHO..OHWMMMMSSDO..OHO.',
  '...OHO..OHMMMSSDO..OHO..',
  '....OO..OHMMMSSDO..OO...',
  '.....OO..OHMSSDO..OO....',
  '......OO..OHMDO..OO.....',
  '.......OO..OHDO.OO......',
  '........OOOHMDO.O.......',
  '..........OHMDO.........',
  '.........OOHMDOO........',
  '.........OAMMSDO........',
  '..........OHMDO.........',
  '........OOHMMMSOO.......',
  '.......OHWMMMMSSDO......',
  '......OOOOOOOOOOOO......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
];

// Bundesliga Meisterschale (Iconic Circular Shield Platter)
const MEISTERSCHALE_GRID = [
  '........................',
  '........OOOOOOOO........',
  '......OOHWWWWMMSSO......',
  '.....OHWMMAAAAMMSSDO....',
  '....OHWMMAOOOOAAMSSDO...',
  '...OHWMMAOOHHHOAMMSSDO..',
  '...OHWMMOHWAAAWOMMSSDO..',
  '..OHWMMOOWAAAAAOOMMSSDO.',
  '..OHWMMOHAAWPPAAOMMSSDO.',
  '..OHWMMOHAAWPPAAOMMSSDO.',
  '..OHWMMOOWAAAAAOOMMSSDO.',
  '...OHWMMOHWAAAWOMMSSDO..',
  '...OHWMMAOOHHHOAMMSSDO..',
  '....OHWMMAOOOOAAMSSDO...',
  '.....OHWMMAAAAMMSSDO....',
  '......OOHMMMMMMSSDO.....',
  '........OOOOOOOO........',
  '.........OOHMDOO........',
  '........OOHMMSDOO.......',
  '.......OOOOOOOOOOO......',
  '......OBBBBBBBBBBBO.....',
  '.....OBBBPPPPPPBBBBO....',
  '.....OBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOOO...',
  '........................',
  '........................',
  '........................',
  '........................',
];

// Ligue 1 Hexagoal (Modern Sculpted Hexagonal Crest Trophy)
const HEXAGOAL_GRID = [
  '........................',
  '........OOOOOOOO........',
  '.......OHWWWWMMSSO......',
  '......OHWMMMMMMSSDO.....',
  '.....OHWMMOOOOOMSSDO....',
  '....OHWMMOAAAAOOMSSDO...',
  '...OHWMMOAAWWAAOOMSSDO..',
  '...OHWMMOAAWWAAOOMSSDO..',
  '....OHWMMOAAAAOOMSSDO...',
  '.....OHWMMOOOOOMSSDO....',
  '......OHWMMMMMMSSDO.....',
  '.......OHWMMMMSSDO......',
  '........OHWMMSSDO.......',
  '.........OHMSSDO........',
  '.........OHMSDO.........',
  '........OHWMMSDO........',
  '.......OHWMMMMSSDO......',
  '......OHWMMMMMMSSDO.....',
  '......OOOOOOOOOOOO......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const FA_CUP_GRID = [
  '...........OO...........',
  '..........OHWO..........',
  '.........OHMSDO.........',
  '........OOHMMHOO........',
  '.......OOHWWWWHOO.......',
  '......OOOOOOOOOOOO......',
  '....OOOHWMMMMMSSDOOO....',
  '...OHOOHWMMMMMSSDOOHO...',
  '..OHO.OHWMMMMMSSDO.OHO..',
  '..OHO.OHWMMMMMMSSDO.OHO.',
  '..OHO..OHWMMMMSSDO..OHO.',
  '...OHO.OHWMMMMSSDO.OHO..',
  '....OHO.OHMMMSSDO.OHO...',
  '.....OO..OHMSSDO..OO....',
  '......OO..OHMDO..OO.....',
  '........O.OHMDO.O.......',
  '.........OAHMSAO........',
  '........OAAHMSAAO.......',
  '.........OOHMDOO........',
  '.........OHMSDO.........',
  '........OHWMMSSDO.......',
  '.......OOOOOOOOOOO......',
  '......OBBBBBBBBBBBO.....',
  '.....OBBBPPPPPPBBBBO....',
  '.....OBBBBBBBBBBBBBO....',
  '....OBBBBBBBBBBBBBBBO...',
  '....OOOOOOOOOOOOOOOOO...',
  '........................',
];

const DFB_POKAL_GRID = [
  '........................',
  '.....OOOOOOOOOOOOOO.....',
  '....OHWWWWMMMMMMSSDO....',
  '...OHWWMMMMMMMMMMSSDO...',
  '...OHWMMMMMMMMMMMSSDO...',
  '...OHWMMMMMMMMMMMSSDO...',
  '....OHWMMMMMMMMMSSDO....',
  '....OHWMMMMMMMMMSSDO....',
  '.....OHWMMMMMMMSSDO.....',
  '......OHWMMMMMSSDO......',
  '.......OHWMMMSSDO.......',
  '........OHMMSSDO........',
  '........OAAAAAAO........',
  '.......OAAWPPAAAO.......',
  '........OAAAAAAO........',
  '.........OHMSDO.........',
  '........OHWMMSSDO.......',
  '.......OHWMMMMSSDO......',
  '......OHWMMMMMMSSDO.....',
  '.....OOHWMMMMMMSSDOO....',
  '.....OHWMMMMMMMMSSDO....',
  '......OOOOOOOOOOOO......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
];

const UCL_GRID = [
  '........................',
  '....OO............OO....',
  '...OHWO..........OHSO...',
  '..OHO.OO.OOOOOO.OO.ODO..',
  '.OHO...OOHWWWWHOO...ODO.',
  '.OHO..OOHWMMMMSDOO..ODO.',
  '.OHO..OHWMMMMMSSDO..ODO.',
  '.OHO..OHWMMMMMSSDO..ODO.',
  '.OHO..OHWMMMMMMSSDO.ODO.',
  '..OHO.OHWMMMMMMSSDO.ODO.',
  '..OHO..OHWMMMMSSDO..ODO.',
  '...OHO.OHWMMMMSSDO.ODO..',
  '....OHO.OHMMMSSDO.ODO...',
  '.....OO..OHMSSDO..OO....',
  '......OO..OHMDO..OO.....',
  '........OOOHMDOOO.......',
  '..........OHMDO.........',
  '.........OOHMDOO........',
  '........OOHMMMSDO.......',
  '.......OHWMMMMSSDO......',
  '......OHWMMMMMMSSDO.....',
  '......OOOOOOOOOOOO......',
  '.....OBBBAAAAAABBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
];

const BALLON_DOR_GRID = [
  '........................',
  '.........OOOOOO.........',
  '.......OOHHHHHHOO.......',
  '......OHWWMMMMSSDO......',
  '.....OHWWMMOOMMSSDO.....',
  '....OHWMMOOAAOOMSSDO....',
  '....OHWMMOAAAAOOMSSDO...',
  '...OHWMMOAAAAAOMMSSDO...',
  '...OHMMMSOAAAOSMMSSDO...',
  '...OHMMOOOMMMOOOMSSDO...',
  '...OHMOOAOMMMOAOOMSSDO..',
  '...OHMOOAOMMMOAOOMSSDO..',
  '....OHMMOOMMMOOMMSSDO...',
  '....OHSMMMOOOMMMSSDO....',
  '.....OHSSMMOOMMSSDO.....',
  '......OHSSMMMMSSDO......',
  '.......OOHSSSSDOO.......',
  '.........OOOOOO.........',
  '........OOHMMDO.........',
  '.......OBBPPPPBBO.......',
  '......OBBBPPPPBBBO......',
  '.....OBBPPBBBBPPBBO.....',
  '....OBBBPBBBBBBPBBBO....',
  '....OBBBBBBBBBBBBBBO....',
  '...OBBBBBBBBBBBBBBBBO...',
  '...OOOOOOOOOOOOOOOOOO...',
  '........................',
  '........................',
];

// League MVP (Golden Star & Crown Emblem Plaque Trophy — 24x28)
const LEAGUE_MVP_GRID = [
  '........................',
  '...........OO...........',
  '..........OHWO..........',
  '.........OHWWMO.........',
  '........OHWMMSDO........',
  '....OOOOOHMMMMMOOOOO....',
  '...OHWWWWMMMMMMMSSDSO...',
  '....OHWMMMOAAOMMSSDO....',
  '.....OHMMOAWWAOMMDO.....',
  '......OHMMOAAOMMDO......',
  '.....OHWMMMMMMMSSDO.....',
  '.....OHWMMO..OMSSDO.....',
  '....OHWMMO....OMSSDO....',
  '....OHMMO......OMMDO....',
  '.....OOO..OOOO..OOO.....',
  '.........OHWMDO.........',
  '.........OHMSDO.........',
  '........OOHMSSDO........',
  '.......OHWMMMSSDO.......',
  '......OOOOOOOOOOOO......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OBBPPPPPPPPPPBBO....',
  '....OBBBBBBBBBBBBBBO....',
  '...OOOOOOOOOOOOOOOOOO...',
  '........................',
  '........................',
];

// Best Defender (Golden Shield Crest Trophy — 24x28)
const BEST_DEFENDER_GRID = [
  '........................',
  '.......OOOOOOOOOO.......',
  '.....OOHWWWWMMMSSDO.....',
  '....OHWWMMMMMMMMSSDO....',
  '...OHWWMMOOOOOOMMSSDO...',
  '...OHWMMOOHHHHOOMSSDO...',
  '...OHWMMOHWAAAWOMSSDO...',
  '...OHWMMOAAAAAAOMSSDO...',
  '...OHWMMOAAWWAAOMSSDO...',
  '...OHWMMOAAAAAAOMSSDO...',
  '....OHMMOOHAAHOOMSSDO...',
  '....OHMMOOOHHOOMMSSDO...',
  '.....OHMMOOOOOMMSSDO....',
  '......OHWMMMMMMSSDO.....',
  '.......OHWMMMMSSDO......',
  '........OHWMMSSDO.......',
  '.........OHMSSDO........',
  '..........OSDO..........',
  '........OOHMSSDO........',
  '.......OOOOOOOOOO.......',
  '......OBBBBBBBBBBO......',
  '.....OBBBPPPPPPBBBO.....',
  '.....OBBBBBBBBBBBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
  '........................',
];

// Golden Boot (Iconic Football Cleat on Mahogany Plinth — 24x28)
const GOLDEN_BOOT_GRID = [
  '........................',
  '........................',
  '........................',
  '.....OOOOOO.............',
  '....OHWWWWMO............',
  '....OHWMMSDO............',
  '....OHWMMMSDO...........',
  '....OHWMMMMSDO..........',
  '....OHWMMMMMAAO.........',
  '....OHWMMMMMMAAMO.......',
  '...OHWMMMMMMMAAAMOO.....',
  '...OHWMMMMMMMMAAAMMOO...',
  '..OHWMMMMMMMMMMMWWMMMO..',
  '..OHWMMMMMMMMMMMMMSSDO..',
  '..OHSSMMMMMMMMMMMMSSDO..',
  '..ODDDDDDDDDDDDDDDDDDDO.',
  '..OA.OAO.OAO....OAO.OAO.',
  '...O..O...O......O...O..',
  '........OOHMSSDO........',
  '.......OOOOOOOOOO.......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
  '........................',
];

// Playmaker / Top Assister (Golden Winged Vision Star Trophy — 24x28)
const PLAYMAKER_GRID = [
  '........................',
  '.........OOOOOO.........',
  '.......OOHWAAWSSO.......',
  '......OHWAAWWAAADO......',
  '..OOO.OHWAAWWAAADO.OOO..',
  '.OHWMO.OHWAAAAADO.OMSDO.',
  '..OHMMO.OOHAAHOO.OMMDO..',
  '...OHMMO..OOOO..OMMDO...',
  '....OHMMOOHWWHOOMMDO....',
  '.....OHWMMMMMMMMMDO.....',
  '......OHWMMMMMMSSDO.....',
  '.......OHWMMMMSSDO......',
  '........OHWMMSSDO.......',
  '.........OHMSDO.........',
  '.........OHMSDO.........',
  '........OAHMSSAO........',
  '.........OHMSDO.........',
  '........OHWMMSDO........',
  '.......OHWMMMSSDO.......',
  '......OOOOOOOOOOOO......',
  '.....OBBBBBBBBBBBBO.....',
  '.....OBBPPPPPPPPBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
  '........................',
  '........................',
];

// Golden Glove (Goalkeeper Glove on Plinth — 24x28)
const GOLDEN_GLOVE_GRID = [
  '........................',
  '.......OO..OO..OO.......',
  '......OHMOOHMOOHMO......',
  '......OHMOOHMOOHMOOO....',
  '......OHMOOHMOOHMOHDO...',
  '......OHMOOHMOOHMOHDO...',
  '.....OHWMMMMMMMMMMHDO...',
  '..OO.OHWMMMMMMMMMSSDO...',
  '.OHMOOHWMMWWMMMMMSSDO...',
  '.OHMOOHWMMWMMMMMMSSDO...',
  '..OHMOHWMMMMMMMMMSSDO...',
  '...OHWMMMMMMMMMMSSDO....',
  '....OHWMMMMMMMMSSDO.....',
  '.....OHWMMMMMMSSDO......',
  '......OHWMMMMSSDO.......',
  '......OAAAAAAAAAO.......',
  '......OAAWWAAAAAO.......',
  '......OAAAAAAAAAO.......',
  '.......OOOOOOOOO........',
  '.......OOHMMMSDO........',
  '......OBBBBBBBBBBO......',
  '.....OBBBPPPPPPBBBO.....',
  '.....OBBBBBBBBBBBBO.....',
  '....OBBBBBBBBBBBBBBO....',
  '....OOOOOOOOOOOOOOOO....',
  '........................',
  '........................',
  '........................',
];

function getGridForVariant(variant: PixelTrophyVariant): string[] {
  switch (variant) {
    case 'league':
    case 'epl_league':
      return LEAGUE_GRID;
    case 'laliga_league':
    case 'seriea_league':
      return DFB_POKAL_GRID;
    case 'bundesliga_league':
      return MEISTERSCHALE_GRID;
    case 'ligue1_league':
      return HEXAGOAL_GRID;
    case 'ucl':
      return UCL_GRID;
    case 'ballon_dor':
      return BALLON_DOR_GRID;
    case 'league_mvp':
      return LEAGUE_MVP_GRID;
    case 'best_defender':
      return BEST_DEFENDER_GRID;
    case 'golden_boot':
      return GOLDEN_BOOT_GRID;
    case 'playmaker':
      return PLAYMAKER_GRID;
    case 'golden_glove':
      return GOLDEN_GLOVE_GRID;
    case 'dfb_pokal':
      return DFB_POKAL_GRID;
    case 'fa_cup':
    case 'copa_del_rey':
    case 'coppa_italia':
    case 'coupe_de_france':
    case 'cup':
    default:
      return FA_CUP_GRID;
  }
}

export interface PixelTrophyRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

export function getPixelTrophyRects(variant: PixelTrophyVariant): {
  cols: number;
  rows: number;
  rects: PixelTrophyRect[];
} {
  const palette = PALETTES[variant];
  const grid = getGridForVariant(variant);
  const cols = grid[0].length;
  const rows = grid.length;

  const rects: PixelTrophyRect[] = [];
  for (let y = 0; y < rows; y += 1) {
    const row = grid[y];
    let x = 0;
    while (x < cols) {
      const ch = row[x];
      if (ch === '.' || !(ch in palette)) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < cols && row[x + w] === ch) {
        w += 1;
      }
      rects.push({
        x,
        y,
        w,
        fill: palette[ch as keyof Palette],
      });
      x += w;
    }
  }
  return { cols, rows, rects };
}

export function PixelTrophySvg({
  variant,
  size = 64,
  className = '',
  animate = false,
}: PixelTrophySvgProps) {
  const { cols, rows, rects } = getPixelTrophyRects(variant);

  return (
    <svg
      width={size}
      height={Math.round((size * rows) / cols)}
      viewBox={`0 0 ${cols} ${rows}`}
      shapeRendering="crispEdges"
      className={`pixel-crisp select-none ${animate ? 'pixel-float' : ''} ${className}`}
      aria-hidden="true"
    >
      {rects.map((r, idx) => (
        <rect
          key={idx}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.fill}
        />
      ))}
    </svg>
  );
}
