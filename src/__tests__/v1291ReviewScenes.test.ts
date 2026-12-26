import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PixelAcademyBannerSvg } from '../components/common/PixelAcademyBannerSvg';
import { PenaltyShootoutVisual } from '../components/common/PenaltyShootoutVisual';
import { PixelEventSceneBanner, SCENE_META, getManagerSceneLook } from '../components/common/PixelEventSceneBanner';
import { BOARDROOM } from '../components/common/pixelEventScenes/boardroom';
import { MANAGER_OFFICE } from '../components/common/pixelEventScenes/managerOffice';
import { SCENE_ARTS } from '../components/common/pixelEventScenes/sceneArts';
import { getManagerAvatarArt, type ManagerPoseId } from '../components/common/PixelManagerAvatar';
import { getPixelTrophyRects, type PixelTrophyVariant } from '../components/common/PixelTrophySvg';
import { PixelDynastyEpilogueSvg, type DynastyEpilogueSceneId } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { SeasonBridgePixelSceneSvg, type SeasonBridgeSceneMood } from '../components/dynasty/SeasonBridgePixelSceneSvg';
import cupChampionSrc from '../components/league/CupChampionModal.tsx?raw';
import phoneMessagesSrc from '../components/phone/PhoneMessagesTab.tsx?raw';
import { StoryPixelSceneSvg } from '../components/story/StoryPixelSceneSvg';
import { ALL_MANAGER_EVENTS, resolveManagerEventSceneId } from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import { STORY_SCENARIOS } from '../data/story/storyRegistry';
import {
  applyPortalTransition,
  buildClubhouseCampusMap,
  createClubhouseWorld,
  getPortalLabelWorldY,
} from '../engine/clubhouseMapEngine';
import { CLUBHOUSE_TILE_SIZE, ProceduralClubhouseAtlas } from '../engine/clubhousePixelAtlas';
import { getInboxAttachmentScene } from '../engine/managerPhoneEngine';
import { toMatchSpritePlayer } from '../engine/matchSpriteArt';
import { createInitialState } from '../store/GameContext';
import type { ManagerEventSceneId } from '../types/condition';
import type { ManagerInboxItem } from '../types/managerPhone';
import type { Player } from '../types/player';
import { nameTagWidth, placeNameTags, NAME_TAG_HEIGHT } from '../utils/nameTagLayout';
import { playerFamilyName } from '../utils/playerShortName';

const SCENE_IDS = Object.keys(SCENE_META) as ManagerEventSceneId[];

function banner(sceneId: ManagerEventSceneId, props: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId, ...props }));
}

function luminance(hex: string): number {
  const s = hex.replace('#', '');
  const full = s.length === 3 ? [...s].map((ch) => ch + ch).join('') : s;
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
  return r * 0.3 + g * 0.59 + b * 0.11;
}

/** Is this very face and stance somewhere in the markup? */
function shows(html: string, art: ReturnType<typeof getManagerAvatarArt>): boolean {
  return art.paths.every((p) => html.includes(p.d));
}

