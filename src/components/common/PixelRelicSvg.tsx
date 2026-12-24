import { RELIC_IDS } from '../../engine/masteryState';
import type { RelicId } from '../../types/mastery';
import type { PixelTrophyRect } from './PixelTrophySvg';

/** v14.0 relics: keepsakes on the lower ledge of the trophy cabinet. Same 24x28 grid as the trophies. */
interface RelicArt {
  readonly inks: Readonly<Record<string, string>>;
  /** letters cut out of the locked shape along with the outline: the dark box shows through */
  readonly cut?: string;
  readonly grid: readonly string[];
}

const RELIC_ART: Readonly<Record<RelicId, RelicArt>> = {
  // The cup of the 16-team tournament: today's silver and yesterday's gold share one bowl and one ball
  mixed_cup_trophy: {
    inks: { O: '#141016', W: '#ffffff', H: '#eef3fa', M: '#c3cdda', S: '#8c9bb0', h: '#fff0a8', m: '#f7c23c', s: '#d08a14', d: '#8a4f0c', B: '#1d2f4f', P: '#3b5a88', K: '#273043' },
    grid: [
      '.....OOOOOOOOOOOOOO.....',
      '....OWWWHHHHhhhhmmmO....',
      '.OOOOSSSSSSSssssssdOOOO.',
      'OHHHMOWWHHHMhhmmsOmmmssO',
      'OHOOOOWHHHMMhhmmmsOOOOsO',
      'OHO..OWHHHMMhhmmmsO..OsO',
      'OMO..OWHHHMMhhmmmsO..OsO',
      'OMO..OHHHMMMhmmmssO..OsO',
      'OMMO.OHHHMMMhmmmssO.OssO',
      '.OMMOOHHMMMMhmmmssOOssO.',
      '..OMMSHHMMMShmmssdssdO..',
      '...OSSOHHMMShmssdOddO...',
      '....OOOOHMMShmsdOOOO....',
      '.......OOOOSsOOOO.......',
      '.........OWWWHO.........',
      '........OKWWHHKO........',
      '........OWWKKHHO........',
      '........OWHKKHMO........',
      '........OHHHHMMO........',
      '.........OKHMKO.........',
      '........OOOSsOOO........',
      '.......OWHHMhmmsO.......',
      '......OOOOOOOOOOOO......',
      '.....OBHHHMMhhmmmBO.....',
      '....OPBBBBBBBBBBBBPO....',
      '....OBBBBBBBBBBBBBBO....',
      '....OOOOOOOOOOOOOOOO....',
      '........................',
    ],
  },
  // A referee whistle on a small stand, its cord behind it
  golden_whistle: {
    inks: { O: '#141016', W: '#ffffff', H: '#fff0a8', M: '#f7c23c', S: '#d08a14', D: '#8a4f0c', K: '#2b1a08', R: '#d8434f', r: '#9c2636', B: '#1d2f4f', P: '#3b5a88', G: '#f0bd45' },
    grid: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '..............OOOOOO....',
      '.............ORRRRRRO...',
      '............ORrOOOOrRO..',
      '.............OOO...ORO..',
      '.OOOOOOOOOOOOOMMO..ORO..',
      'OWHHHHHHOKKOHHMOMO.ORO..',
      'OHMMMMMMOKKOMMMMO.ORrO..',
      'OHMMMMMMOOOOMMMSOORrO...',
      'OSSSSSMMMMMMMMMSSORO....',
      '.OOOOOOMMSSSSMMMSOO.....',
      '......OHMSMMMSSMMSO.....',
      '......OHSMHHMMSMMSO.....',
      '......OHSMHMMMSMMSO.....',
      '......OHSMMMMMSMSSO.....',
      '......OMMSMMMSMMSDO.....',
      '.......OMMSSSMMSDO......',
      '........OSSSSSSDO.......',
      '.....OOOOOOOOOOOOOO.....',
      '.....OPBBBBBBBBBBPO.....',
      '.....OBBGGGGGGGGBBO.....',
      '....OPBBBBBBBBBBBBPO....',
      '....OOOOOOOOOOOOOOOO....',
      '........................',
    ],
  },
  // A small easel board: pitch, three of ours, three of theirs
  tactics_plaque: {
    inks: { O: '#141016', W: '#ffffff', H: '#c98a4e', M: '#8f5a30', S: '#5f3a1e', G: '#2c7049', L: '#8fbf9f', R: '#ef5350', Y: '#f7c23c', F: '#5f3a1e' },
    cut: 'FLW',
    grid: [
      '........................',
      '........................',
      '........................',
      '........................',
      '.OOOOOOOOOOOOOOOOOOOOOO.',
      '.OHHHHHHHHHHHHHHHHHHHMO.',
      '.OHFFFFFFFFFFFFFFFFFFMO.',
      '.OHFGGGGGGGLLGGGGGGGFMO.',
      '.OHFGYYGGGGLLGGGGGGGFMO.',
      '.OHFGYYGGGGLLGGGGRRGFMO.',
      '.OHFGGGGGGLLLLGGGRRGFMO.',
      '.OHFGGGGGLGLLGLGGGGGFMO.',
      '.OHFGGYYGLGWWGLGGGGGFMO.',
      '.OHFGGYYGLGWWGLRRGGGFMO.',
      '.OHFGGGGGLGLLGLRRGGGFMO.',
      '.OHFGGGGGGLLLLGGGGGGFMO.',
      '.OHFGYYGGGGLLGGGGRRGFMO.',
      '.OHFGYYGGGGLLGGGGRRGFMO.',
      '.OHFGGGGGGGLLGGGGGGGFMO.',
      '.OMFFFFFFFFFFFFFFFFFFMO.',
      '.OMMMMMMMMMMMMMMMMMMMSO.',
      '.OOOOOOOOOOOOOOOOOOOOOO.',
      '...OHMO..........OMSO...',
      '...OHMO..........OMSO...',
      '..OHMO............OMSO..',
      '..OHMO............OMSO..',
      '..OOOO............OOOO..',
      '........................',
    ],
  },
  // A laurel wreath tied with a gold ribbon
  unbeaten_laurel: {
    inks: { O: '#141016', H: '#c4ea95', M: '#74b95f', S: '#3f8248', D: '#2a5c39', G: '#f7c23c', h: '#fff0a8', g: '#c07f14' },
    grid: [
      '........................',
      '......OOO......OOO......',
      '.....OHMMO....OHMMO.....',
      '....OHMMSO....OHMMSO....',
      '..OOOMMSOOO..OOOMMSOOO..',
      '.OHHMODOHMMO.OHMMODHHMO.',
      '.OHMMSDOMMSO.OMMSODMMSO.',
      '..OMMSDOSSO...OSSODMSO..',
      '.OOOOODOOO.....OOODOOOO.',
      'OHHMOODHHO.....OHHDOHHMO',
      'OHMMSODMMSO...OHMMDOMMSO',
      '.OMMSDOMSO.....OMSODMSO.',
      '.OOOODOOO.......OOODOOO.',
      'OHHMOODHHO.....OHHDOHHMO',
      'OHMMSODMMSO...OHMMDOMMSO',
      '.OMMSODMSO.....OMSDOMSO.',
      '..OOOODOOO.....OOODOOO..',
      '.OHHMOODHHO...OHHDOHHMO.',
      '.OHMMSSDMMSO.OHMMDSMMSO.',
      '..OSMMSDDSO...OSDDMMSO..',
      '...OOSSODDDOOODDDOSSO...',
      '.....OOOODDDDDDDOOOO....',
      '.......OOGGhhGGOO.......',
      '......OGGGgOOgGGGO......',
      '......OGGgO..OGGgO......',
      '.....OGGgO....OGGgO.....',
      '.....OOOO......OOOO.....',
      '........................',
    ],
  },
  // The first pair, scuffed at the toe, and the ball they were scuffed on
  first_boots: {
    inks: { O: '#141016', W: '#ffffff', C: '#dfe6ee', c: '#a9b6c6', X: '#273043', H: '#c08a55', M: '#94602f', S: '#6b4122', D: '#432a1a', L: '#f0e6cc', G: '#d9b98a', K: '#8c96a6' },
    grid: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '..........OOOOO.........',
      '.........OGHHMMO........',
      '.........OSOOOSO........',
      '.........OHMMLLO........',
      '.........OHMMMLLO.......',
      '....OOOOOOHMMLLMSO......',
      '...OGHHMMOHMMMLLMSOOO...',
      '...OSOOOSOHMMMMMMMMMSO..',
      '...OHMMLLOHMMMMMMGGMSSO.',
      '...OHMMMLLOMMMMMMMGGSSO.',
      '...OHMMLLMOOOSSSSSSSSDO.',
      '...OHMMMLLMSOOLLLLLLLLO.',
      '...OHMMMMMMMMMSOOOOOOO..',
      '...OHMMMMMMGGMSSOOWWWCO.',
      '...OHMMMMMMMGGSSOXWWCCXO',
      '...OSSSSSSSSSSSDOWWXXCCO',
      '...OLLLLLLLLLLLLOWCXXCcO',
      '...OOOOOOOOOOOOOOCCCCccO',
      '...OKKOOKKOOKKOO.OXCcXO.',
      '....OO..OO..OO....OOOO..',
      '........................',
    ],
  },
  // A closed thick book, its ribbon laid over the pages
  story_book: {
    inks: { O: '#141016', H: '#6a8fd0', M: '#38609f', S: '#26426f', D: '#182c50', G: '#f7c23c', h: '#fff0a8', P: '#f2ead6', p: '#cfc2a2', q: '#a5956f', R: '#e04b57', r: '#9c2636' },
    cut: 'Gh',
    grid: [
      '........................',
      '........................',
      '........................',
      '........................',
      '...OOOOOOOOOOOOOOOOO....',
      '..OHHHHHHHHHHHHHHHHSO...',
      '..OHSMGGGGGGGGGGGGMSOO..',
      '..OHSMGMMMMMMMMMMGMSOPO.',
      '..OHSMGMMMMMMMMMMGMSOpO.',
      '..OHSMGMMMMhhMMMMGMSOPO.',
      '..OHSMGMMMMhGMMMMGMSOpO.',
      '..OHSMGMhhhhGGGGMGMSOPO.',
      '..OHSMGMMGhGGGGMMGMSOpO.',
      '..OHSMGMMMGGGGMMMGMSOPO.',
      '..OHSMGMMMGGGGMMMGMSOpO.',
      '..OHSMGMMGGMMGGMMGMSOPO.',
      '..OHSMGMMGMMMMGMMGMSOpO.',
      '..OHSMGMMMMMMMMMMGMSOPO.',
      '..OHSMGMMMMMMMMMMGMSOpO.',
      '..OHSMGGGGGGGGGGGGMSOPO.',
      '..OHSSSSSSSSSSSSSSSSOpO.',
      '..OHOOOOOOOOOOOOOOOOOPO.',
      '..OSPPPPPPPPPPPPPPPPPPO.',
      '..OSppppppppppRRppppppO.',
      '..OSqqqqqqqqqqRRqqqqqqO.',
      '..ODMMMMMMMMMMRRMMMMSO..',
      '...OOOOOOOOOOOOOOOOOO...',
      '........................',
    ],
  },
};

