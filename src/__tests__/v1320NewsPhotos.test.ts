import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { NewsFeedPanel } from '../components/common/NewsFeedModal';
import { NEWS_HERO_SCENE_IDS, NewsHeroVisualSvg } from '../components/common/NewsHeroVisualSvg';
import { NEWS_PHOTOS, NEWS_STORY_KINDS, photosFor, photosOfLeads, pickNewsPhoto, type NewsPhotoId } from '../components/common/newsPhotos/photoDesk';
import { resolveNewsHeroCast } from '../engine/playerArtIdentity';
import { scoreCells } from '../components/common/newsPhotos/photoKit';
import type { NewsPhoto } from '../components/common/newsPhotos/photoTypes';
import type { SceneArt } from '../components/common/pixelEventScenes/sceneTypes';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { getMatchSpriteArt, toMatchSpritePlayer } from '../engine/matchSpriteArt';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { NewsHeroVisualMeta, SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { ManagerAvatarConfig } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';

vi.mock('../store/GameContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/GameContext')>()),
  useGame: () => ({ state: { starters: [], bench: [], youthSquad: [], season: null, dynasty: null, userClub: { name: '아스널', primaryColor: '#ef0107', secondaryColor: '#ffffff' } } }),
}));

const IDS = Object.keys(NEWS_PHOTOS) as NewsPhotoId[];
const MAX_NODES = 900;
const MAX_COLORS = 26;

const real = (name: string): Player => {
  const found = ALL_PLAYERS.find((p) => p.name === name && !p.isLegend);
  if (!found) throw new Error(name);
  return found;
};
const DEFENDER = real('대니얼 밸러드');
const KEEPER = real('잔루이지 돈나룸마');
const PUPIL = real('엘링 홀란');
const AVATAR: ManagerAvatarConfig = { gender: 'male', skinTone: 'light', hairStyle: 'fluffy', hairColor: 'brown', outfit: 'classic_suit' };

type Pair = readonly [readonly [string, string], readonly [string, string]];
/** plain, same colour twice, black against white, yellow against green */
const PAIRS: readonly Pair[] = [
  [['#ef0107', '#ffffff'], ['#6cabdd', '#1c2c5b']],
  [['#1d4ed8', '#fde047'], ['#034694', '#ffffff']],
  [['#111111', '#ffffff'], ['#ffffff', '#111111']],
  [['#fde100', '#111111'], ['#0f766e', '#ffffff']],
];
const club = ([primary, secondary]: readonly [string, string]) => ({ primary, secondary });

const metaOf = (kind: NewsHeroVisualMeta['kind'], over: Partial<NewsHeroVisualMeta> = {}): NewsHeroVisualMeta => ({
  kind,
  leftLabel: '아스널',
  rightLabel: '맨체스터 시티',
  rightColor: '#6cabdd',
  ...over,
});

const banner = (meta: NewsHeroVisualMeta, photo?: NewsPhotoId, [ours, theirs]: Pair = PAIRS[0]): string =>
  renderToStaticMarkup(
    createElement(NewsHeroVisualSvg, {
      meta,
      photo,
      managerAvatar: AVATAR,
      clubPrimaryColor: ours[0],
      clubSecondaryColor: ours[1],
      castSources: {
        starters: [KEEPER, DEFENDER],
        bench: [],
        clubName: '아스널',
        clubPrimaryColor: ours[0],
        clubSecondaryColor: ours[1],
        clubs: [{ id: 'r', name: '맨체스터 시티', shortName: '맨시티', primaryColor: theirs[0], secondaryColor: theirs[1] } as unknown as Club],
      },
    }),
  );