describe('v12.91 review: event scene pictures', () => {
  it('names the room and never says home or away wrongly', () => {
    expect(SCENE_META.locker_home.label).toBe('라커룸');
    expect(SCENE_META.press_hostile_away.label).toBe('원정 기자회견장');
    for (const { label } of Object.values(SCENE_META)) expect(label).not.toMatch(/홈 /);
  });

  it('hangs the row of old photos the board event talks about, the last frame empty', () => {
    // gold lit edge of a frame, 24 wide, on its own at the top of each frame
    const back = BOARDROOM.paint().filter((l) => l.plane === 'back').map((l) => l.canvas);
    const frames = back.flatMap((c) => [...c.bake()]).flatMap(([ink, d]) =>
      [...d.matchAll(/M(\d+) 26h24/g)].map((m) => ({ ink, x: Number(m[1]) })),
    );
    frames.sort((a, b) => a.x - b.x);
    expect(frames).toHaveLength(5);
    expect(new Set(frames.slice(0, 4).map((f) => f.ink)).size).toBe(1);
    expect(frames[4].ink).not.toBe(frames[0].ink);
  });

  it('keeps the crumpled drafts on the desk top, not in the air', () => {
    const front = MANAGER_OFFICE.paint().filter((l) => l.plane === 'front').map((l) => l.canvas);
    const cells = front.flatMap((c) => [...c.bake()]).flatMap(([, d]) =>
      [...d.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) })),
    );
    // the wall above the far end of the desk stays free: they used to hang there at y 87
    expect(cells.filter((c) => c.x >= 308 && c.x <= 332 && c.y >= 84 && c.y < 92)).toEqual([]);
    expect(cells.some((c) => c.x >= 308 && c.x <= 332 && c.y >= 94 && c.y <= 101)).toBe(true);
  });

  it.each(['locker_defeat_silence', 'training_rainy_ground'] as const)(
    '%s: boots stand out from the floor shadow and end in a brighter sole',
    (id) => {
      const art = SCENE_ARTS[id]!;
      const shadow = luminance(art.palette['0'] ?? art.palette['1']!);
      const lines = art.paint().flatMap((l) => [...l.canvas.bake()]);
      const inks = new Set(lines.map(([ink]) => ink));
      const boot = luminance(art.palette['5']!);
      const sole = luminance(art.palette[id === 'locker_defeat_silence' ? '7' : '6']!);
      expect(inks.has('5')).toBe(true);
      expect(boot - shadow).toBeGreaterThan(30);
      expect(sole).toBeGreaterThan(boot);
    },
  );

  it('draws the manager in one size in every scene, beside a board that hangs in the middle', () => {
    for (const compact of [false, true]) {
      const sizes = new Set(
        // the pictures of the tunnel have the people in them
        SCENE_IDS.filter((id) => id !== 'stadium_tunnel').map((id) => /class="[^"]*(h-auto w-[^\s"]+ sm:w-[^\s"]+)/.exec(banner(id, { compact }))?.[1]),
      );
      expect(sizes.size).toBe(1);
      expect([...sizes][0]).toBeTruthy();
    }
    const left = (id: ManagerEventSceneId) => Number(/left:([\d.]+)%/.exec(banner(id))?.[1]);
    expect(left('press_official')).toBe(50);
    for (const id of ['locker_home', 'video_analysis_room', 'locker_prematch_tactics', 'club_trophy_corridor'] as const) {
      expect(Math.abs(left(id) - 50)).toBeGreaterThan(8);
    }
  });

  it('does not smile after a lost match', () => {
    for (const look of [
      getManagerSceneLook('locker_defeat_silence'),
      getManagerSceneLook('press_night_flash'),
      getManagerSceneLook('press_mixed_zone', 'L'),
      getManagerSceneLook('celebration_locker', 'L'),
    ]) {
      expect(look).toEqual({ expression: 'grim', pose: 'arms_crossed_smug' });
    }
    expect(getManagerSceneLook('press_mixed_zone', 'W').expression).toBe('default');
    const grim = getManagerAvatarArt({ expression: 'grim' }).paths.map((p) => p.d).join();
    expect(grim).not.toBe(getManagerAvatarArt({ expression: 'default' }).paths.map((p) => p.d).join());
    expect(banner('press_mixed_zone', { matchOutcome: 'L' })).not.toBe(banner('press_mixed_zone', { matchOutcome: 'W' }));
  });
});

describe('v12.91 review: all eight repainted scenes can be seen', () => {
  const item = (templateId: string) => ({ templateId }) as ManagerInboxItem;

  it('gives every repainted scene at least one event', () => {
    const used = new Set(
      [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS].map((template) => resolveManagerEventSceneId({ template })),
    );
    for (const id of Object.keys(SCENE_ARTS) as ManagerEventSceneId[]) expect(used.has(id), id).toBe(true);
  });

  it('shows the contract table with the proposal on the phone, as a bare picture', () => {
    expect(COMMERCIAL_MANAGER_EVENTS.some((t) => getInboxAttachmentScene(item(t.id)) === 'commercial_boardroom')).toBe(true);
    expect(phoneMessagesSrc).toMatch(/sceneId=\{attached\}/);
    const bare = banner('commercial_boardroom', { bare: true, compact: true, managerName: '홍길동' });
    expect(bare).not.toContain(SCENE_META.commercial_boardroom.label);
    expect(bare).not.toContain('홍길동');
    expect(bare).toContain('viewBox="0 0 360 144"');
  });
});