/** the one tone of a relic that is still to be earned */
const LOCKED_INK = '#2b3850';

/** Same shape as getPixelTrophyRects, so a scene can draw a relic at any size. */
export function getPixelRelicRects(id: RelicId): { cols: number; rows: number; rects: PixelTrophyRect[] } {
  const { inks, grid } = RELIC_ART[id];
  const cols = grid[0].length;
  const rects: PixelTrophyRect[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < cols; ) {
      const ch = row[x];
      let w = 1;
      while (x + w < cols && row[x + w] === ch) w += 1;
      if (ch in inks) rects.push({ x, y, w, fill: inks[ch] });
      x += w;
    }
  });
  return { cols, rows: grid.length, rects };
}

/** one path per ink */
function bakeRelic(id: RelicId): readonly (readonly [fill: string, d: string])[] {
  const byInk = new Map<string, string>();
  for (const r of getPixelRelicRects(id).rects) {
    byInk.set(r.fill, `${byInk.get(r.fill) ?? ''}M${r.x} ${r.y}h${r.w}v1h-${r.w}z`);
  }
  return [...byInk];
}

const RELIC_PATHS: ReadonlyMap<RelicId, readonly (readonly [fill: string, d: string])[]> = new Map(
  RELIC_IDS.map((id) => [id, bakeRelic(id)] as const),
);

