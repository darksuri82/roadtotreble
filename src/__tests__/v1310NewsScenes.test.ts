import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NewsFeedPanel } from '../components/common/NewsFeedModal';
import { NewsHeroVisualSvg } from '../components/common/NewsHeroVisualSvg';
import { PixelEventSceneBanner } from '../components/common/PixelEventSceneBanner';
import { HOUSE } from '../components/common/newsPhotos/photoKit';
import { newsInks } from '../components/common/newsScenes/newsInks';
import { bakedLayers, otherClubInks, resolveSceneArt, sceneInks } from '../components/common/pixelEventScenes/sceneArts';
import { ALL_CLUBS_WITH_LEAGUE, ALL_PLAYERS } from '../engine/dataLoader';
import { colorDistanceHex } from '../engine/pitchPixelSprites';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { NewsHeroVisualMeta, SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../types/game';
import type { Player } from '../types/player';

vi.mock('../store/GameContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/GameContext')>()),
  useGame: () => ({ state: { starters: [], bench: [], youthSquad: [], season: null, dynasty: null, userClub: { name: '아스널', primaryColor: '#ef0107', secondaryColor: '#ffffff' } } }),
}));

const real = (name: string): Player => {
  const found = ALL_PLAYERS.find((p) => p.name === name && !p.isLegend);
  if (!found) throw new Error(name);
  return found;
};
const DEFENDER = real('대니얼 밸러드');
const AVATAR: ManagerAvatarConfig = { gender: 'male', skinTone: 'light', hairStyle: 'fluffy', hairColor: 'brown', outfit: 'classic_suit' };

type Pair = readonly [readonly [string, string], readonly [string, string]];
const club = ([primary, secondary]: readonly [string, string]) => ({ primary, secondary });
const kitsOf = ([ours, theirs]: Pair, away = false) => resolveMeetingKits(club(ours), club(theirs), away);
/** what a picture is painted with: the colours of the two clubs and what their players wear that day */
const sidesOf = ([ours, theirs]: Pair, away = false) => {
  const kits = kitsOf([ours, theirs], away);
  return { ours: { club: club(ours), kit: kits.ours }, theirs: { club: club(theirs), kit: kits.theirs } };
};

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

const metaOf = (kind: NewsHeroVisualMeta['kind'], over: Partial<NewsHeroVisualMeta> = {}): NewsHeroVisualMeta => ({
  kind,
  leftLabel: '아스널',
  rightLabel: '맨체스터 시티',
  ...over,
});
const banner = (meta: NewsHeroVisualMeta): string => renderToStaticMarkup(createElement(NewsHeroVisualSvg, { meta, managerAvatar: AVATAR }));

describe('v13.1.0 news captions and the tunnel popup', () => {
  it('two names side by side are never cut: every club, and the longest player name', () => {
    for (const { club: c } of ALL_CLUBS_WITH_LEAGUE) {
      expect(banner(metaOf('touchline_feud', { rightColor: c.primaryColor, leftLabel: 'FC 유나이티드 드림', rightLabel: c.name }))).toContain(`>FC 유나이티드 드림 vs ${c.name}<`);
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
        const legs = new Set(SKIN.map((ink) => tunnel.palette[ink]).filter(Boolean));
        for (const ink of ['k', 'l', 'm', 'i', 'j', 'Y']) if (legs.has(popup[ink])) bare.push(`${other.name} ${away ? 'away' : 'home'} ${ink}`);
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
    for (const { club: us } of ALL_CLUBS_WITH_LEAGUE)
      for (const { club: them } of ALL_CLUBS_WITH_LEAGUE.filter((_, i) => i % 7 === 0))
        for (const away of [false, true]) {
          const { ours, theirs } = sidesOf([[us.primaryColor, us.secondaryColor], [them.primaryColor, them.secondaryColor]], away);
          const inks = newsInks({ palette: HOUSE, paint: () => [] }, ours, theirs);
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
