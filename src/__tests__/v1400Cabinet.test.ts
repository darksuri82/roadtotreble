import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import clubhouseViewSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import { CABINET_THEMES, getCabinetArt, getRelicLabel } from '../components/common/cabinetThemes';
import themesSrc from '../components/common/cabinetThemes.ts?raw';
import { getPixelRelicRects, PixelRelicSvg } from '../components/common/PixelRelicSvg';
import relicSrc from '../components/common/PixelRelicSvg.tsx?raw';
import { getPixelTrophyRects, type PixelTrophyVariant } from '../components/common/PixelTrophySvg';
import { TrophyCabinetView } from '../components/common/TrophyCabinetView';
import cabinetSrc from '../components/common/TrophyCabinetView.tsx?raw';
import archiveSrc from '../components/legacy/DynastyArchiveDetailView.tsx?raw';
import rankingSrc from '../components/legacy/DynastyRankingPanel.tsx?raw';
import seasonDashSrc from '../components/league/SeasonDashboard.tsx?raw';
import summarySrc from '../components/league/SeasonSummary.tsx?raw';
import uclDashSrc from '../components/ucl/UclDashboard.tsx?raw';
import { ProceduralClubhouseAtlas } from '../engine/clubhousePixelAtlas';
import { CABINET_THEME_IDS, RELIC_IDS } from '../engine/masteryState';
import trophyEngineSrc from '../engine/trophyCabinetEngine.ts?raw';
import type { PropPlacement, PropRenderOptions } from '../types/clubhouse';
import type { TrophyCabinetItem } from '../types/dynasty';
import type { CabinetThemeId, RelicId } from '../types/mastery';

const sha = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

const LEAGUE_CUPS: TrophyCabinetItem[] = ([1, 2, 3] as const).map((n) => ({
  id: `l${n}`,
  seasonNumber: n,
  category: 'club',
  variant: 'epl_league',
  title: '프리미어리그 우승',
  recipientName: '우리 팀',
  recordSummary: '28승 6무 4패',
  competitionLabel: '프리미어리그',
}));

const draw = (items: TrophyCabinetItem[], look: { theme?: CabinetThemeId; relics?: readonly RelicId[] } = {}) =>
  renderToStaticMarkup(
    createElement(TrophyCabinetView, {
      clubName: '우리 팀',
      leagueId: 'epl',
      cupName: 'FA 컵',
      items,
      currentSeasonNumber: 3,
      ...look,
    }),
  );
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const UNLOCKED = CABINET_THEME_IDS.filter((id) => id !== 'mahogany');

