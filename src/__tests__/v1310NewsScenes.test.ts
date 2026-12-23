import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { NewsFeedPanel } from '../components/common/NewsFeedModal';
import { NEWS_HERO_SCENE_IDS, NewsHeroVisualSvg } from '../components/common/NewsHeroVisualSvg';
import { PixelEventSceneBanner } from '../components/common/PixelEventSceneBanner';
import { NewsCanvasScene } from '../components/common/newsScenes/NewsCanvasScene';
import { newsInks } from '../components/common/newsScenes/newsInks';
import { isNewsCanvasKind, NEWS_CANVAS_KINDS, NEWS_SCENE_ARTS, type NewsCanvasKind } from '../components/common/newsScenes/newsSceneArts';
import { bakedLayers, otherClubInks, resolveSceneArt, sceneInks } from '../components/common/pixelEventScenes/sceneArts';
import { PRESS_OUTLETS } from '../data/phoneScripts';
import { ALL_CLUBS_WITH_LEAGUE, ALL_PLAYERS } from '../engine/dataLoader';
import { getMatchSpriteArt, toMatchSpritePlayer } from '../engine/matchSpriteArt';
import { getPressCastIndex } from '../engine/phonePortraitPixels';
import { colorDistanceHex } from '../engine/pitchPixelSprites';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { NewsHeroVisualMeta, SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';

vi.mock('../store/GameContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/GameContext')>()),
  useGame: () => ({ state: { starters: [], bench: [], youthSquad: [], season: null, dynasty: null, userClub: { name: '아스널', primaryColor: '#ef0107', secondaryColor: '#ffffff' } } }),
}));

const KINDS: readonly NewsCanvasKind[] = NEWS_CANVAS_KINDS;
const ARTS = Object.keys(NEWS_SCENE_ARTS);

const MAX_COLORS = 20;
/** where both clubs have people in the picture: four more tones of cloth */
const MAX_COLORS_BOTH = 24;
const MAX_NODES = 900;
/** our club against theirs: plain, same colour twice, black against white, yellow against green */
const PAIRS = [
  [['#ef0107', '#ffffff'], ['#6cabdd', '#1c2c5b']],
  [['#1d4ed8', '#fde047'], ['#034694', '#ffffff']],
  [['#111111', '#ffffff'], ['#ffffff', '#111111']],
  [['#fde100', '#111111'], ['#0f766e', '#ffffff']],
] as const;

const real = (name: string): Player => {
  const found = ALL_PLAYERS.find((p) => p.name === name && !p.isLegend);
  if (!found) throw new Error(name);
  return found;
};
const DEFENDER = real('대니얼 밸러드');
const KEEPER = real('잔루이지 돈나룸마');
const PUPIL = real('엘링 홀란');
const AVATAR: ManagerAvatarConfig = { gender: 'male', skinTone: 'light', hairStyle: 'fluffy', hairColor: 'brown', outfit: 'classic_suit' };
const RIVAL = { id: 'r', name: '맨체스터 시티', shortName: '맨시티', primaryColor: '#6cabdd', secondaryColor: '#1c2c5b' } as unknown as Club;

type Pair = readonly [readonly [string, string], readonly [string, string]];
const club = ([primary, secondary]: readonly [string, string]) => ({ primary, secondary });
const kitsOf = ([ours, theirs]: Pair, away = false) => resolveMeetingKits(club(ours), club(theirs), away);
/** what a picture is painted with: the colours of the two clubs and what their players wear that day */
const sidesOf = ([ours, theirs]: Pair, away = false) => {
  const kits = kitsOf([ours, theirs], away);
  return { ours: { club: club(ours), kit: kits.ours }, theirs: { club: club(theirs), kit: kits.theirs } };
};

function scene(id: string, pair: Pair = PAIRS[0]): string {
  return renderToStaticMarkup(createElement(NewsCanvasScene, { art: NEWS_SCENE_ARTS[id], ...sidesOf(pair, id.endsWith('_away')) }));
}