const photoIn = (html: string) => /data-news-photo="([^"]*)"/.exec(html)?.[1] as NewsPhotoId;
const picture = (html: string) => html.slice(html.indexOf('<svg'), html.lastIndexOf('</svg>'));
const planes = (html: string) => [...html.matchAll(/<g[^>]*data-news-plane="[^"]*">(?:<path[^>]*><\/path>)*<\/g>/g)].map((m) => m[0]).join('');
const captionOf = (html: string) => html.slice(html.lastIndexOf('</svg>'));
const artsOf = ({ art }: NewsPhoto): readonly SceneArt[] => ('paint' in art ? [art] : [art.ours, art.theirs, art.neutral]);
const peopleOf = (id: NewsPhotoId, meta: NewsHeroVisualMeta) => {
  const { people } = NEWS_PHOTOS[id];
  return (typeof people === 'function' ? people(meta) : people) ?? [];
};

/** every way a story of a kind can be told */
const TOLD: readonly Partial<NewsHeroVisualMeta>[] = [
  {},
  { playerName: DEFENDER.name, playerPosition: 'DF' },
  { isWin: true, venue: 'home', scoreText: '3 - 1', playerName: DEFENDER.name, playerPosition: 'DF' },
  { isLoss: true, venue: 'away', scoreText: '0 - 2' },
  { isLoss: true, venue: 'home', scoreText: '1 - 10', playerName: PUPIL.name },
  { isWin: false, isLoss: false, venue: 'neutral', scoreText: 'PK 4-3', stance: 'calm' },
  { stance: 'edgy', pressName: '프리미어 데일리', attitude: 'provoke', foeName: PUPIL.name },
  { stance: 'silent', attitude: 'respect', badgeText: '이달의 선수', scoreText: 'VS' },
  { badgeText: '이달의 감독 · 사기 +1' },
  { badgeText: '발롱도르 수상', playerName: DEFENDER.name },
  { badgeText: '20R 개인 순위', playerName: DEFENDER.name },
  { badgeText: 'UCL 우승', isWin: true },
  { badgeText: '리그 우승', isWin: true },
  { badgeText: '영입 무산 · €45M', playerName: '제이든 산초' },
  { badgeText: '계약 해지 · FA', rightLabel: 'FA' },
  { badgeText: '€45M 매각' },
  { badgeText: '1군 콜업', playerName: DEFENDER.name },
  { badgeText: '유스 급성장 +3', playerName: DEFENDER.name },
  { badgeText: '34세 · 거취 미정', playerAge: 34 },
  { badgeText: '리그 준우승', rightLabel: '준우승', isLoss: true },
  { badgeText: '20R까지', rightLabel: undefined, rightColor: undefined },
  { badgeText: '매직넘버 3', scoreText: 'M-3', playerName: KEEPER.name, playerPosition: 'GK' },
];
const ROUNDS = [1, 6, 12, 18, 22, 30, 38, 99];

let indexCss = '';
beforeAll(async () => {
  const fsModule = 'node:fs';
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(/* @vite-ignore */ fsModule);
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

describe('v13.2.0 news photos', () => {
  it('every kind of story has pictures of its own, and every picture is used', () => {
    expect(NEWS_HERO_SCENE_IDS).toBe(NEWS_STORY_KINDS);
    expect(IDS.length).toBeGreaterThanOrEqual(90);
    const used = new Set<NewsPhotoId>();
    for (const kind of NEWS_STORY_KINDS)
      for (const over of TOLD)
        for (const round of ROUNDS) {
          const fit = photosFor(metaOf(kind, over), { round, competition: 'league' });
          expect(fit.length, `${kind} ${JSON.stringify(over)} ${round}`).toBeGreaterThan(0);
          expect(new Set(fit).size, kind).toBe(fit.length);
          fit.forEach((id) => used.add(id));
        }
    expect(IDS.filter((id) => !used.has(id))).toEqual([]);
  });

  it.each(IDS)('%s: flat dots of the one set of paints, no hole in it, the same every time', (id) => {
    for (const art of artsOf(NEWS_PHOTOS[id])) {
      const [first, second] = [art.paint(), art.paint()];
      expect(second.map((l) => [...l.canvas.bake()])).toEqual(first.map((l) => [...l.canvas.bake()]));
      expect(first[0].plane).toBe('back');
      expect(first[0].motion).toBeUndefined();
      let holes = 0;
      for (let y = 0; y < 144; y++) for (let x = 0; x < 360; x++) if (!first[0].canvas.at(x, y)) holes++;
      expect(holes).toBe(0);
    }
    for (const pair of PAIRS)
      for (const venue of ['home', 'away', undefined] as const) {
        const meta = metaOf('hattrick_blitz', { playerName: DEFENDER.name, playerPosition: 'DF', scoreText: '3 - 1', isWin: true, venue });
        const html = planes(picture(banner(meta, id, pair)));
        expect(html).not.toMatch(/gradient|filter|blur|opacity|<text|<image|<ellipse|<circle|stroke|undefined|NaN/i);
        const fills = new Set([...html.matchAll(/ fill="([^"]*)"/g)].map((m) => m[1]));
        for (const fill of fills) expect(fill).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i);
        expect(fills.size).toBeLessThanOrEqual(MAX_COLORS);
        // a path without a fill would mean an ink missing from the palette
        expect((html.match(/<path/g) ?? []).length).toBe((html.match(/ fill="/g) ?? []).length);
        expect((picture(banner(meta, id, pair)).match(/<[a-z]/g) ?? []).length).toBeLessThanOrEqual(MAX_NODES);
      }
  });

  it('lights that come and go use classes that reduced motion switches off', () => {
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    const classes = new Set(IDS.flatMap((id) => artsOf(NEWS_PHOTOS[id]).flatMap((art) => art.paint().flatMap((l) => (l.motion ? [l.motion] : [])))));
    expect(classes.size).toBeGreaterThan(0);
    for (const cls of classes) expect(reduced.slice(0, reduced.indexOf('display: none'))).toContain(`.${cls}`);
  }, 30_000);

  it('no two pictures share a background', () => {
    const backs = new Map<string, NewsPhotoId>();
    const twins: string[] = [];
    for (const id of IDS) {
      const { canvas } = artsOf(NEWS_PHOTOS[id])[0].paint()[0];
      const print = JSON.stringify([...canvas.bake()]);
      const other = backs.get(print);
      if (other) twins.push(`${id} = ${other}`);
      backs.set(print, id);
    }
    expect(twins).toEqual([]);
  }, 30_000);

  it('a named player is in the picture whose caption has his name, in the shirt he wears in the story', () => {
    for (const kind of NEWS_STORY_KINDS) {
      if (kind === 'gk_heroics') continue;
      const meta = metaOf(kind, { playerName: DEFENDER.name, playerSeed: DEFENDER.id, playerOvr: DEFENDER.ovr, playerPosition: 'DF' });
      for (const id of photosFor(meta)) {
        const html = banner(meta, id);
        const shown = peopleOf(id, meta).some((p) => p.who === 'star');
        expect(html.includes(`data-match-player="${DEFENDER.id}"`), `${kind} ${id}`).toBe(shown);
        expect(captionOf(html).includes(DEFENDER.name), `${kind} ${id}`).toBe(shown || kind === 'ex_player_wall');
      }
    }
  });

  it('he has our shirt on, after a move the new one, and an old pupil the shirt of his new club', () => {
    const [ours, theirs] = PAIRS[0];
    const MATCH = resolveMeetingKits(club(ours), club(theirs), false);
    const WEARS = {
      wonderkid_rising: { ...club(ours), shorts: undefined },
      hattrick_blitz: MATCH.ours,
      transfer_here_we_go: { ...club(theirs), shorts: undefined },
      ex_player_goal: MATCH.theirs,
    } as const;
    for (const kind of ['wonderkid_rising', 'hattrick_blitz', 'transfer_here_we_go', 'ex_player_goal'] as const) {
      const isMatch = kind === 'ex_player_goal' || kind === 'hattrick_blitz';
      const meta = metaOf(kind, { playerName: DEFENDER.name, playerSeed: DEFENDER.id, ...(isMatch ? { venue: 'home' as const } : {}) });
      const kit = WEARS[kind];
      for (const id of photosFor(meta)) {
        const him = peopleOf(id, meta).find((p) => p.who === 'star');
        if (!him || !('shirt' in him) || him.tone || him.shirt === 'bib') continue;
        const html = banner(meta, id);
        const { paths } = getMatchSpriteArt({ player: toMatchSpritePlayer(DEFENDER), kitPrimary: kit.primary, kitSecondary: kit.secondary, kitShorts: kit.shorts, action: him.action, frame: him.frame, view: him.view, faceMood: him.faceMood });
        for (const p of paths) expect(html.includes(`<path d="${p.d}" fill="${p.fill}"`), `${kind} ${id}`).toBe(true);
      }
    }
  });

  it('stories about a player show him; nobody cheers over a lost match', () => {
    const ABOUT_HIM = ['transfer_here_we_go', 'rival_betrayal', 'transfer_war_hijack', 'fa_contract_drama', 'summer_bosman', 'training_awakening', 'wonderkid_rising', 'youth_debut_tunnel', 'veteran_farewell', 'gk_heroics', 'medical_injury_blow', 'ex_player_goal', 'ex_player_wall', 'hattrick_blitz'] as const;
    for (const kind of ABOUT_HIM)
      for (const over of [{}, { isWin: true, venue: 'home' as const }, { isLoss: true, venue: 'away' as const }]) {
        const meta = metaOf(kind, { playerName: DEFENDER.name, playerPosition: 'DF', ...over });
        for (const id of photosFor(meta)) expect(peopleOf(id, meta).some((p) => p.who === 'star'), `${kind} ${id}`).toBe(true);
      }
    // the club of the picture lost: none of its people jump for joy
    const HAPPY = /^(celebrate|react_(?:fist|joy|arms_up))/;
    for (const kind of ['crisis_press', 'medical_injury_blow', 'tactical_pressure'] as const) {
      const meta = metaOf(kind, { isLoss: true, venue: 'home', playerName: DEFENDER.name, scoreText: '0 - 2' });
      for (const id of photosFor(meta))
        for (const p of peopleOf(id, meta)) if ('action' in p && p.who === 'star') expect(p.action, `${kind} ${id}`).not.toMatch(HAPPY);
    }
  });

  it('no picture says more than the story does', () => {
    const fit = (kind: NewsHeroVisualMeta['kind'], over: Partial<NewsHeroVisualMeta>) => photosFor(metaOf(kind, over));
    // the prize is handed over at the gala and nowhere else, and the manager's own prize is his
    for (const badgeText of ['20R 개인 순위', 'UCL 개인 순위', '시즌 12골 4도움', '이달의 선수']) {
      expect(fit('awards_gala', { badgeText })).not.toContain('gala_stage');
      expect(fit('awards_gala', { badgeText })).not.toContain('red_carpet');
    }
    expect(fit('awards_gala', { badgeText: '발롱도르 수상' })).toContain('gala_stage');
    expect([...fit('awards_gala', { badgeText: '이달의 감독 · 사기 +1' })].sort()).toEqual(['monthly_award', 'press_corridor']);
    expect(fit('title_parade', { badgeText: '리그 우승', isWin: true })).not.toContain('trophy_lift');
    expect(fit('title_parade', { badgeText: 'UCL 우승', isWin: true })).toContain('trophy_lift');
    // he never came, or he is gone: nobody watches him train or begs him to stay
    for (const over of [{ badgeText: '영입 무산 · €45M' }, { badgeText: '계약 해지 · FA', rightLabel: 'FA' }])
      for (const id of ['trains_alone', 'fan_banner', 'scouts_stand'] as const) expect(fit('transfer_war_hijack', over)).not.toContain(id);
    expect(fit('fa_contract_drama', {})).not.toContain('door_left');
    // second place without a match: nobody else celebrates in the picture
    for (const scoreText of [undefined, '2위'])
      for (const id of ['grass_alone', 'restart', 'scoreboard_night'] as const) expect(fit('crisis_press', { isLoss: true, scoreText })).not.toContain(id);
    // an upset away from home is no feast on our own grass
    for (const venue of ['away', 'neutral'] as const)
      for (const id of ['small_ground', 'pitch_invasion'] as const) expect(fit('cup_giant_killing', { isWin: true, venue })).not.toContain(id);
    expect(fit('veteran_farewell', { badgeText: '34세 · 거취 미정' })).toEqual(['end_stand_back', 'mixed_zone', 'night_extra']);
    expect(fit('youth_debut_tunnel', { badgeText: '1군 콜업' })).not.toContain('sub_board');
    expect(fit('commercial_deal', { badgeText: '€45M 매각' })).not.toContain('sign_lift');
    expect(fit('wonderkid_rising', { badgeText: '파워 헤더 습득' })).not.toContain('academy');
    for (const id of ['captains_toss', 'slide_duel'] as const) {
      expect(fit('tactical_bigmatch', { rightLabel: undefined, rightColor: undefined })).not.toContain(id);
      expect(fit('tactical_bigmatch', { rightLabel: '4위', rightColor: undefined })).not.toContain(id);
    }
    // the cup waits with its ribbons when the title can really be decided
    expect(fit('title_race_magic', { badgeText: '리그 1위' })).not.toContain('trophy_case');
    expect(fit('title_race_magic', { badgeText: '매직넘버 3' })).toContain('trophy_case');
    // a goal against us by our old pupil is no feast of ours, and he has more than one picture on every ground
    for (const attitude of ['respect', 'provoke', undefined] as const)
      for (const venue of ['home', 'away'] as const) {
        const pool = fit('ex_player_goal', { attitude, venue, isLoss: true, playerName: PUPIL.name });
        expect(pool.length).toBeGreaterThanOrEqual(3);
        for (const id of ['fans_heads', 'corner_slide', 'bench_hug'] as const) expect(pool).not.toContain(id);
      }
    // a keeper keeps goal
    const keeper = { playerName: KEEPER.name, playerPosition: 'GK' as const, isLoss: true, scoreText: '0 - 2' };
    for (const kind of ['crisis_press', 'derby_clash', 'tactical_bigmatch', 'wonderkid_rising', 'training_awakening'] as const) {
      expect(fit(kind, keeper).length, kind).toBeGreaterThanOrEqual(3);
      for (const id of ['restart', 'slide_duel', 'air_duel', 'ground_kick', 'night_extra'] as const) expect(fit(kind, keeper), kind).not.toContain(id);
    }
  });

  it('the man who got away is not in our shirt, and a story with one club shows no second one', () => {
    const castOf = (over: Partial<NewsHeroVisualMeta>) =>
      resolveNewsHeroCast(metaOf('transfer_war_hijack', { playerName: '제이든 산초', ...over }), { starters: [], bench: [], clubName: '아스널', clubPrimaryColor: '#ef0107', clubSecondaryColor: '#ffffff', clubs: [] });
    expect(castOf({ badgeText: '영입 무산 · €45M' }).wears).toBe('right');
    expect(castOf({ badgeText: '시장가보다 +20%' }).wears).toBe('left');
    expect(castOf({ rightLabel: undefined, rightColor: undefined }).right.primary).toBe('#64748b');
  });

  it('winter only comes in winter', () => {
    const months = (round: number, competition: 'league' | 'cup' | 'ucl' = 'league') => photosFor(metaOf('training_awakening', { playerName: DEFENDER.name }), { round, competition });
    expect(months(3)).not.toContain('snow_training');
    expect(months(20)).toContain('snow_training');
    expect(months(34)).not.toContain('snow_training');
    expect(months(20, 'ucl')).not.toContain('snow_training');
  });

  it('the board in the ground shows the real score or is not in the picture', () => {
    const digits = (html: string) => (/<g[^>]*data-news-score="">.*?<\/g>/.exec(html)?.[0].match(/<rect/g) ?? []).length;
    for (const scoreText of ['3 - 1', '0 - 2', '1 - 10']) {
      const meta = metaOf('crisis_press', { isLoss: true, scoreText });
      expect(photosFor(meta), scoreText).toContain('scoreboard_night');
      expect(digits(banner(meta, 'scoreboard_night')), scoreText).toBe(scoreCells(scoreText)?.length);
    }
    for (const scoreText of ['VS', 'PK 4-3', '+3', '1위', undefined]) expect(photosFor(metaOf('crisis_press', { isLoss: true, scoreText })), scoreText).not.toContain('scoreboard_night');
  });

  it('a stand belongs to the hosts', () => {
    const hosted = IDS.filter((id) => !('paint' in NEWS_PHOTOS[id].art));
    expect(hosted.length).toBeGreaterThan(10);
    for (const id of hosted) {
      const [home, away] = (['home', 'away'] as const).map((venue) => planes(picture(banner(metaOf('derby_clash', { venue }), id))));
      expect(home === away, id).toBe(false);
    }
  });

  it('the caption: two clubs, two men, or the man in the picture', () => {
    expect(captionOf(banner(metaOf('touchline_feud')))).toContain('아스널 vs 맨체스터 시티');
    expect(captionOf(banner(metaOf('ex_player_wall', { playerName: DEFENDER.name, playerPosition: 'DF', foeName: PUPIL.name })))).toContain(`${DEFENDER.name} vs ${PUPIL.name}`);
    expect(captionOf(banner(metaOf('press_night', { rightLabel: undefined })))).toContain('아스널');
    expect(captionOf(banner(metaOf('hattrick_blitz', { playerName: PUPIL.name, goalCount: 3 }), 'net_goal'))).toContain(`${PUPIL.name} · 3골`);
    const keeper = banner(metaOf('ex_player_wall', { foeName: PUPIL.name }));
    expect(captionOf(keeper)).toContain(KEEPER.name);
    expect(keeper).toContain(`data-match-player="${KEEPER.id}"`);
  });

  it('the caption sets two clubs against each other only where there are two', () => {
    const line = (meta: NewsHeroVisualMeta, id: NewsPhotoId) => captionOf(banner(meta, id));
    expect(line(metaOf('derby_clash'), 'bus_night')).toContain('아스널 vs 맨체스터 시티');
    for (const [meta, id] of [
      [metaOf('title_parade', { rightLabel: '리그 챔피언' }), 'cabinet'],
      [metaOf('press_night', { pressName: '프리미어 데일리' }), 'press_desk_night'],
      [metaOf('crisis_press', { rightLabel: '준우승', rightColor: undefined, isLoss: true }), 'press_backs'],
      [metaOf('commercial_deal', { badgeText: '€45M 매각' }), 'boardroom_deal'],
    ] as const) {
      expect(line(meta, id), meta.kind).not.toContain(' vs ');
      expect(line(meta, id), meta.kind).toContain('아스널');
    }
    // a story without any club in it is about ours
    expect(line({ kind: 'stadium_sellout', badgeText: '매진' }, 'full_house')).toContain('아스널');
    // the man who was sold has a name
    expect(line(metaOf('commercial_deal', { badgeText: '€45M 매각', playerName: PUPIL.name }), 'gate_car')).toContain(PUPIL.name);
  });

  it('a kind this version does not know and a story without anything still have a picture', () => {
    for (const meta of [{ kind: 'something_new' as NewsHeroVisualMeta['kind'] }, ...NEWS_STORY_KINDS.map((kind) => ({ kind }))]) {
      const html = renderToStaticMarkup(createElement(NewsHeroVisualSvg, { meta }));
      expect(photoIn(html)).toBeTruthy();
      expect(html).not.toMatch(/undefined|NaN/);
    }
  });
});

describe('v13.2.0 which picture a story gets', () => {
  it('the same story has the same picture, and the next stories of its kind have others until all were seen', () => {
    for (const kind of NEWS_STORY_KINDS) {
      const leads = Array.from({ length: 30 }, (_, i) => ({ meta: metaOf(kind, { playerName: DEFENDER.name, isLoss: true, scoreText: '0 - 1' }), round: i + 1, competition: 'league' as const }));
      const seen = photosOfLeads(leads);
      expect(photosOfLeads(leads)).toEqual(seen);
      const pool = Math.min(...leads.map(({ meta, ...at }) => photosFor(meta, at).length));
      for (let i = pool; i <= seen.length; i++) expect(new Set(seen.slice(i - pool, i)).size, `${kind} ${i}`).toBe(pool);
    }
  });

  it('a picture that was just in the paper is passed over for another one that fits', () => {
    const meta = metaOf('crisis_press', { isLoss: true });
    const at = { round: 7, competition: 'league' as const };
    const pool = photosFor(meta, at);
    const seen: NewsPhotoId[] = [];
    for (let i = 0; i < pool.length; i++) seen.push(pickNewsPhoto(meta, at, seen));
    expect([...seen].sort()).toEqual([...pool].sort());
    // all of them were shown: the one from longest ago
    expect(pickNewsPhoto(meta, at, seen)).toBe(seen[0]);
  });

  it('the news page opens with a picture the page did not have in the last three rounds', () => {
    const item = (round: number) =>
      ({ id: `n${round}`, round, competition: 'league', category: 'media', sourceLabel: '신문', headline: '제목', body: '본문', priority: 50, topicKey: `n${round}`, visualMeta: metaOf('crisis_press', { isLoss: true, scoreText: '0 - 2', playerName: DEFENDER.name }) }) as unknown as SeasonNewsItem;
    const page = (upTo: number) =>
      photoIn(
        renderToStaticMarkup(
          createElement(NewsFeedPanel, {
            feed: { items: Array.from({ length: 6 }, (_, i) => item(upTo - i)), communityPosts: [] } as unknown as SeasonNewsFeedState,
            clubName: '아스널',
            onMarkRead: () => undefined,
          }),
        ),
      );
    const shown = Array.from({ length: 20 }, (_, i) => page(i + 8));
    for (let i = 1; i < shown.length; i++) expect(shown.slice(Math.max(0, i - 3), i), `round ${i + 8}`).not.toContain(shown[i]);
  });
});
