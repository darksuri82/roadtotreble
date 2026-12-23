import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { ChronicleVignette, type ChronicleCast } from '../components/dynasty/chronicle/ChronicleVignette';
import { CHRONICLE_ARTS, CHRONICLE_LABEL, CHRONICLE_VARIANTS, chronicleInks, chronicleKits, chronicleRooms, resolveChroniclePicture } from '../components/dynasty/chronicle/chronicleArts';
import { CHRONICLE_STAGE } from '../components/dynasty/chronicle/chronicleStage';
import { PixelDynastyEpilogueSvg } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { bakedLayers } from '../components/common/pixelEventScenes/sceneArts';
import type { SceneArt } from '../components/common/pixelEventScenes/sceneTypes';
import { getClubManager } from '../data/aiManagers';
import { ALL_CLUBS_WITH_LEAGUE } from '../engine/dataLoader';
import { standInSpritePlayer } from '../engine/matchSpriteArt';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { ChronicleCardId, ChronicleSceneFacts } from '../types/chronicle';

const ALL_IDS: ChronicleCardId[] = [
  'bargain', 'flop', 'late_hero', 'big_game', 'rival', 'ex_player',
  'homegrown', 'one_club', 'uncrowned', 'classic', 'nightmare', 'small_miracle',
];

const MAX_COLORS = 20;
/** both clubs in the seats, on the boards and in their match kits */
const MAX_COLORS_BOTH = 24;
const MAX_NODES = 250;
/** own pair, then the other club's; the later ones wear nearly the same shirt */
const CLUBS = [
  ['#dc2626', '#f8fafc', '#1d4ed8', '#ffffff'],
  ['#111111', '#ffffff', '#dc2626', '#111111'],
  ['#ffffff', '#1e3a8a', '#f8fafc', '#dc2626'],
  ['#fd0', '#1d4ed8', '#facc15', '#111111'],
  ['#132257', '#ffffff', '#1e1b4b', '#fde047'],
  ['#018749', '#ffffff', undefined, undefined],
] as const;

const CAST: ChronicleCast = {
  player: standInSpritePlayer('chronicle-star'),
  foe: standInSpritePlayer('chronicle-foe'),
  manager: { gender: 'female', skinTone: 'warm', hairStyle: 'long_wave', hairColor: 'black', outfit: 'female_blazer' },
};

type ClubPair = readonly [string, string, string?, string?];

function draw(id: ChronicleCardId, club: ClubPair = CLUBS[0], cast?: ChronicleCast, scene?: ChronicleSceneFacts, rivalManager = '상대 감독'): string {
  const [clubPrimary, clubSecondary, rivalPrimary, rivalSecondary] = club;
  return renderToStaticMarkup(createElement(ChronicleVignette, { id, clubPrimary, clubSecondary, rivalPrimary, rivalSecondary, rivalManager, cast, scene }));
}

/** every picture there is: the twelve stories, and those a fact of the card changes */
const PICTURES: ReadonlyArray<readonly [name: string, id: ChronicleCardId, art: SceneArt, scene: ChronicleSceneFacts | undefined]> = [
  ...ALL_IDS.map((id) => [id, id, CHRONICLE_ARTS[id], undefined] as const),
  ...ALL_IDS.flatMap((id) => (CHRONICLE_VARIANTS[id] ?? []).map(({ when, art }) => [`${id}, ${when}`, id, art, { [when]: true }] as const)),
];

/** the painted planes alone, without the people standing between them */
const painted = (art: SceneArt) => bakedLayers(art).flatMap((l) => l.paths);
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

let indexCss = '';
let sources: string[] = [];
beforeAll(async () => {
  const fsModule = 'node:fs';
  const fs: { readFileSync: (path: URL, encoding: string) => string; readdirSync: (path: URL) => string[] } = await import(/* @vite-ignore */ fsModule);
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const folder = new URL('../components/dynasty/chronicle/', import.meta.url);
  sources = fs.readdirSync(folder).filter((f) => /^(scene|chronicle|ChronicleVignette)/.test(f)).map((f) => fs.readFileSync(new URL(f, folder), 'utf8'));
});