describe('v12.91 review: penalty ball', () => {
  const club = (id: string, name: string) => ({ id, name, shortName: name, primaryColor: '#10b981', secondaryColor: '#0f172a' });
  const render = (scored: boolean, kickerName: string) =>
    renderToStaticMarkup(
      createElement(PenaltyShootoutVisual, {
        homeClub: club('user-club', '홈'),
        awayClub: club('b', '원정'),
        homeTeamId: 'user-club',
        awayTeamId: 'b',
        homeScore: 1,
        awayScore: 1,
        kicks: [{ round: 1, teamId: 'user-club', kickerName, scored }],
        revealedCount: 1,
        winnerId: null,
        myClubId: 'user-club',
        inProgress: true,
        variant: 'broadcast',
      } as unknown as Parameters<typeof PenaltyShootoutVisual>[0]),
    );

  it('shrinks the ball around itself and ends on the line it was struck along', () => {
    for (const name of ['가', '나', '다', '라', '마', '바']) {
      const html = render(true, name);
      expect(html).toMatch(/transform-origin:180px 112px/);
      const dx = Number(/--pk-dx:(-?\d+)px/.exec(html)?.[1]);
      const dy = Number(/--pk-dy:(-?\d+)px/.exec(html)?.[1]);
      const end = /d="M 180 114 Q -?[\d.]+ -?[\d.]+ (\d+) (\d+)"/.exec(html);
      expect([180 + dx, 112 + dy]).toEqual([Number(end?.[1]), Number(end?.[2])]);
    }
  });

  it('drops a saved or missed ball on the grass in front of the goal', () => {
    for (const name of ['가', '나', '다', '라', '마', '바']) {
      const html = render(false, name);
      const dy = Number(/--pk-dy:(-?\d+)px/.exec(html)?.[1]);
      const bounce = Number(/--pk-(?:ry|by|rebound-y):(-?\d+)px/.exec(html)?.[1]);
      expect(112 + dy + bounce).toBe(86);
    }
  });
});

describe('v12.91 review: trophies', () => {
  const HANDLED: PixelTrophyVariant[] = [
    'league', 'epl_league', 'cup', 'fa_cup', 'copa_del_rey', 'coppa_italia', 'coupe_de_france', 'ucl',
  ];

  it.each(HANDLED)('%s: both handles grow out of the cup in metal, not in outline black', (variant) => {
    const metal = new Set<string>();
    for (const r of getPixelTrophyRects(variant).rects) {
      if (luminance(r.fill) >= 70) for (let i = 0; i < r.w; i += 1) metal.add(`${r.x + i},${r.y}`);
    }
    const xs = [...metal].map((k) => Number(k.split(',')[0]));
    const start = [...metal].find((k) => Number(k.split(',')[0]) === Math.min(...xs))!;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const [x, y] = queue.pop()!.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const key = `${x + dx},${y + dy}`;
          if (metal.has(key) && !seen.has(key)) {
            seen.add(key);
            queue.push(key);
          }
        }
      }
    }
    // walking over metal from the tip of the left handle reaches the tip of the right one
    expect(Math.max(...[...seen].map((k) => Number(k.split(',')[0])))).toBe(Math.max(...xs));
  });

  it('keeps the three columns of the cup popup inside a 360px screen', () => {
    // 360 - 2 x 16 (backdrop) - 2 border - 2 x 20 (panel)
    const inner = 360 - 32 - 2 - 40;
    expect(cupChampionSrc).toMatch(/items-end justify-center gap-1\.5 sm:gap-5/);
    expect(cupChampionSrc).toMatch(/bg-amber-500\/10 px-1 py-4 sm:px-6/);
    expect(cupChampionSrc.match(/max-w-\[82px\] sm:max-w-\[92px\]/g)).toHaveLength(2);
    expect(82 + 6 + (96 + 8 + 2) + 6 + 82).toBeLessThanOrEqual(inner);
  });
});