describe('v14.0 trophy cabinet looks', () => {
  it('without a look the cabinet is the v13.3.0 cabinet, byte for byte', async () => {
    const three = draw(LEAGUE_CUPS);
    const empty = draw([]);
    expect(three.length).toBe(174546);
    expect(await sha(three)).toBe('086113e74f962c68caf80187684f80757dbeca91be81d1dc03012d4e93e6c33c');
    expect(empty.length).toBe(130253);
    expect(await sha(empty)).toBe('31436095b10d6758aae851f3ebe11ca731ac2afab07574159f18af40b1228d19');
    expect(draw(LEAGUE_CUPS, { theme: 'mahogany', relics: [] })).toBe(three);
  });

  it('a look repaints the cabinet and says nothing new', () => {
    const seen = new Set([draw(LEAGUE_CUPS)]);
    for (const theme of UNLOCKED) {
      const html = draw(LEAGUE_CUPS, { theme });
      expect(words(html), theme).toBe(words(draw(LEAGUE_CUPS)));
      expect(html.match(/<button/g)?.length).toBe(draw(LEAGUE_CUPS).match(/<button/g)?.length);
      seen.add(html);
    }
    expect(seen.size).toBe(CABINET_THEME_IDS.length);
  });

  it('every look has its own art: whole pixels, solid inks, one path per ink', () => {
    expect(Object.keys(CABINET_THEMES).sort()).toEqual([...CABINET_THEME_IDS].sort());
    expect(getCabinetArt('mahogany')).toBeNull();
    const backs = new Set<string>();
    for (const theme of UNLOCKED) {
      const art = getCabinetArt(theme)!;
      expect(art, theme).not.toBeNull();
      expect(CABINET_THEMES[theme].mahogany, theme).toBeNull();
      for (const sheet of [art.cornice, art.wall, art.back, art.ledge]) {
        expect(new Set(sheet.paths.map(([fill]) => fill)).size).toBe(sheet.paths.length);
        for (const [fill, d] of sheet.paths) {
          expect(fill).toMatch(/^#[0-9a-f]{6}$/);
          expect(d).toMatch(/^(M\d+ \d+h\d+v\d+h-\d+z)+$/);
        }
      }
      backs.add(JSON.stringify(art.back));
      expect(getCabinetArt(theme)).toBe(art);
    }
    expect(backs.size).toBe(UNLOCKED.length);
  });
});

/** Tailwind names still used by the default look, plus the two theme tokens of index.css. */
const NAMED: Record<string, string> = {
  canvas: '#090d13', panel: '#0e141d', 'amber-100': '#fef3c6', 'amber-200': '#fee685', 'amber-300': '#ffd230',
  'amber-400': '#ffb900', 'amber-500': '#fe9a00', 'amber-950': '#461901', 'sky-200': '#b8e6fe', 'sky-300': '#74d4ff',
  'slate-600': '#7888a0', 'slate-950': '#020618',
};
type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const over = (top: Rgb, alpha: number, below: Rgb): Rgb => top.map((v, i) => v * alpha + below[i] * (1 - alpha)) as unknown as Rgb;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** every colour a class string paints with one of these prefixes, laid over what lies beneath */
function inks(classes: string, prefixes: readonly string[], below: Rgb): Rgb[] {
  return classes.split(/\s+/).flatMap((cls) => {
    const m = /^([a-z]+)-(?:\[(#[0-9a-f]{6})\]|([a-z]+(?:-\d+)?))(?:\/(\d+))?$/.exec(cls);
    if (!m || !prefixes.includes(m[1])) return [];
    const hex = m[2] ?? NAMED[m[3]];
    return hex ? [over(rgb(hex), m[4] ? Number(m[4]) / 100 : 1, below)] : [];
  });
}
const SURFACE = ['bg', 'from', 'via', 'to'] as const;

describe('v14.0 cabinet text stays readable', () => {
  it.each(CABINET_THEME_IDS)('%s: plates, tags and plaque reach 4.5', (id) => {
    const t = CABINET_THEMES[id];
    const night = rgb(NAMED.canvas);
    const pairs: [string, string, string, string][] = [];
    for (const [name, shelf] of [['upper', t.upper], ['lower', t.lower]] as const) {
      for (const text of ['label', 'sub'] as const) {
        pairs.push([`${name} ${text} won`, shelf[text], shelf.plateWon, shelf.box]);
        pairs.push([`${name} ${text} active`, shelf[text], shelf.plateActive, shelf.box]);
      }
      pairs.push([`${name} empty`, shelf.labelEmpty, shelf.plateEmpty, shelf.box]);
      pairs.push([`${name} title`, shelf.title, t.frame, t.frame], [`${name} count`, shelf.count, t.frame, t.frame]);
    }
    pairs.push(
      ['relic label', t.relic.label, t.relic.plate, t.relic.box],
      ['relic title', t.relic.title, t.frame, t.frame],
      ['plaque', t.plaqueText, t.plaque, t.frame],
      ['season tag', t.seasonTag, t.seasonTag, t.upper.box],
      ['times tag', 'text-slate-950', t.timesTag, t.upper.box],
    );
    for (const [name, text, surface, behind] of pairs) {
      const backs = inks(behind, SURFACE, night).flatMap((b) => inks(surface, SURFACE, b));
      expect(backs.length, `${id} ${name}: no surface colour found`).toBeGreaterThan(0);
      for (const back of backs) {
        const fronts = inks(text, ['text'], back);
        expect(fronts.length, `${id} ${name}: no text colour found`).toBeGreaterThan(0);
        for (const front of fronts) expect(contrast(front, back), `${id} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

const TROPHIES: PixelTrophyVariant[] = [
  'league', 'epl_league', 'laliga_league', 'seriea_league', 'bundesliga_league', 'ligue1_league', 'cup', 'fa_cup',
  'copa_del_rey', 'coppa_italia', 'dfb_pokal', 'coupe_de_france', 'ucl', 'ballon_dor', 'league_mvp', 'best_defender',
  'golden_boot', 'playmaker', 'golden_glove',
];
const cells = (art: { cols: number; rows: number; rects: readonly { x: number; y: number; w: number; fill: string }[] }) => {
  const grid = Array.from({ length: art.rows }, () => Array.from({ length: art.cols }, () => ''));
  for (const r of art.rects) for (let i = 0; i < r.w; i++) grid[r.y][r.x + i] = r.fill;
  return grid.flat();
};

describe('v14.0 relics', () => {
  it('six 24x28 pictures on whole pixels, unlike each other and unlike every trophy', () => {
    const relics = RELIC_IDS.map((id) => cells(getPixelRelicRects(id)));
    for (const id of RELIC_IDS) {
      const { cols, rows, rects } = getPixelRelicRects(id);
      expect([cols, rows], id).toEqual([24, 28]);
      expect(rects.length, id).toBeGreaterThan(80);
      expect(rects.some((r) => r.fill === '#141016'), id).toBe(true);
      for (const r of rects) {
        expect([r.x, r.y, r.w].every(Number.isInteger), id).toBe(true);
        expect(r.w).toBeGreaterThan(0);
        expect(r.x + r.w).toBeLessThanOrEqual(24);
        expect(r.fill).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(getRelicLabel(id), id).not.toBe('');
    }
    const others = TROPHIES.map((v) => cells(getPixelTrophyRects(v)));
    relics.forEach((relic, i) => {
      for (const other of [...relics.filter((_, j) => j !== i), ...others]) {
        const same = relic.filter((ink, k) => (ink === '') === (other[k] === '') && ink === other[k]).length;
        // the shape alone differs too, not only the paint
        const outline = relic.filter((ink, k) => (ink === '') !== (other[k] === '')).length;
        expect(same).toBeLessThan(relic.length * 0.9);
        expect(outline, RELIC_IDS[i]).toBeGreaterThan(40);
      }
    });
  });

  it('all six stand on the same row, each closed by its own outline', () => {
    for (const id of RELIC_IDS) {
      const { cols, rows, rects } = getPixelRelicRects(id);
      expect(Math.max(...rects.map((r) => r.y)), id).toBe(26);
      const grid = cells({ cols, rows, rects });
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? '' : grid[y * cols + x]);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (at(x, y) === '' || at(x, y) === '#141016') continue;
          const around = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
          expect(around.includes(''), `${id} ${x},${y} is open to the background`).toBe(false);
        }
      }
    }
    // the ball of the mixed cup is held: cup, ball and foot are one piece without the dark outline
    const { rects } = getPixelRelicRects('mixed_cup_trophy');
    for (const y of [13, 20]) expect(rects.some((r) => r.y === y && r.fill !== '#141016'), `row ${y}`).toBe(true);
  });

  it('drawn at whole pixels a dot, and only such sizes compile', () => {
    expect(relicSrc).toContain('size?: 24 | 48 | 72 | 96 | 120;');
    const sizes = [24, 48, 72, 96, 120] as const;
    for (const size of sizes) {
      expect(renderToStaticMarkup(createElement(PixelRelicSvg, { id: 'story_book', size }))).toContain(`width="${size}" height="${(size / 24) * 28}"`);
    }
    expect(renderToStaticMarkup(createElement(PixelRelicSvg, { id: 'story_book' }))).toContain('width="48"');
    // the row in the clubhouse popup: all six fit a phone at one pixel a dot
    expect(clubhouseViewSrc).toContain('<PixelRelicSvg id={id} size={24} />');
  });

  it('one path per ink, one tone while locked, never moving', () => {
    for (const id of RELIC_IDS) {
      const open = renderToStaticMarkup(createElement(PixelRelicSvg, { id, size: 48 }));
      const inksUsed = new Set(getPixelRelicRects(id).rects.map((r) => r.fill));
      expect(open.match(/<path/g)).toHaveLength(inksUsed.size);
      expect(open).toContain('shape-rendering="crispEdges"');
      expect(open).toContain('height="56"');
      const locked = renderToStaticMarkup(createElement(PixelRelicSvg, { id, locked: true }));
      expect(locked.match(/<path/g)).toHaveLength(1);
      expect(open + locked).not.toMatch(/<text|gradient|filter|opacity|pixel-float|animate/i);
    }
  });

  it('they stand on their own ledge and never count as trophies', () => {
    const bare = draw(LEAGUE_CUPS);
    for (const theme of CABINET_THEME_IDS) {
      const html = draw(LEAGUE_CUPS, { theme, relics: RELIC_IDS });
      const text = words(html);
      for (const id of RELIC_IDS) expect(text).toContain(`|${getRelicLabel(id)}|`);
      expect(text).toMatch(/트로피 \|3개\|/);
      expect(text).toContain('전체 (3)');
      expect(html.match(/<button/g)?.length).toBe(bare.match(/<button/g)?.length);
      expect(html.match(/<button[^>]*class="[^"]*sm:hidden[^"]*"/g)).toHaveLength(1);
      expect(html.match(/<div[^>]*class="[^"]*\bhidden sm:flex\b/g)).toHaveLength(1);
      // taking the relics away again leaves the same words as before
      expect(words(draw(LEAGUE_CUPS, { theme, relics: [] }))).toBe(words(bare));
    }
    expect(words(draw([], { relics: RELIC_IDS }))).toContain('아직 트로피가 없습니다');
    expect(draw([], { relics: ['story_book'] })).not.toMatch(/트로피 <span/);
    expect(trophyEngineSrc).not.toMatch(/relic/i);
  });
});

describe('v14.0 whose cabinet it is', () => {
  it('the view is told the look and never looks it up', () => {
    expect(cabinetSrc).not.toMatch(/useGame|legacyState|masteryState|masteryEngine/);
    expect(cabinetSrc.match(/localStorage/g)).toHaveLength(2);
  });

  it("another player's record in the global ranking keeps the plain cabinet", () => {
    const calls = rankingSrc.match(/<DynastyArchiveDetailView[\s\S]*?\/>/g) ?? [];
    expect(calls).toHaveLength(2);
    const [globalRow = '', localRow = ''] = calls;
    expect(rankingSrc.indexOf('if (selectedGlobal)')).toBeLessThan(rankingSrc.indexOf(globalRow));
    expect(rankingSrc.indexOf(globalRow)).toBeLessThan(rankingSrc.indexOf('if (selectedLocal)'));
    expect(globalRow).not.toMatch(/cabinetTheme|relics/);
    expect(localRow).toContain('cabinetTheme={resolveEquippedCabinet(legacyState.mastery)}');
    expect(localRow).toContain('relics={resolveShownRelics(legacyState.mastery)}');
    expect(archiveSrc).toContain('theme={cabinetTheme}');
    expect(archiveSrc).not.toMatch(/resolveEquippedCabinet|resolveShownRelics/);
  });

  it("the user's own cabinets carry the look", () => {
    for (const src of [seasonDashSrc, uclDashSrc, summarySrc]) {
      const modal = /<TrophyCabinetModal[\s\S]*?\/>/.exec(src)?.[0] ?? '';
      expect(modal).toContain('theme={resolveEquippedCabinet(legacyState.mastery)}');
      expect(modal).toContain('relics={resolveShownRelics(legacyState.mastery)}');
    }
    expect(summarySrc).toContain('cabinetTheme={resolveEquippedCabinet(legacyState.mastery)}');
  });

  it('house rules hold in the new files', () => {
    for (const src of [themesSrc, relicSrc, cabinetSrc]) {
      expect(src).not.toMatch(/transition-all|backdrop-blur|zoom:|shadow-\[0_0_|outline-none|Math\.random/);
    }
  });
});

describe('v14.0 the cabinet in the clubhouse office', () => {
  afterEach(() => vi.unstubAllGlobals());

  const CABINET: PropPlacement = {
    id: 'prop_trophy_cabinet', kind: 'trophy_cabinet', tx: 0, ty: 0, wTiles: 4, hTiles: 2, footY: 2, solid: true, zone: 'office',
  };
  const OPTS: PropRenderOptions = { clubPrimary: '#123456', clubSecondary: '#fedcba', trophyCount: 4, isNight: false, timeSec: 0 };

  // one tape for the file: the atlas keeps its scratch canvas between bakes
  const fills: string[] = [];
  const context = () => {
    const ctx = {
      fillStyle: '',
      imageSmoothingEnabled: false,
      clearRect: () => {},
      setTransform: () => {},
      drawImage: () => {},
      fillRect: (x: number, y: number, w: number, h: number) => fills.push(`${ctx.fillStyle}@${x},${y},${w},${h}`),
    };
    return ctx as unknown as CanvasRenderingContext2D;
  };
  const paint = (atlas: ProceduralClubhouseAtlas, more: Partial<PropRenderOptions> = {}) => {
    const from = fills.length;
    atlas.drawProp(context(), CABINET, 0, 0, { ...OPTS, ...more });
    return fills.slice(from).join('\n');
  };

  beforeEach(() => {
    vi.stubGlobal('document', {
      createElement: () => {
        const ctx = context();
        return { width: 0, height: 0, getContext: () => ctx };
      },
    });
  });

  it('without a look it is drawn exactly as before', async () => {
    // recorded at v13.3.0: cups, seconds -> every fillRect in order
    for (const [trophyCount, timeSec, hash] of [
      [0, 0, '4c116557fcc8790c4cc72431e520529372d7f18df138961f35433bb46120dcf7'],
      [4, 0, '67c96f9b228da952e885d66dd53985ab77e65b16aa9545bbfccd43f25c6f4904'],
      [10, 1.3, 'e1ca3418b1f5594f6a8a598fb3a6292b50fd3559d4003eb51d6576015588cfa1'],
    ] as const) {
      expect(await sha(paint(new ProceduralClubhouseAtlas(), { trophyCount, timeSec }))).toBe(hash);
    }
  });

  it('a new look repaints the cached cabinet at once', () => {
    const atlas = new ProceduralClubhouseAtlas();
    const plain = paint(atlas);
    expect(plain).not.toBe('');
    expect(paint(atlas)).toBe('');
    const looks = UNLOCKED.map((cabinetTheme) => paint(atlas, { cabinetTheme }));
    expect(new Set([plain, ...looks]).size).toBe(CABINET_THEME_IDS.length);
    expect(looks).not.toContain('');
  });
});