/** the colour one ink of a picture has in a rendered banner */
const fillOf = (html: string, art: Parameters<typeof bakedLayers>[0], ink: string): string => {
  const path = bakedLayers(art).flatMap((l) => l.paths).find(([k]) => k === ink);
  if (!path) throw new Error(`nothing painted in ${ink}`);
  const at = html.indexOf(` d="${path[1]}"`);
  return / fill="([^"]*)"/.exec(html.slice(at, at + path[1].length + 40))?.[1].toLowerCase() ?? '';
};

const TWINS: readonly Pair[] = [
  [['#10b981', '#0f172a'], ['#1d9053', '#ffffff']],
  [['#ef0107', '#ffffff'], ['#dc052d', '#ffffff']],
  [['#ffffff', '#1e3a8a'], ['#f8fafc', '#d4af37']],
  [['#111827', '#ffffff'], ['#111111', '#ffffff']],
  [['#fde100', '#111827'], ['#ffed00', '#0033a0']],
];

const metaOf = (kind: NewsCanvasKind, over: Partial<NewsHeroVisualMeta> = {}): NewsHeroVisualMeta => ({
  kind,
  leftLabel: '아스널',
  rightLabel: RIVAL.name,
  ...over,
});

const banner = (meta: NewsHeroVisualMeta, withSquad = true, [ours, theirs]: Pair = PAIRS[0]): string =>
  renderToStaticMarkup(
    createElement(NewsHeroVisualSvg, {
      meta,
      managerAvatar: AVATAR,
      clubPrimaryColor: ours[0],
      clubSecondaryColor: ours[1],
      castSources: withSquad
        ? {
            starters: [KEEPER, DEFENDER],
            bench: [],
            clubName: '아스널',
            clubPrimaryColor: ours[0],
            clubSecondaryColor: ours[1],
            clubs: [{ ...RIVAL, primaryColor: theirs[0], secondaryColor: theirs[1] }],
          }
        : undefined,
    }),
  );

