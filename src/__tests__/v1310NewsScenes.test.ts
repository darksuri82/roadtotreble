import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NewsFeedPanel } from '../components/common/NewsFeedModal';
import { NewsHeroVisualSvg } from '../components/common/NewsHeroVisualSvg';
import { HOUSE } from '../components/common/newsPhotos/photoKit';
import { newsInks } from '../components/common/newsScenes/newsInks';
import { resolveSceneArt, sceneInks } from '../components/common/pixelEventScenes/sceneArts';
import { ALL_CLUBS_WITH_LEAGUE, ALL_PLAYERS } from '../engine/dataLoader';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { NewsHeroVisualMeta, SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { ManagerAvatarConfig } from '../types/game';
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

const metaOf = (kind: NewsHeroVisualMeta['kind'], over: Partial<NewsHeroVisualMeta> = {}): NewsHeroVisualMeta => ({
  kind,
  leftLabel: '아스널',
  rightLabel: '맨체스터 시티',
  ...over,
});
const banner = (meta: NewsHeroVisualMeta): string => renderToStaticMarkup(createElement(NewsHeroVisualSvg, { meta, managerAvatar: AVATAR }));

describe('v13.1.0 news captions and the numbers on the shirts', () => {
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
          for (const room of ['locker_defeat_silence'] as const) {
            const { P, N, L } = sceneInks(resolveSceneArt(room)!, ours.kit.primary, ours.kit.secondary);
            check(`${room} ${us.name} ${them.name} ${away}`, P, N);
            expect(L).toBe(N);
          }
        }
    expect(faint).toEqual([]);
  }, 30_000);
});