describe('v13.1 vignettes of the chronicle', () => {
  it('has a picture, a stage and its own plain label for each of the twelve stories', () => {
    for (const table of [CHRONICLE_ARTS, CHRONICLE_LABEL, CHRONICLE_STAGE]) expect(Object.keys(table).sort()).toEqual([...ALL_IDS].sort());
    const labels = Object.values(CHRONICLE_LABEL);
    expect(new Set(labels).size).toBe(12);
    for (const label of labels) {
      expect(label).toMatch(/[가-힣]/);
      expect(label).not.toMatch(/\p{Extended_Pictographic}|—|AI|봇|컴퓨터/u);
    }
  });

  it.each(ALL_IDS)('%s: crisp flat pixels, no gradient, filter or translucency', (id) => {
    for (const cast of [undefined, CAST]) {
      const html = draw(id, CLUBS[0], cast);
      expect(html).toContain('viewBox="0 0 360 144"');
      expect(html).toContain('shape-rendering="crispEdges"');
      expect(html).toContain('role="img"');
      expect(html).toContain(`aria-label="${CHRONICLE_LABEL[id]}"`);
      expect(html).not.toMatch(/gradient|filter|blur|opacity|shape-rendering="auto"|<text|<image|<ellipse|<circle|stroke|undefined|NaN/i);
    }
  });

  it.each(PICTURES)('%s: stays inside the colour and node budgets for every pair of clubs', (_, id, art, scene) => {
    for (const club of CLUBS) {
      const inks = chronicleInks(art, chronicleKits(...(club as ClubPair)));
      const used = new Set(painted(art).map(([ink]) => inks[ink]));
      for (const fill of used) expect(fill).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i);
      expect(used.size).toBeGreaterThanOrEqual(12);
      const both = painted(art).some(([ink]) => ink === 'Q') && painted(art).some(([ink]) => ink === 'P');
      expect(used.size).toBeLessThanOrEqual(both ? MAX_COLORS_BOTH : MAX_COLORS);
      for (const cast of [undefined, CAST]) {
        const html = draw(id, club, cast, scene);
        expect(count(html, /<path/g)).toBe(count(html, /<path[^>]* fill="#/g));
        expect(count(html, /<[a-z]/g)).toBeLessThanOrEqual(MAX_NODES);
      }
    }
  });

  it.each(PICTURES)('%s: every rectangle sits on the integer 360x144 grid', (_, _id, art) => {
    for (const [, d] of painted(art)) {
      const rects = [...d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-(\d+)z/g)];
      expect(rects.map((r) => r[0]).join('')).toBe(d);
      for (const [, x, y, w, h, back] of rects) {
        expect(Number(x) + Number(w)).toBeLessThanOrEqual(360);
        expect(Number(y) + Number(h)).toBeLessThanOrEqual(144);
        expect(back).toBe(w);
      }
    }
  });

  it('paints the same picture every time and covers the whole back plane', () => {
    for (const [name, , art] of PICTURES) {
      const [first, second] = [art.paint(), art.paint()];
      expect(second.map((l) => [...l.canvas.bake()])).toEqual(first.map((l) => [...l.canvas.bake()]));
      const back = first[0];
      expect(back.plane).toBe('back');
      expect(back.motion).toBeUndefined();
      let holes = 0;
      for (let y = 0; y < 144; y++) for (let x = 0; x < 360; x++) if (!back.canvas.at(x, y)) holes++;
      expect(holes, name).toBe(0);
      expect(first.some((l) => l.plane === 'front')).toBe(true);
    }
    for (const src of sources) expect(src).not.toContain('Math.random');
  }, 30_000);

  it('no picture is another one in new colours', () => {
    const rooms = ALL_IDS.map((id) => ['0', '1', '2', '3', '4', '5'].map((ink) => CHRONICLE_ARTS[id].palette[ink]).join());
    expect(new Set(rooms).size).toBe(12);
    const flat = ALL_IDS.map((id) => {
      const inks = chronicleInks(CHRONICLE_ARTS[id], chronicleKits('#dc2626', '#ffffff', '#1d4ed8', '#ffffff'));
      const back = CHRONICLE_ARTS[id].paint()[0].canvas;
      const bright = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0) / 3;
      return Array.from({ length: 360 * 144 }, (_, i) => bright(inks[back.at(i % 360, Math.floor(i / 360))].padEnd(7, '0')));
    });
    for (let a = 0; a < 12; a++)
      for (let b = a + 1; b < 12; b++) {
        // same drawing in other colours would move light and dark together
        const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
        const [ma, mb] = [mean(flat[a]), mean(flat[b])];
        let [ab, aa, bb] = [0, 0, 0];
        for (let i = 0; i < flat[a].length; i++) {
          const [x, y] = [flat[a][i] - ma, flat[b][i] - mb];
          ab += x * y;
          aa += x * x;
          bb += y * y;
        }
        expect(Math.abs(ab / Math.sqrt(aa * bb)), `${ALL_IDS[a]} / ${ALL_IDS[b]}`).toBeLessThan(0.6);
      }
  }, 30_000);

  it('shows the real people it is given and a stand-in for anyone missing', () => {
    for (const id of ALL_IDS) {
      const roles = CHRONICLE_STAGE[id].map((m) => m.role);
      const [plain, real] = [draw(id), draw(id, CLUBS[0], CAST)];
      expect(count(plain, /data-(match-player|manager-figure)/g), id).toBe(count(real, /data-(match-player|manager-figure)/g));
      if (roles.some((r) => r === 'player' || r === 'foe' || r === 'manager')) expect(real, id).not.toBe(plain);
      expect(draw(id, CLUBS[0], {})).toBe(plain);
    }
  });

  it('never dresses two clubs in shirts that look alike', () => {
    const rgb = (hex: string) => (hex.length === 4 ? [1, 2, 3].map((i) => parseInt(hex[i] + hex[i], 16)) : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    for (const club of CLUBS)
      for (const away of [false, true]) {
        const [own, own2, their, their2] = club;
        const kits = chronicleKits(own, own2, their, their2, away);
        const [a, b] = [rgb(kits.clubKit.primary), rgb(kits.rivalKit.primary)];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${club.join()} ${away}`).toBeGreaterThan(90);
        // the hosts keep their shirt, and nobody repaints a seat or a scarf
        expect(away ? kits.rivalKit.primary : kits.clubKit.primary).toBe(away ? kits.rival.primary : kits.club.primary);
        expect([kits.club.primary, kits.club.secondary]).toEqual([own, own2]);
      }
  });

  it('moving layers use opacity classes that reduced motion switches off', () => {
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    const classes = new Set(PICTURES.flatMap(([, , art]) => art.paint().flatMap((l) => (l.motion ? [l.motion] : []))));
    expect(classes.size).toBeGreaterThan(0);
    for (const cls of classes) expect(reduced.slice(0, reduced.indexOf('display: none'))).toContain(`.${cls}`);
  }, 30_000);

  it('a fact of the card changes the picture, and what is not told is not shown', () => {
    for (const [name, id, art, scene] of PICTURES) {
      const told = resolveChroniclePicture(id, scene);
      expect(told.art, name).toBe(art);
      expect(told.label).toMatch(/[가-힣]/);
      if (scene) expect(draw(id, CLUBS[0], CAST, scene), name).not.toBe(draw(id, CLUBS[0], CAST));
    }
    // a cup is only read out where it was won, new boots only where nobody wore them
    for (const id of ['big_game', 'small_miracle'] as const) {
      expect(resolveChroniclePicture(id).label).not.toContain('우승컵');
      expect(resolveChroniclePicture(id, { won: true }).label).toContain('우승컵');
    }
    expect(resolveChroniclePicture('flop', { worn: true }).label).not.toMatch(/새 축구화|신지 않은/);
    for (const label of [...Object.values(CHRONICLE_LABEL), ...Object.values(CHRONICLE_VARIANTS).flat().map((v) => v.label ?? '')]) expect(label).not.toContain('완장');
  });

  it('three seasons without a trophy hang in the locker without a cup and without a medal', () => {
    const [plain, won] = [resolveChroniclePicture('one_club'), resolveChroniclePicture('one_club', { won: true })];
    expect(plain.label).not.toMatch(/우승|메달|트로피/);
    expect(won.label).toMatch(/우승 사진.*메달/);
    const gold = (art: SceneArt, [x0, y0, w, h]: readonly [number, number, number, number], inks: string) => {
      const { canvas } = art.paint()[0];
      return Array.from({ length: w * h }, (_, i) => canvas.at(x0 + (i % w), y0 + Math.floor(i / w))).filter((ink) => ink && inks.includes(ink)).length;
    };
    // the photograph in the middle of the door, the hook beside it
    const [picture, hook] = [[36, 18, 14, 7], [74, 48, 12, 24]] as const;
    expect(gold(won.art, picture, '6')).toBeGreaterThan(8);
    expect(gold(plain.art, picture, '6')).toBe(0);
    expect(gold(won.art, hook, 'PS')).toBeGreaterThan(20);
    expect(gold(plain.art, hook, 'PS6')).toBe(0);
  });

  it('a final is played on nobody\'s ground: grey seats and boards, its own words, whatever else the card says', () => {
    for (const id of ['nightmare', 'classic', 'late_hero'] as const) {
      const final = resolveChroniclePicture(id, { neutral: true });
      const [home, away] = [resolveChroniclePicture(id), resolveChroniclePicture(id, { away: true })];
      expect(new Set([final.art, home.art, away.art]).size, id).toBe(3);
      expect(resolveChroniclePicture(id, { neutral: true, away: true }).art, id).toBe(final.art);
      expect(final.label, id).toMatch(/결승/);
      expect([home.label, away.label], id).not.toContain(final.label);
      expect(draw(id, CLUBS[0], CAST, { neutral: true, away: true }), id).toBe(draw(id, CLUBS[0], CAST, { neutral: true }));
    }
    const share = (art: SceneArt, inks: string) => {
      const { canvas } = art.paint()[0];
      return Array.from({ length: 360 * 144 }, (_, i) => canvas.at(i % 360, Math.floor(i / 360))).filter((ink) => ink && inks.includes(ink)).length;
    };
    const seats = (scene?: ChronicleSceneFacts) => share(resolveChroniclePicture('nightmare', scene).art, 'jpP');
    expect(seats({ neutral: true })).toBeLessThan(seats() / 4);
    expect(share(resolveChroniclePicture('nightmare', { neutral: true }).art, 'QqMRTt')).toBe(0);
  });

  it('the coach in the empty stand sits behind the backs of the next row, and never behind a broken one', () => {
    for (const scene of [undefined, { away: true }, { neutral: true }] as const) {
      const front = resolveChroniclePicture('nightmare', scene).art.paint().find((l) => l.plane === 'front')!.canvas;
      for (let x = 134; x <= 166; x++) for (let y = 114; y <= 121; y++) expect(front.at(x, y), `${x} ${y}`).toBeTruthy();
    }
  });

  it('the rival\'s dressing room is lit in the colour of his club, unless it is ours', () => {
    const ours = ['#10b981', '#ffffff'] as const;
    for (const name of ['첼시', 'SSC 나폴리', '파리 생제르맹']) {
      const rival = ALL_CLUBS_WITH_LEAGUE.find(({ club }) => club.name === name)!.club;
      const kits = chronicleRooms(...ours, rival.primaryColor, rival.secondaryColor);
      expect(chronicleInks(CHRONICLE_ARTS.rival, kits).Q.toLowerCase(), name).toBe(rival.primaryColor.toLowerCase());
      expect(kits.rivalCoat, name).toBeUndefined();
    }
    for (const [primary, secondary] of [['#10b981', '#ffffff'], ['#ffffff', '#1e3a8a'], ['#dc2626', '#f8fafc'], ['#111827', '#ffffff']] as const)
      for (const { club } of ALL_CLUBS_WITH_LEAGUE) {
        const kits = chronicleRooms(primary, secondary, club.primaryColor, club.secondaryColor);
        const swapped = kits.rival.primary !== club.primaryColor;
        expect(kits.rival.primary, club.name).toBe(swapped ? club.secondaryColor : club.primaryColor);
        // the coach keeps his own coat either way
        expect((kits.rivalCoat ?? kits.rival).primary, club.name).toBe(club.primaryColor);
        expect([kits.club.primary, kits.club.secondary]).toEqual([primary, secondary]);
      }
    expect(chronicleRooms(...ours, '#1D9053', '#FFFFFF').rival.primary).toBe('#FFFFFF');
  });

  it('the shirts in both dressing rooms carry 10 and 7, neither of them mirrored', () => {
    const { canvas } = CHRONICLE_ARTS.rival.paint()[0];
    const numbers = (ink: string) => {
      const cells = Array.from({ length: 360 * 144 }, (_, i) => [i % 360, Math.floor(i / 360)] as const).filter(([x, y]) => canvas.at(x, y) === ink);
      const columns = [...new Set(cells.map(([x]) => x))].sort((a, b) => a - b);
      // more than two empty columns: the next shirt
      const shirts = columns.reduce<number[][]>((all, x) => (all.length && x - all[all.length - 1].slice(-1)[0] <= 3 ? all.slice(0, -1).concat([[...all[all.length - 1], x]]) : [...all, [x]]), []);
      return shirts.map((xs) =>
        Array.from({ length: 8 }, (_, r) => Array.from({ length: xs[xs.length - 1] - xs[0] + 1 }, (_v, i) => (canvas.at(xs[0] + i, 49 + r) === ink ? 'x' : '.')).join('')),
      );
    };
    const ten = ['.xx.xxxxx', 'xxx.xxxxx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xxxxx', '.xx.xxxxx'];
    const seven = ['xxxxx', 'xxxxx', '...xx', '..xxx', '..xx.', '..xx.', '..xx.', '..xx.'];
    expect(numbers('N')).toEqual([ten, seven]);
    expect(numbers('#')).toEqual([seven, ten]);
  });

  it('numbers are never printed yellow on white, and the trim of the club stays yellow', () => {
    for (const [id, scene] of [['rival', undefined], ['big_game', { won: true }]] as const) {
      const { art } = resolveChroniclePicture(id, scene);
      expect(painted(art).some(([ink]) => ink === 'N'), id).toBe(true);
      const inks = chronicleInks(art, chronicleKits('#F8FAFC', '#FFCD00', '#87D8F7', '#FFFFFF'));
      expect([inks.N, inks.S, inks['#'], inks.T], id).toEqual(['#1e293b', '#FFCD00', '#1e293b', '#FFFFFF']);
    }
  });

  it('the beaten man sits facing us, clear of the first man who celebrates', () => {
    const foe = CHRONICLE_STAGE.late_hero.find((m) => m.role === 'foe')!;
    expect(foe).toMatchObject({ action: 'slip_sit_fall', view: 0, faceMood: 'dejected' });
    for (const m of CHRONICLE_STAGE.late_hero) if (m !== foe) expect(m.x - foe.x).toBeGreaterThan(60);
  });

  it('the board above the late goal shows the minute it was scored', () => {
    const digits = (minute?: number) => {
      const board = resolveChroniclePicture('late_hero', { minute }).overlay;
      if (!board) throw new Error('no board');
      return painted(board).map(([, d]) => d).join();
    };
    const seen = [86, 89, 90, 93, 97, 112, 119, 120, undefined].map(digits);
    expect(new Set(seen).size).toBe(seen.length);
    expect(digits(86)).toBe(digits(86));
    for (const id of ALL_IDS) expect(Boolean(resolveChroniclePicture(id, { minute: 88 }).overlay), id).toBe(id === 'late_hero');
  });

  it('a rival coach has one face, with or without his title, in every league', () => {
    const faces = new Set<string>();
    for (const { club } of ALL_CLUBS_WITH_LEAGUE) {
      const { name } = getClubManager(club);
      const pair: ClubPair = ['#dc2626', '#f8fafc', club.primaryColor, club.secondaryColor];
      const plain = draw('rival', pair, undefined, undefined, name);
      expect(draw('rival', pair, undefined, undefined, `${name} 감독`) === plain, name).toBe(true);
      faces.add(draw('rival', CLUBS[0], undefined, undefined, name));
    }
    expect(faces.size).toBeGreaterThan(30);
  }, 30_000);
});

describe('v13.1 the last film of a dynasty follows its match', () => {
  type FilmProps = Parameters<typeof PixelDynastyEpilogueSvg>[0];
  const film = (sceneId: FilmProps['sceneId'], over: Partial<FilmProps> = {}) =>
    renderToStaticMarkup(createElement(PixelDynastyEpilogueSvg, { sceneId, managerAvatar: CAST.manager, clubPrimaryColor: '#ef0107', clubSecondaryColor: '#ffffff', ...over }));
  const label = (html: string) => /aria-label="([^"]*)"/.exec(html)?.[1] ?? '';

  it('rains only when the story does not know the match', () => {
    for (const id of ['dynasty_title_clash', 'dynasty_rainy_final_tears'] as const) {
      const [wet, dry] = [film(id), film(id, { dry: true })];
      expect(dry === wet, id).toBe(false);
      expect(label(dry)).not.toMatch(/비|폭우|우중/);
    }
  });

  it('two alike shirts meet: the visitors change, and it matters who they were', () => {
    const [ours, theirs] = [{ primary: '#ef0107', secondary: '#ffffff' }, { primary: '#c8102e', secondary: '#f6eb61' }];
    const at = (away: boolean) => film('dynasty_title_clash', { rivalColor: theirs.primary, rivalSecondary: theirs.secondary, away });
    const [home, visit] = [at(false).toLowerCase(), at(true).toLowerCase()];
    expect(home === visit).toBe(false);
    expect(home).toContain(resolveMeetingKits(ours, theirs, false).theirs.primary.toLowerCase());
    expect(visit).toContain(resolveMeetingKits(ours, theirs, true).ours.primary.toLowerCase());
  });

  it('nobody smiles after a defeat', () => {
    expect(film('dynasty_title_clash', { mood: 'somber' }) === film('dynasty_title_clash')).toBe(false);
  });
});