const planes = (html: string): string => [...html.matchAll(/<g[^>]*data-news-plane="[^"]*">(?:<path[^>]*><\/path>)*<\/g>/g)].map((m) => m[0]).join('');
const managers = (html: string): number => (html.match(/data-manager-figure=/g) ?? []).length;
const fills = (html: string) => new Set([...html.matchAll(/ fill="([^"]*)"/g)].map((m) => m[1]));
const shapes = (html: string) => [...html.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);

// Read the CSS from disk: vitest stubs .css imports, and the app tsconfig has no @types/node.
let indexCss = '';
beforeAll(async () => {
  const fsModule = 'node:fs';
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(/* @vite-ignore */ fsModule);
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

describe('v13.1.0 painted news pictures', () => {
  it('paints the seven new kinds and nothing else', () => {
    expect(KINDS).toHaveLength(7);
    for (const kind of KINDS) {
      expect(isNewsCanvasKind(kind)).toBe(true);
      expect(NEWS_HERO_SCENE_IDS).toContain(kind);
    }
    for (const kind of ['derby_clash', 'gk_heroics', 'toString', 'constructor', '']) expect(isNewsCanvasKind(kind), kind).toBe(false);
  });

  it.each(ARTS)('%s: flat pixels inside the colour and node budgets for every pair of clubs', (id) => {
    for (const pair of PAIRS) {
      const html = scene(id, pair);
      expect(html).not.toMatch(/gradient|filter|blur|opacity|shape-rendering="auto"|<text|<image|<ellipse|<circle|stroke/i);
      const used = [...fills(html)];
      expect(used.length).toBeGreaterThan(10);
      expect(used.length).toBeLessThanOrEqual(/_(away|neutral)$/.test(id) || id === 'rivalry_tunnel' ? MAX_COLORS_BOTH : MAX_COLORS);
      for (const f of used) expect(f).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i);
      // a path without a fill would mean an ink missing from the palette
      expect((html.match(/<path/g) ?? []).length).toBe((html.match(/ fill="/g) ?? []).length);
      expect((html.match(/<[a-z]/g) ?? []).length).toBeLessThanOrEqual(MAX_NODES);
    }
  });

  it.each(ARTS)('%s: every rectangle sits on the integer 360x144 grid', (id) => {
    for (const d of shapes(scene(id))) {
      const rects = [...d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-(\d+)z/g)];
      expect(rects.map((r) => r[0]).join('')).toBe(d);
      for (const [, x, y, w, h, back] of rects) {
        expect(Number(x) + Number(w)).toBeLessThanOrEqual(360);
        expect(Number(y) + Number(h)).toBeLessThanOrEqual(144);
        expect(back).toBe(w);
      }
    }
  });

  it('paints the same picture every time and leaves no hole in the back plane', () => {
    for (const id of ARTS) {
      const art = NEWS_SCENE_ARTS[id];
      const [first, second] = [art.paint(), art.paint()];
      expect(second.map((l) => [...l.canvas.bake()])).toEqual(first.map((l) => [...l.canvas.bake()]));
      const back = first[0];
      expect(back.plane).toBe('back');
      expect(back.motion).toBeUndefined();
      let holes = 0;
      for (let y = 0; y < 144; y++) for (let x = 0; x < 360; x++) if (!back.canvas.at(x, y)) holes++;
      expect(holes, id).toBe(0);
    }
  }, 30_000);

  it('moving layers use classes that reduced motion switches off', () => {
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    const classes = new Set(ARTS.flatMap((id) => NEWS_SCENE_ARTS[id].paint().flatMap((l) => (l.motion ? [l.motion] : []))));
    expect(classes.size).toBeGreaterThan(0);
    for (const cls of classes) expect(reduced.slice(0, reduced.indexOf('display: none'))).toContain(`.${cls}`);
  }, 30_000);

  it.each(KINDS)('%s: the whole banner renders from the kind and two club names, twice the same', (kind) => {
    for (const withSquad of [true, false]) {
      const html = banner(metaOf(kind), withSquad);
      expect(html === banner(metaOf(kind), withSquad)).toBe(true);
      expect(planes(html).length).toBeGreaterThan(10_000);
      // the save in front of an old pupil belongs to our keeper, so his name stands there
      expect(html.includes(kind === 'ex_player_wall' && withSquad ? KEEPER.name : '아스널')).toBe(true);
      expect((html.match(/<[a-z]/g) ?? []).length).toBeLessThanOrEqual(MAX_NODES);
      expect(html).not.toMatch(/undefined|NaN/);
    }
    expect(planes(banner({ kind })).length).toBeGreaterThan(10_000);
  });

  it('the old pupil wears the shirt of the club on the right, and his bearing changes the picture', () => {
    const { theirs } = kitsOf(PAIRS[0]);
    const respect = banner(metaOf('ex_player_goal', { playerName: DEFENDER.name, attitude: 'respect' }));
    const provoke = banner(metaOf('ex_player_goal', { playerName: DEFENDER.name, attitude: 'provoke' }));
    const him = { player: toMatchSpritePlayer(DEFENDER), kitPrimary: theirs.primary, kitSecondary: theirs.secondary, kitShorts: theirs.shorts };
    for (const p of getMatchSpriteArt({ ...him, action: 'react_innocent_palms', frame: 3, view: 3, faceMood: 'confident' }).paths) expect(respect.includes(p.d)).toBe(true);
    for (const p of getMatchSpriteArt({ ...him, action: 'celebrate_knee_slide', frame: 4, view: 3, faceMood: 'shout' }).paths) expect(provoke.includes(p.d)).toBe(true);
    for (const html of [respect, provoke]) {
      expect(html.includes(`data-match-player="${DEFENDER.id}"`)).toBe(true);
      expect(html.includes(DEFENDER.name)).toBe(true);
    }
    expect(planes(respect) === planes(provoke)).toBe(false);
    // nobody said how he behaved: he raises his hands to the people who used to sing his name
    expect(planes(banner(metaOf('ex_player_goal', { playerName: DEFENDER.name }))) === planes(respect)).toBe(true);
  });

  it('ex_player_wall draws the man who saves and the man who shoots, each in his own shirt', () => {
    const saved = banner(metaOf('ex_player_wall', { playerName: KEEPER.name, playerPosition: 'GK', foeName: PUPIL.name }));
    const blocked = banner(metaOf('ex_player_wall', { playerName: DEFENDER.name, playerPosition: 'DF', foeName: PUPIL.name }));
    const { theirs } = kitsOf(PAIRS[0]);
    const shot = getMatchSpriteArt({
      player: toMatchSpritePlayer(PUPIL),
      kitPrimary: theirs.primary,
      kitSecondary: theirs.secondary,
      kitShorts: theirs.shorts,
      action: 'power_kick',
      frame: 5,
      view: 0,
    });
    for (const html of [saved, blocked]) {
      expect(html.includes(`data-match-player="${PUPIL.id}"`)).toBe(true);
      expect(html.includes(`data-match-player="${KEEPER.id}"`)).toBe(true);
      expect(html.includes(PUPIL.name)).toBe(true);
      for (const p of shot.paths) expect(html.includes(`<path d="${p.d}" fill="${p.fill}"`)).toBe(true);
    }
    expect(blocked.includes(`data-match-player="${DEFENDER.id}"`)).toBe(true);
    expect(saved.includes(`data-match-player="${DEFENDER.id}"`)).toBe(false);
    expect(planes(saved) === planes(blocked)).toBe(false);
  });

  it('the two managers face each other, and the rival is the one who was named', () => {
    for (const kind of ['rivalry_tunnel', 'touchline_feud'] as const) {
      const looks = ['펩 과르디올라', '위르겐 클롭', undefined].map((rivalManager) => banner(metaOf(kind, { rivalManager })));
      expect(new Set(looks).size, kind).toBe(3);
      for (const html of looks) {
        expect(managers(html), kind).toBe(2);
        expect(html.includes('아스널 vs 맨체스터 시티')).toBe(true);
      }
    }
    expect(managers(banner(metaOf('press_night')))).toBe(1);
  });

  it('derby_flares shows a player only when the story names one', () => {
    expect(banner(metaOf('derby_flares')).includes('data-match-player=')).toBe(false);
    const named = banner(metaOf('derby_flares', { playerName: DEFENDER.name }));
    expect(named.includes(`data-match-player="${DEFENDER.id}"`)).toBe(true);
    expect(named.includes(DEFENDER.name)).toBe(true);
  });

  const CLASH: Pair = [['#ef0107', '#ffffff'], ['#c8102e', '#f6eb61']];
  const GROUND_KINDS = ['ex_player_goal', 'ex_player_wall', 'rain_late_goal', 'touchline_feud', 'rivalry_tunnel'] as const;

  it('the visitors change when two shirts look alike, whoever they are', () => {
    const at = (venue: NewsHeroVisualMeta['venue']) => {
      const day = kitsOf(CLASH, venue === 'away');
      const html = banner(metaOf('rain_late_goal', { playerName: DEFENDER.name, venue }), true, CLASH);
      const him = getMatchSpriteArt({ player: toMatchSpritePlayer(DEFENDER), kitPrimary: day.ours.primary, kitSecondary: day.ours.secondary, kitShorts: day.ours.shorts, action: 'celebrate', frame: 7, view: 3, faceMood: 'shout' });
      for (const p of him.paths) expect(html.includes(`<path d="${p.d}" fill="${p.fill}"`), venue).toBe(true);
      return day.ours.primary;
    };
    expect(at('home')).toBe('#ef0107');
    expect(at('neutral')).toBe('#ef0107');
    expect(at('away')).not.toBe('#ef0107');
    expect(kitsOf(CLASH, true).theirs.primary).toBe('#c8102e');
  });

  it('on their ground the stand and the boards are theirs, with a corner of ours', () => {
    const area = (html: string, fill: string) =>
      [...planes(html).matchAll(new RegExp(` d="([^"]*)" fill="${fill}"`, 'g'))]
        .flatMap((m) => [...m[1].matchAll(/h(\d+)v(\d+)h-/g)])
        .reduce((sum, [, w, h]) => sum + Number(w) * Number(h), 0);
    for (const kind of GROUND_KINDS) {
      const { ours: us, theirs: them } = sidesOf(PAIRS[0]);
      const inks = newsInks(NEWS_SCENE_ARTS[kind], us, them);
      const [home, away] = (['home', 'away'] as const).map((venue) => banner(metaOf(kind, { venue })));
      const share = (html: string) => {
        const [ours, theirs] = [area(html, inks.P) + area(html, inks.p), area(html, inks.Q) + area(html, inks.q)];
        expect(ours, kind).toBeGreaterThan(0);
        return ours / (ours + theirs);
      };
      expect(share(away), kind).toBeLessThan(share(home) - 0.02);
      expect(area(away, inks.Q) + area(away, inks.q), kind).toBeGreaterThan(area(home, inks.Q) + area(home, inks.q));
      expect(banner(metaOf(kind)) === home, kind).toBe(true);
    }
  });

  it('our own goalkeeper stands in the wall picture even when nobody named him', () => {
    const html = banner(metaOf('ex_player_wall', { foeName: PUPIL.name }));
    expect(html.includes(`data-match-player="${KEEPER.id}"`)).toBe(true);
    expect(html.includes(KEEPER.name)).toBe(true);
  });

  it('two names side by side are never cut: every club, and the longest player name', () => {
    for (const { club: c } of ALL_CLUBS_WITH_LEAGUE) {
      expect(banner(metaOf('touchline_feud', { leftLabel: 'FC 유나이티드 드림', rightLabel: c.name }))).toContain(`>FC 유나이티드 드림 vs ${c.name}<`);
    }
    const long = real('에인슬리 메이틀랜드나일스').name;
    expect(banner(metaOf('ex_player_wall', { playerName: DEFENDER.name, foeName: long }))).toContain(`${DEFENDER.name} vs ${long}<`);
  });

  it('the tag and the source of a news item take a second line on a phone instead of being cut', () => {
    const tag = 'DFB-포칼 4강 · 상대 아인트라흐트 프랑크푸르트(리그 11위) · 경계 대상 요나탄 부르카르트';
    const source = '잉글리시 풋볼 위클리 · 베테랑 이야기';
    const item = (id: string) =>
      ({ id, round: 21, competition: 'cup', category: 'media', sourceLabel: source, headline: '제목', body: '본문', priority: 50, topicKey: id, spoilerTag: tag, visualMeta: metaOf('touchline_feud') }) as unknown as SeasonNewsItem;
    const html = renderToStaticMarkup(
      createElement(NewsFeedPanel, { feed: { items: [item('a'), item('b')], communityPosts: [] } as unknown as SeasonNewsFeedState, clubName: '아스널', onMarkRead: () => undefined }),
    );
    const plain = html.replace(/<[^>]*>/g, '').replace(/\u2060/g, '');
    for (const text of [tag, source]) expect(plain.split(text)).toHaveLength(3);
    const chips = [...html.matchAll(/class="(hud-chip[^"]*)"/g)].map((m) => m[1]).filter((c) => c.includes('emerald'));
    expect(chips).toHaveLength(2);
    for (const c of chips) expect(c.split(' ')).toEqual(expect.arrayContaining(['max-w-full', 'whitespace-normal', 'break-keep']));
    // a line breaks between two facts, and nothing around the source cuts it
    expect(html.split('<span class="inline-block">· 경계 대상 요나탄 부르카르트</span>')).toHaveLength(3);
    expect(html.split('<span class="inline-block">· 베테랑 이야기</span>')).toHaveLength(3);
    expect(html.split('<span class="min-w-0 break-keep font-bold text-slate-400">')).toHaveLength(3);
  });

  it('the hat-trick picture has a star and a ball for each of his goals', () => {
    const picture = (goalCount?: number) => banner({ kind: 'hattrick_blitz', leftLabel: '아스널', rightLabel: RIVAL.name, playerName: PUPIL.name, goalCount });
    const stars = (html: string) => [...html.matchAll(/<rect x="(\d+)" y="20" width="6" height="6" fill="#ffffff"/g)].map((m) => Number(m[1]));
    const balls = (html: string) => [...html.matchAll(/translate\((\d+) 106\)/g)].map((m) => Number(m[1]));
    // nobody counted: the picture this scene has always had
    expect([stars(picture()), balls(picture())]).toEqual([[151, 177, 203], [30, 52, 74]]);
    expect(picture(3) === picture()).toBe(true);
    expect([stars(picture(2)), balls(picture(2))]).toEqual([[164, 190], [41, 63]]);
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      const [s, b] = [stars(picture(n)), balls(picture(n))];
      expect([s.length, b.length], `${n}`).toEqual([n, n]);
      // in the middle of the board and of the shelf, none over the edge, none on top of the next
      expect(Math.abs(s[0] + s[n - 1] + 6 - 360), `${n}`).toBeLessThanOrEqual(1);
      expect(Math.abs(b[0] + b[n - 1] + 8 - 112), `${n}`).toBeLessThanOrEqual(1);
      expect(s[0] - 2).toBeGreaterThanOrEqual(140);
      expect(b[0]).toBeGreaterThanOrEqual(26);
      for (let i = 1; i < n; i++) expect([s[i] - s[i - 1] >= 10, b[i] - b[i - 1] >= 8], `${n}`).toEqual([true, true]);
    }
  });

  it('the reporter at the desk is the one who writes on the phone', () => {
    const papers = Object.values(PRESS_OUTLETS).flat();
    const seen = new Map<number, string>();
    for (const paper of papers) {
      const index = getPressCastIndex(paper);
      const html = planes(banner(metaOf('press_night', { pressName: paper })));
      expect(getPressCastIndex(`${paper} 기자`), paper).toBe(index);
      expect(html, paper).toBe(seen.get(index) ?? html);
      seen.set(index, html);
    }
    expect([...seen.keys()].sort()).toEqual([0, 1, 2]);
    // a letter to an old pupil: the same desk without anybody across it
    const alone = planes(banner(metaOf('press_night')));
    expect(new Set([...seen.values(), alone]).size).toBe(4);
  });

  it('his face at the desk follows the answer he gave', () => {
    const faces = (['bold', 'silent', 'edgy', 'calm'] as const).map((stance) => banner(metaOf('press_night', { stance })));
    expect(new Set(faces).size).toBe(4);
    for (const kind of ['rivalry_tunnel', 'touchline_feud'] as const) {
      expect(banner(metaOf(kind, { stance: 'calm' })) === banner(metaOf(kind, { stance: 'edgy' })), kind).toBe(false);
    }
  });

  it('the line-up in the tunnel popup wears the colours of the named rival, and grey without one', () => {
    const popup = (rivalColors?: { primary: string; secondary: string }) =>
      renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId: 'stadium_tunnel', managerAvatar: AVATAR, userClub: { primaryColor: '#ef0107', secondaryColor: '#ffffff' } as UserClubProfile, rival: AVATAR, rivalColors }));
    const nobody = popup().toLowerCase();
    for (const theirs of [['#6cabdd', '#1c2c5b'], ['#1d9053', '#ffffff'], ['#c8102e', '#f6eb61']] as const) {
      const shirt = kitsOf([['#ef0107', '#ffffff'], theirs]).theirs.primary.toLowerCase();
      expect(popup(club(theirs)).toLowerCase(), theirs[0]).toContain(shirt);
      expect(nobody, theirs[0]).not.toContain(shirt);
    }
  });

  it('no pair of shorts is ever painted in the colour of a leg', () => {
    const SKIN = ['n', 'o', 'O', 'u', 'v', 'W'];
    const ours = ['#10b981', '#ffffff'] as const;
    const bare: string[] = [];
    for (const { club: other } of ALL_CLUBS_WITH_LEAGUE)
      for (const away of [false, true]) {
        const sides = sidesOf([ours, [other.primaryColor, other.secondaryColor]], away);
        const { ours: us, theirs: them } = sides;
        const tunnel = resolveSceneArt('stadium_tunnel', undefined, away ? 'theirs' : 'ours')!;
        const popup = { ...sceneInks(tunnel, us.kit.primary, us.kit.secondary, undefined, undefined, us.kit.shorts), ...otherClubInks(tunnel, them.kit.primary, them.kit.secondary, them.kit.shorts) };
        for (const [name, art, inks] of [['popup', tunnel, popup], ...ARTS.map((id) => [id, NEWS_SCENE_ARTS[id], newsInks(NEWS_SCENE_ARTS[id], us, them)] as const)] as const) {
          const legs = new Set(SKIN.map((ink) => art.palette[ink]).filter(Boolean));
          for (const ink of ['k', 'l', 'm', 'i', 'j', 'Y']) if (legs.has(inks[ink])) bare.push(`${name} ${other.name} ${away ? 'away' : 'home'} ${ink}`);
        }
      }
    expect(bare).toEqual([]);
  }, 30_000);

  /** WCAG contrast of two colours */
  const contrast = (a: string, b: string) => {
    const light = (hex: string) =>
      [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };

  it('the number on every shirt can be read, for the hosts and for the visitors, in their own kit and in the change kit', () => {
    const faint: string[] = [];
    const check = (name: string, shirt: string, number: string) => {
      if (contrast(shirt, number) < 2.1) faint.push(`${name} ${shirt} ${number}`);
    };
    const paper = NEWS_SCENE_ARTS.rivalry_tunnel;
    for (const { club: us } of ALL_CLUBS_WITH_LEAGUE)
      for (const { club: them } of ALL_CLUBS_WITH_LEAGUE.filter((_, i) => i % 7 === 0))
        for (const away of [false, true]) {
          const { ours, theirs } = sidesOf([[us.primaryColor, us.secondaryColor], [them.primaryColor, them.secondaryColor]], away);
          const inks = newsInks(paper, ours, theirs);
          check(`${us.name} ${them.name} ${away}`, inks.B, inks.L);
          check(`${them.name} ${us.name} ${away}`, inks.V, inks.Z);
          for (const room of ['stadium_tunnel', 'locker_defeat_silence'] as const) {
            const { P, N, L } = sceneInks(resolveSceneArt(room)!, ours.kit.primary, ours.kit.secondary);
            check(`${room} ${us.name} ${them.name} ${away}`, P, N);
            expect(L).toBe(N);
          }
        }
    expect(faint).toEqual([]);
  }, 30_000);

  it('a dark number on a white shirt leaves the yellow stripe on the wall of the hosts', () => {
    const leeds = ['#F8FAFC', '#FFCD00'] as const;
    const popup = (ours: readonly [string, string], theirs: readonly [string, string], away: boolean) =>
      renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId: 'stadium_tunnel', managerAvatar: AVATAR, userClub: { primaryColor: ours[0], secondaryColor: ours[1] } as UserClubProfile, rival: AVATAR, rivalColors: { ...club(theirs), ...(away ? { away: true as const } : {}) } }));
    const [here, there] = [resolveSceneArt('stadium_tunnel', undefined, 'ours')!, resolveSceneArt('stadium_tunnel', undefined, 'theirs')!];
    const home = popup(leeds, ['#ef0107', '#ffffff'], false);
    expect([fillOf(home, here, 'N'), fillOf(home, here, 'S'), fillOf(home, here, '#')]).toEqual(['#1e293b', '#ffcd00', '#ffffff']);
    const guest = popup(['#ef0107', '#ffffff'], leeds, false);
    expect([fillOf(guest, here, '#'), fillOf(guest, here, 'S'), fillOf(guest, here, 'N')]).toEqual(['#1e293b', '#ffffff', '#ffffff']);
    const visit = popup(['#ef0107', '#ffffff'], leeds, true);
    expect([fillOf(visit, there, '#'), fillOf(visit, there, 'T')]).toEqual(['#1e293b', '#ffcd00']);
  });

  it('two teams never wait in the same tunnel in the same shirt: the visitors change, the hosts do not', () => {
    for (const pair of TWINS)
      for (const away of [false, true]) {
        const name = `${pair.join(' v ')} ${away ? 'away' : 'home'}`;
        const kits = kitsOf(pair, away);
        const rivalColors = { ...club(pair[1]), ...(away ? { away: true as const } : {}) };
        const popup = renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId: 'stadium_tunnel', managerAvatar: AVATAR, userClub: { primaryColor: pair[0][0], secondaryColor: pair[0][1] } as UserClubProfile, rival: AVATAR, rivalColors }));
        const art = resolveSceneArt('stadium_tunnel', undefined, away ? 'theirs' : 'ours')!;
        const expected = { ...sceneInks(art, kits.ours.primary, '#ffffff'), ...otherClubInks(art, kits.theirs.primary, '#ffffff', kits.theirs.shorts) };
        const [ours, theirs] = [fillOf(popup, art, 'P'), fillOf(popup, art, 'Q')];
        expect([ours, theirs], name).toEqual([expected.P.toLowerCase(), expected.Q.toLowerCase()]);
        expect(colorDistanceHex(ours, theirs), name).toBeGreaterThan(80);

        // the same two teams in the paper
        const story = banner(metaOf('rivalry_tunnel', { venue: away ? 'away' : 'home' }), true, pair);
        const paper = NEWS_SCENE_ARTS[away ? 'rivalry_tunnel_away' : 'rivalry_tunnel'];
        expect(colorDistanceHex(fillOf(story, paper, 'B'), fillOf(story, paper, 'V')), name).toBeGreaterThan(80);
      }
  });

  it('a change shirt never repaints the stand: people, flags and boards keep the colours of the club', () => {
    const [ours, theirs] = CLASH;
    for (const venue of ['home', 'away', 'neutral'] as const) {
      const html = banner(metaOf('rivalry_tunnel', { venue, rivalManager: '아르네 슬롯' }), true, CLASH);
      const art = NEWS_SCENE_ARTS[venue === 'home' ? 'rivalry_tunnel' : `rivalry_tunnel_${venue}`];
      expect([fillOf(html, art, 'P'), fillOf(html, art, 'Q')], venue).toEqual([ours[0], theirs[0]]);
      const kits = kitsOf(CLASH, venue === 'away');
      expect([fillOf(html, art, 'B'), fillOf(html, art, 'V')], venue).toEqual([kits.ours.primary.toLowerCase(), kits.theirs.primary.toLowerCase()]);
    }
  });

  it('the walls of the tunnel are the hosts\' colour, and only two managers move the flares', () => {
    const [home, away, plain] = [resolveSceneArt('stadium_tunnel', undefined, 'ours')!, resolveSceneArt('stadium_tunnel', undefined, 'theirs')!, resolveSceneArt('stadium_tunnel')!];
    const wall = (art: typeof home) => {
      const { canvas } = art.paint()[0];
      return ['P', 'Q'].filter((ink) => Array.from({ length: 40 }, (_, x) => canvas.at(x, 50)).includes(ink)).join();
    };
    expect([wall(plain), wall(home), wall(away)]).toEqual(['P', 'P', 'Q']);
    // each manager stands 34 to one side of the middle: nothing burns on top of his head
    for (const art of [home, away])
      for (const { canvas } of art.paint().filter((l) => l.motion))
        for (const x of [146, 214]) for (let y = 40; y < 70; y++) for (let dx = -8; dx <= 8; dx++) expect(canvas.at(x + dx, y)).toBeFalsy();
  });
});