/** what a locked relic still shows, in one path */
function bakeLocked(id: RelicId): string {
  const { grid, cut = '' } = RELIC_ART[id];
  const solid = new RegExp(`[^.O${cut}]+`, 'g');
  return grid
    .flatMap((row, y) => Array.from(row.matchAll(solid), (m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`))
    .join('');
}

const LOCKED_SHAPES: ReadonlyMap<RelicId, string> = new Map(RELIC_IDS.map((id) => [id, bakeLocked(id)] as const));

interface PixelRelicSvgProps {
  id: RelicId;
  /** css width, a whole number of pixels a dot */
  size?: 24 | 48 | 72 | 96 | 120;
  className?: string;
  /** not earned yet: the shape alone, in one tone */
  locked?: boolean;
}

export function PixelRelicSvg({ id, size = 48, className = '', locked = false }: PixelRelicSvgProps) {
  const { grid } = RELIC_ART[id];
  const paths = RELIC_PATHS.get(id) ?? [];
  return (
    <svg
      width={size}
      height={Math.round((size * grid.length) / grid[0].length)}
      viewBox={`0 0 ${grid[0].length} ${grid.length}`}
      shapeRendering="crispEdges"
      className={`pixel-crisp select-none ${className}`}
      aria-hidden="true"
    >
      {locked ? (
        <path d={LOCKED_SHAPES.get(id)} fill={LOCKED_INK} />
      ) : (
        paths.map(([fill, d]) => <path key={fill} d={d} fill={fill} />)
      )}
    </svg>
  );
}