describe('v12.91 review: season bridge and epilogue', () => {
  const bridge = (mood: SeasonBridgeSceneMood, heartbreak = true) =>
    renderToStaticMarkup(
      createElement(SeasonBridgePixelSceneSvg, {
        mood,
        heartbreak,
        seasonNumber: 1,
        managerName: '홍길동',
        userClub: { name: '팀', shortName: 'T', primaryColor: '#10b981', secondaryColor: '#0f172a', pattern: 'solid' },
      } as unknown as Parameters<typeof SeasonBridgePixelSceneSvg>[0]),
    );

  it('lets it rain behind the window of the tactics room only', () => {
    const html = bridge('rebuild');
    const rain = /<g data-rain="window">(.*?)<\/g><\/g>/s.exec(html)?.[1] ?? '';
    const drops = [...rain.matchAll(/x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(drops.length).toBeGreaterThan(10);
    for (const [x, y] of drops) {
      expect(x).toBeGreaterThanOrEqual(18);
      expect(x).toBeLessThan(110);
      expect(y).toBeGreaterThanOrEqual(22);
      expect(y).toBeLessThan(78);
    }
    expect(html.match(/data-rain/g)).toHaveLength(1);
  });

  it('frowns at the end of a season without a trophy and smiles after a title', () => {
    const face = (pose: ManagerPoseId, expression?: 'grim') =>
      getManagerAvatarArt({ clubPrimaryColor: '#10b981', clubSecondaryColor: '#0f172a', crop: 'full', pose, expression });
    expect(shows(bridge('rebuild'), face('arms_crossed_smug', 'grim'))).toBe(true);
    expect(shows(bridge('near_miss'), face('hands_on_head_despair', 'grim'))).toBe(true);
    expect(shows(bridge('league_double'), face('arms_up_cheer'))).toBe(true);
  });

  const player = (id: string) =>
    ({ id, name: id, position: 'MF', mainPositions: ['CM'], nationalityCode: 'GB-ENG', age: 24 }) as unknown as Player;
  const epilogue = (sceneId: DynastyEpilogueSceneId, cast?: Player[]) =>
    renderToStaticMarkup(
      createElement(PixelDynastyEpilogueSvg, {
        sceneId,
        clubPrimaryColor: '#10b981',
        clubSecondaryColor: '#0f172a',
        trophyVariants: ['league', 'epl_league', 'copa_del_rey'],
        trophyCount: 3,
        seasonTrophyCounts: [1, 2, 3],
        cast,
      } as unknown as Parameters<typeof PixelDynastyEpilogueSvg>[0]),
    );

  it('puts the armband into both hands, for named and nameless players', () => {
    const armband = (html: string) => {
      const m = /data-armband="true" transform="translate\(([\d.]+) ([\d.]+)\)"><rect width="([\d.]+)"/.exec(html);
      return { x: Number(m?.[1]), y: Number(m?.[2]), w: Number(m?.[3]) };
    };
    const named = epilogue('dynasty_baton_pass', [player('a'), player('b')]);
    expect(toMatchSpritePlayer(player('a')).isGk).toBe(false);
    // the bench behind them is made of the same sprites: the two at the band carry the names
    const figures = [...named.matchAll(/data-match-player="[ab]"><g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\((-?0\.333)/g)];
    expect(figures).toHaveLength(2);
    const band = armband(named);
    // the leading hand of this walk frame is 48..50 rig columns out and 36..44 rows down, half a unit each
    const [veteran, prodigy] = figures.map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    expect(band.x).toBeLessThan(veteran.x + 48 * 0.5);
    expect(band.x + band.w).toBeGreaterThan(prodigy.x - 49 * 0.5);
    expect(band.y).toBeLessThanOrEqual(veteran.y + 44 * 0.5);
    expect(band.y + 4).toBeGreaterThanOrEqual(veteran.y + 40 * 0.5);
    expect(armband(epilogue('dynasty_baton_pass'))).toEqual(band);
  });

  it('keeps the manager clear of the middle case in the trophy hall', () => {
    const m = /data-manager-figure="front"[^>]*><g transform="translate\(([\d.]+) /.exec(epilogue('dynasty_trophy_hall'));
    // the case stands on x 129..151; the sprite has 4 empty columns on each side
    expect(Number(m?.[1]) + 2).toBeGreaterThanOrEqual(151);
  });
});

describe('v12.91 review: story pictures', () => {
  const slides = STORY_SCENARIOS.flatMap((s) => s.introSlides.map((slide) => ({ s, slide, home: s.introSlides[0].backdrop })));
  const html = ({ s, slide, home }: (typeof slides)[number]) =>
    renderToStaticMarkup(
      createElement(StoryPixelSceneSvg, {
        backdrop: slide.backdrop,
        homeGround: slide.neutralVenue ? 'neutral' : home,
        characters: slide.characters,
        clubPrimary: s.clubProfile.primaryColor,
        clubSecondary: s.clubProfile.secondaryColor,
        trophy: slide.trophy,
      } as unknown as Parameters<typeof StoryPixelSceneSvg>[0]),
    );

  it('plays the shared chapters in the club\'s own ground', () => {
    const shared = slides.filter(({ slide }) => slide.backdrop === 'counter_sprint');
    expect(shared.length).toBeGreaterThan(2);
    const grounds = new Set(shared.map(({ home }) => home));
    const pictures = new Set(
      shared.map((x) => html({ ...x, slide: { ...x.slide, characters: [] }, s: STORY_SCENARIOS[0] })),
    );
    expect(pictures.size).toBe(grounds.size);
  });

  it('sets the prize of the chapter on a plinth on the grass', () => {
    const withPrize = slides.filter(({ slide }) => slide.trophy);
    expect(withPrize).toHaveLength(7);
    for (const x of withPrize) {
      const m = new RegExp(`data-story-trophy="${x.slide.trophy}"><rect x="[\\d.]+" y="(\\d+)"`).exec(html(x));
      expect(Number(m?.[1])).toBe(120);
    }
    // a European final shows the European Cup
    for (const { slide } of slides) {
      if (/빅이어|챔피언스리그 결승/.test(`${slide.title}`)) expect(slide.trophy).toBe('ucl');
    }
  });
});

describe('v12.91 review: club house map', () => {
  it('hangs the door sign clear of the manager who just came through', () => {
    const world = createClubhouseWorld(createInitialState());
    for (const scene of ['indoor', 'outdoor'] as const) {
      for (const portal of buildClubhouseCampusMap(scene).portals) {
        applyPortalTransition(world, portal);
        const next = { x: world.manager.x, y: world.manager.y };
        const back = world.map.portals.find((p) => Math.abs(p.centerTx * CLUBHOUSE_TILE_SIZE - next.x) < 40);
        expect(back).toBeTruthy();
        const sign = getPortalLabelWorldY(back!);
        // head 40 above the feet, half a sign 12, and the feet themselves
        const clear = sign + 12 <= next.y - 34 || sign - 12 >= next.y + 2;
        expect(clear, `${portal.id}: sign ${sign}, feet ${next.y}`).toBe(true);
      }
    }
  });

  interface Bake {
    width: number;
    height: number;
    rects: { x: number; y: number; w: number; h: number; fill: string }[];
  }
  let bakes: Bake[] = [];

  beforeEach(() => {
    bakes = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const canvas: Bake & { getContext: () => unknown } = { width: 0, height: 0, rects: [], getContext: () => ctx };
        const data = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
        const own: Record<string, unknown> = {
          fillRect(this: { fillStyle?: unknown }, x: number, y: number, w: number, h: number) {
            canvas.rects.push({ x, y, w, h, fill: String(own.fillStyle) });
          },
          getImageData: (_x: number, _y: number, w: number, h: number) => data(w, h),
          createImageData: (w: number, h: number) => data(w, h),
          createLinearGradient: () => ({ addColorStop: () => undefined }),
          createRadialGradient: () => ({ addColorStop: () => undefined }),
        };
        const ctx = new Proxy(own, {
          get: (t, p) => (p in t ? t[p as string] : () => undefined),
          set: (t, p, v) => {
            t[p as string] = v;
            return true;
          },
        });
        bakes.push(canvas);
        return canvas;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const target = { drawImage: () => undefined } as unknown as CanvasRenderingContext2D;

  it('runs the halfway line from touchline to touchline and the goal lines past the goals', () => {
    const ground = buildClubhouseCampusMap('outdoor').layers.ground;
    const chalk = (tx: number, ty: number) => {
      bakes = [];
      new ProceduralClubhouseAtlas().drawGroundTile(target, ground[ty][tx], 0, 0, tx, ty, '#10b981', '#0f172a');
      return bakes[0].rects.filter((r) => r.fill === '#e9f5ec');
    };
    const column = (tx: number, x: number, from: number, to: number) => {
      const rows = new Set<number>();
      for (let ty = from; ty <= to; ty += 1) {
        for (const r of chalk(tx, ty)) {
          if (r.x <= x && r.x + r.w > x) for (let i = 0; i < r.h; i += 1) rows.add(ty * 32 + r.y + i);
        }
      }
      return rows;
    };
    // 32 rows a tile, from the middle of the top tile to the middle of the bottom one
    const halfway = column(10, 15, 6, 17);
    for (let y = 6 * 32 + 15; y <= 17 * 32 + 15; y += 1) expect(halfway.has(y), `row ${y}`).toBe(true);
    for (const [tx, x] of [[3, 1], [18, 30], [36, 30]] as const) {
      const rows = column(tx, x, 6, 17);
      expect(rows.size, `goal line ${tx}`).toBeGreaterThanOrEqual(9 * 32);
    }
  });

  it('draws the sofa with its feet inside the tiles it stands on', () => {
    const sofa = buildClubhouseCampusMap('indoor').layers.props.find((p) => p.kind === 'lounge_sofa')!;
    new ProceduralClubhouseAtlas().drawProp(target, sofa, 0, 0, {
      clubPrimary: '#10b981',
      clubSecondary: '#0f172a',
      trophyCount: 0,
      isNight: false,
      timeSec: 0,
    });
    const w = sofa.wTiles * CLUBHOUSE_TILE_SIZE;
    const h = sofa.hTiles * CLUBHOUSE_TILE_SIZE;
    const bake = bakes.find((b) => b.width === w && b.height === h && b.rects.length > 0)!;
    expect(bake.rects.length).toBeGreaterThan(8);
    for (const r of bake.rects) {
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
    }
  });

  it('moves a name tag down a row when two players stand side by side on a phone', () => {
    const names = ['안드레이 산투스', '타일러 모턴', '마르턴 더 론'];
    const tags = names.map((name, i) => ({
      id: name,
      cx: 120 + i * 40,
      top: 100,
      width: nameTagWidth(`CDM ${playerFamilyName(name)}`),
      offsets: [0, 1, 2, 3].map((row) => row * (NAME_TAG_HEIGHT + 1)),
    }));
    const moves = placeNameTags(tags);
    const boxes = tags.map((t) => ({ l: t.cx - t.width / 2, r: t.cx + t.width / 2, y: t.top + (moves.get(t.id) ?? Number.NaN) }));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        expect(a.l >= b.r || b.l >= a.r || Math.abs(a.y - b.y) >= NAME_TAG_HEIGHT).toBe(true);
      }
    }
  });
});

describe('v12.91 review: academy banner', () => {
  it('shows the manager from head to shoe with the board in his hand', () => {
    const html = renderToStaticMarkup(
      createElement(PixelAcademyBannerSvg, {
        clubName: '팀',
        academyYouth: [],
        totalSquadCount: 16,
        needsRelease: false,
      }),
    );
    const man = /data-manager-figure="front"[^>]*>(?:<rect[^>]*\/?>(?:<\/rect>)?)?<g transform="translate\(([\d.]+) ([\d.]+)\)/.exec(html);
    const board = /transform="translate\(([\d.]+) ([\d.]+)\)" data-clipboard/.exec(html) ?? /data-clipboard="true" transform="translate\(([\d.]+) ([\d.]+)\)"/.exec(html);
    const [mx, my] = [Number(man?.[1]), Number(man?.[2])];
    const [bx, by] = [Number(board?.[1]), Number(board?.[2])];
    // cropped to x 34..326 on a phone and y 23..109 on a PC; the sprite is 51x62 with 12 empty columns a side
    expect(mx + 12).toBeGreaterThanOrEqual(34);
    expect(my).toBeGreaterThanOrEqual(23);
    expect(my + 62).toBeLessThanOrEqual(109);
    // his left hand hangs at columns 36..39, rows 41..45 of the sprite: the board starts under it
    expect(bx).toBeLessThanOrEqual(mx + 38);
    expect(by).toBeLessThanOrEqual(my + 44);
    expect(html.indexOf('data-clipboard')).toBeLessThan(html.indexOf('data-manager-figure'));
  });
});
