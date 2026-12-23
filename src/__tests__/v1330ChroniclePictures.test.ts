import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { PixelEventSceneBanner } from '../components/common/PixelEventSceneBanner';
import { minuteCells } from '../components/common/newsPhotos/photoKit';
import type { NewsPhoto, PersonInPhoto } from '../components/common/newsPhotos/photoTypes';
import type { SceneArt } from '../components/common/pixelEventScenes/sceneTypes';
import { pickTunnelPicture, TUNNEL_PICTURES, tunnelStoryOf } from '../components/common/tunnelPictures/tunnelDesk';
import type { TunnelStory } from '../components/common/tunnelPictures/pictureTypes';
import { CHRONICLE_PICTURES, pickChroniclePicture, picturesFor, storyOf } from '../components/dynasty/chronicle/chronicleDesk';
import { ChronicleVignette, type ChronicleCast } from '../components/dynasty/chronicle/ChronicleVignette';
import type { ChronicleStory } from '../components/dynasty/chronicle/pictureTypes';
import { ALL_MANAGER_EVENTS, resolveManagerEventSceneId } from '../data/managerEvents';
import { getClubManager } from '../data/aiManagers';
import { ALL_CLUBS_WITH_LEAGUE, ALL_PLAYERS } from '../engine/dataLoader';
import { standInSpritePlayer, toMatchSpritePlayer } from '../engine/matchSpriteArt';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { ChronicleCardId } from '../types/chronicle';
import type { ManagerAvatarConfig, UserClubProfile } from '../types/game';

const CARDS = Object.keys(CHRONICLE_PICTURES) as ChronicleCardId[];
const PICTURES = CARDS.flatMap((card) => Object.keys(CHRONICLE_PICTURES[card]).map((name) => [card, name] as const));
const TUNNELS = Object.keys(TUNNEL_PICTURES);
const TUNNEL_STORIES: readonly TunnelStory[] = ['meet', 'midfield', 'song', 'grass'];
const MAX_NODES = 900;
const MAX_COLORS = 28;

const MANAGER: ManagerAvatarConfig = { gender: 'female', skinTone: 'warm', hairStyle: 'long_wave', hairColor: 'black', outfit: 'female_blazer' };
const RIVAL: ManagerAvatarConfig = { gender: 'male', skinTone: 'light', hairStyle: 'fluffy', hairColor: 'brown', outfit: 'classic_suit' };
const STAR = toMatchSpritePlayer(ALL_PLAYERS.find((p) => p.name === '손흥민')!);
const KEEPER = toMatchSpritePlayer(ALL_PLAYERS.find((p) => p.position === 'GK')!);
const CAST: ChronicleCast = { player: STAR, manager: MANAGER };

/** own pair, then the other club's: plain, the same red twice, black and white, yellow, nobody known */
const CLUBS = [
  ['#dc2626', '#f8fafc', '#1d4ed8', '#ffffff'],
  ['#ef0107', '#ffffff', '#c8102e', '#f6eb61'],
  ['#111111', '#ffffff', '#f8fafc', '#dc2626'],
  ['#fde100', '#111827', '#0f766e', '#ffffff'],
  ['#018749', '#ffffff', undefined, undefined],
] as const;

/** every fact the cards can carry, alone and in pairs, as the engine writes them */
const FACTS: Readonly<Record<ChronicleCardId, readonly ChronicleStory[]>> = {
  bargain: [{}, { free: true }, { dear: true }],
  flop: [{}, { worn: true }, { gone: true }, { worn: true, gone: true }, { bench: true }, { bench: true, worn: true }, { bench: true, gone: true }],
  late_hero: [{ minute: 89, score: '2 - 1' }, { minute: 112, score: '1 - 0', neutral: true }, { minute: 90, score: '2 - 2', level: true }, { minute: 88, score: '1 - 1', level: true, away: true }, { minute: 90, score: '1 - 1', level: true, neutral: true }, { minute: 93, score: '3 - 2', away: true }, {}],
  big_game: [{}, { final: true }, { won: true, final: true }],
  rival: [{}, { edge: 'ours' }, { edge: 'theirs' }],
  ex_player: [{}, { scored: true }, { scored: true, score: '1 - 2' }, { scored: true, score: '3 - 1', away: true }, { silent: true }, { scored: true, score: '0 - 1', neutral: true }],
  homegrown: [{}],
  one_club: [{}, { won: true }, { everpresent: true }, { won: true, everpresent: true }, { changed: true }],
  uncrowned: [{}, { near: true }, { runnerUp: true, near: true }, { bare: true }, { runnerUp: true, near: true, bare: true }],
  classic: [{ score: '2 - 1' }, { score: '3 - 2', away: true, turned: true }, { score: '5 - 0', rout: true }, { score: '6 - 1', rout: true, away: true, minute: 90 }, { score: '1 - 0', neutral: true, minute: 118 }, { score: '2 - 2', neutral: true, shootout: true }],
  nightmare: [{ score: '0 - 2' }, { score: '0 - 6', away: true, rout: true }, { score: '2 - 3', turned: true }, { score: '1 - 1', shootout: true }, { score: '0 - 1', neutral: true }],
  small_miracle: [{ won: true }, { beaten: true }, { won: true, beaten: true }, { beaten: true, thrift: true }, { won: true, thrift: true }, { won: true, beaten: true, thrift: true }],
};
const storiesOf = (card: ChronicleCardId): readonly ChronicleStory[] => [...FACTS[card], ...(card === 'late_hero' || card === 'big_game' ? [] : FACTS[card].map((s) => ({ ...s, keeper: true as const })))];
/** one story this picture is true of */
const trueStory = (card: ChronicleCardId, name: string) => storiesOf(card).find((s) => picturesFor(card, s).includes(name));

function draw(card: ChronicleCardId, picture?: string, story: ChronicleStory = {}, club: (typeof CLUBS)[number] = CLUBS[0], over: Partial<Parameters<typeof ChronicleVignette>[0]> = {}): string {
  const [clubPrimary, clubSecondary, rivalPrimary, rivalSecondary] = club;
  const { keeper, ...scene } = story;
  return renderToStaticMarkup(createElement(ChronicleVignette, { id: card, picture, clubPrimary, clubSecondary, rivalPrimary, rivalSecondary, rivalManager: '펩 과르디올라', scene, cast: keeper ? { ...CAST, player: KEEPER } : CAST, ...over }));
}

function popup(over: Partial<Parameters<typeof PixelEventSceneBanner>[0]> = {}): string {
  return renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId: 'stadium_tunnel', eventId: 'rs_tunnel', managerAvatar: MANAGER, userClub: { primaryColor: '#ef0107', secondaryColor: '#ffffff' } as UserClubProfile, rival: RIVAL, rivalColors: { primary: '#6cabdd', secondary: '#1c2c5b' }, ...over }));
}

const artsOf = ({ art }: Pick<NewsPhoto, 'art'>): readonly SceneArt[] => ('paint' in art ? [art] : [art.ours, art.theirs, art.neutral]);
const peopleIn = (card: ChronicleCardId, name: string, story: ChronicleStory): readonly PersonInPhoto[] => {
  const { people } = CHRONICLE_PICTURES[card][name];
  return (typeof people === 'function' ? people(story) : people) ?? [];
};
const planes = (html: string) => [...html.matchAll(/<g[^>]*data-news-plane="[^"]*">(?:<path[^>]*><\/path>)*<\/g>/g)].map((m) => m[0]).join('');
const labelOf = (html: string) => /aria-label="([^"]*)"/.exec(html)?.[1];
const pictureOf = (html: string) => /data-(?:chronicle|tunnel)-picture="([^"]*)"/.exec(html)?.[1];
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

let indexCss = '';
let sources: readonly (readonly [string, string])[] = [];
beforeAll(async () => {
  const fsModule = 'node:fs';
  const fs: { readFileSync: (path: URL, encoding: string) => string; readdirSync: (path: URL) => string[] } = await import(/* @vite-ignore */ fsModule);
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  sources = ['../components/dynasty/chronicle/', '../components/dynasty/chronicle/pictures/', '../components/common/tunnelPictures/', '../components/common/tunnelPictures/pictures/'].flatMap((dir) => {
    const folder = new URL(dir, import.meta.url);
    return fs.readdirSync(folder).filter((f) => /\.tsx?$/.test(f)).map((f) => [f, fs.readFileSync(new URL(f, folder), 'utf8')] as const);
  });
});

/** what every picture must be, whatever it shows */
function checkArt(name: string, picture: Pick<NewsPhoto, 'art'>) {
  for (const art of artsOf(picture)) {
    const [first, second] = [art.paint(), art.paint()];
    expect(second.map((l) => [...l.canvas.bake()]), name).toEqual(first.map((l) => [...l.canvas.bake()]));
    expect([first[0].plane, first[0].motion], name).toEqual(['back', undefined]);
    let holes = 0;
    for (let y = 0; y < 144; y++) for (let x = 0; x < 360; x++) if (!first[0].canvas.at(x, y)) holes++;
    expect(holes, name).toBe(0);
  }
}
function checkDots(name: string, html: string) {
  const painted = planes(html);
  expect(painted, name).not.toMatch(/gradient|filter|blur|opacity|<text|<image|<ellipse|<circle|stroke|undefined|NaN/i);
  const fills = new Set([...painted.matchAll(/ fill="([^"]*)"/g)].map((m) => m[1]));
  for (const fill of fills) expect(fill, name).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i);
  expect(fills.size, name).toBeLessThanOrEqual(MAX_COLORS);
  // a path without a fill would mean an ink missing from the palette
  expect(count(painted, /<path/g), name).toBe(count(painted, / fill="/g));
  expect(count(html, /<[a-z]/g), name).toBeLessThanOrEqual(MAX_NODES);
}

describe('v13.3.0 pictures of the chronicle', () => {
  it('ten pictures for each of the twelve cards, each with its own words, and every one can come up', () => {
    expect(CARDS).toHaveLength(12);
    for (const card of CARDS) expect(Object.keys(CHRONICLE_PICTURES[card]).length, card).toBeGreaterThanOrEqual(10);
    const labels = [...PICTURES.map(([card, name]) => CHRONICLE_PICTURES[card][name].label), ...TUNNELS.map((name) => TUNNEL_PICTURES[name].label)];
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) {
      expect(label).toMatch(/[가-힣]/);
      expect(label).not.toMatch(/\p{Extended_Pictographic}|—|AI|봇|컴퓨터|[A-Za-z_]{3}/u);
    }
    expect(PICTURES.filter(([card, name]) => !trueStory(card, name))).toEqual([]);
  });

  it('whatever the card says, there are several pictures that are true of it', () => {
    for (const card of CARDS) for (const story of storiesOf(card)) expect(picturesFor(card, story).length, `${card} ${JSON.stringify(story)}`).toBeGreaterThanOrEqual(5);
  });

  it.each(CARDS)('%s: flat dots of the one set of paints, no hole in it, the same every time', (card) => {
    for (const name of Object.keys(CHRONICLE_PICTURES[card])) {
      checkArt(name, CHRONICLE_PICTURES[card][name]);
      const story = trueStory(card, name)!;
      for (const club of CLUBS) checkDots(`${name} ${club[0]}`, draw(card, name, story, club));
    }
  }, 60_000);

  it('no two of them share a background', () => {
    const backs = new Map<string, string>();
    const twins: string[] = [];
    for (const [name, picture] of [...PICTURES.map(([card, id]) => [id, CHRONICLE_PICTURES[card][id]] as const), ...TUNNELS.map((id) => [id, TUNNEL_PICTURES[id]] as const)]) {
      const print = JSON.stringify([...artsOf(picture)[0].paint()[0].canvas.bake()]);
      const other = backs.get(print);
      if (other) twins.push(`${name} = ${other}`);
      backs.set(print, name);
    }
    expect(twins).toEqual([]);
  }, 60_000);

  it('a career always opens with the same pictures, and another career with others', () => {
    const story: ChronicleStory = { score: '3 - 1' };
    const row = (career: string) => CARDS.map((card) => pickChroniclePicture(card, story, career)).join();
    const rows = Array.from({ length: 40 }, (_, i) => row(`career-${i}`));
    expect(rows.map((_, i) => row(`career-${i}`))).toEqual(rows);
    expect(new Set(rows).size).toBe(rows.length);
    for (const card of CARDS)
      for (const facts of storiesOf(card)) {
        const seen = new Set(Array.from({ length: 400 }, (_, i) => pickChroniclePicture(card, facts, `s${i}`)));
        expect([...seen].sort(), `${card} ${JSON.stringify(facts)}`).toEqual([...picturesFor(card, facts)].sort());
      }
  });

  it('a picture never says more than its card', () => {
    const only = (card: ChronicleCardId, name: string, ...facts: (keyof ChronicleStory)[]) => {
      for (const story of storiesOf(card)) if (picturesFor(card, story).includes(name)) expect(facts.some((f) => story[f]), `${name} ${JSON.stringify(story)}`).toBe(true);
    };
    for (const [card, name] of PICTURES) {
      const { label } = CHRONICLE_PICTURES[card][name];
      if (card === 'big_game' || card === 'one_club' || card === 'small_miracle') if (/우승컵/.test(label)) only(card, name, 'won');
      if (card === 'classic' && /우승컵/.test(label)) only(card, name, 'neutral');
      if (card === 'uncrowned' && /은메달/.test(label)) only(card, name, 'runnerUp');
      if (/원정/.test(label)) only(card, name, 'away');
      if (/승부차기/.test(label)) only(card, name, 'shootout');
    }
    // a goalkeeper has no late winner, and his own picture is his alone
    for (const [card, name] of PICTURES) if (/골키퍼/.test(CHRONICLE_PICTURES[card][name].label)) only(card, name, 'keeper');
  });

  it('nobody of ours cheers in the picture of the worst defeat, nor on the way out of a bad signing', () => {
    for (const card of ['nightmare', 'flop'] as const)
      for (const name of Object.keys(CHRONICLE_PICTURES[card]))
        for (const p of peopleIn(card, name, trueStory(card, name)!)) {
          if ('action' in p) expect(p.action, name).not.toMatch(/^(celebrate|react_(?:fist|joy|arms_up))/);
          if ('pose' in p) expect(p.pose, name).not.toBe('fist_pump');
        }
  });

  it('shows the real man of the card, in our shirt, and an old pupil in the shirt of his new club', () => {
    const shown = (card: ChronicleCardId) => Object.keys(CHRONICLE_PICTURES[card]).filter((name) => peopleIn(card, name, trueStory(card, name)!).some((p) => p.who === 'star'));
    for (const card of ['bargain', 'flop', 'late_hero', 'big_game', 'ex_player', 'homegrown', 'one_club', 'uncrowned'] as const) {
      const names = shown(card);
      expect(names.length, card).toBeGreaterThanOrEqual(card === 'flop' ? 8 : 9);
      for (const name of names) {
        const story = trueStory(card, name)!;
        expect(draw(card, name, story), name).toContain(`data-match-player="${story.keeper ? KEEPER.id : STAR.id}"`);
      }
    }
    const [own, other] = [{ primary: '#dc2626', secondary: '#f8fafc' }, { primary: '#1d4ed8', secondary: '#ffffff' }];
    for (const name of shown('ex_player')) {
      const story = trueStory('ex_player', name)!;
      const kits = resolveMeetingKits(own, other, story.away === true);
      const him = peopleIn('ex_player', name, story).filter((p) => p.who === 'star' && 'shirt' in p && p.shirt === 'own' && !p.tone);
      if (him.length) expect(draw('ex_player', name, story).toLowerCase(), name).toContain(kits.theirs.primary.toLowerCase());
    }
  });

  it('the clock shows the minute of the goal, and no minute where nobody knows it', () => {
    const clocks = PICTURES.filter(([card, name]) => CHRONICLE_PICTURES[card][name].clock);
    expect(clocks.length).toBeGreaterThanOrEqual(2);
    const shape = (minute?: number) => JSON.stringify(minuteCells(minute));
    expect(new Set([86, 89, 90, 93, 97, 112, 119, 120].map(shape)).size).toBe(8);
    expect(minuteCells(undefined)).toEqual([]);
    for (const [card, name] of clocks) {
      const at = (minute?: number) => draw(card, name, { minute, score: '2 - 1' });
      expect(at(88)).toContain('data-chronicle-minute');
      expect(at(88)).not.toBe(at(89));
      expect(at(undefined), name).not.toContain('data-chronicle-minute');
    }
    const boards = PICTURES.filter(([card, name]) => CHRONICLE_PICTURES[card][name].score);
    for (const [card, name] of boards) expect(draw(card, name, { score: '4 - 1' }), name).not.toBe(draw(card, name, { score: '5 - 1' }));
  });

  it('a rival coach has one face, with or without his title, in every league', () => {
    const face = (name: string) => draw('rival', undefined, {}, CLUBS[0], { rivalManager: name, picture: Object.keys(CHRONICLE_PICTURES.rival)[0] });
    const faces = new Set<string>();
    for (const { club } of ALL_CLUBS_WITH_LEAGUE) {
      const { name } = getClubManager(club);
      expect(face(`${name} 감독`) === face(name), name).toBe(true);
      faces.add(face(name));
    }
    expect(faces.size).toBeGreaterThan(30);
  }, 30_000);

  it('works without a cast, and the words follow the picture', () => {
    for (const [card, name] of PICTURES) {
      const html = draw(card, name, trueStory(card, name), CLUBS[4], { cast: undefined, rivalManager: undefined });
      expect([labelOf(html), pictureOf(html)], name).toEqual([CHRONICLE_PICTURES[card][name].label, name]);
      expect(html, name).not.toMatch(/undefined|NaN|<text/);
    }
    // an unknown name falls back to a picture that is true of the card
    expect(picturesFor('flop', { worn: true })).toContain(pictureOf(draw('flop', 'no_such_picture', { worn: true })));
    expect(storyOf({ scene: { won: true } }, true)).toEqual({ won: true, keeper: true });
  });
});

describe('v13.3.0 pictures of the way out to the pitch', () => {
  it('ten for the two managers, three or four for each of the other events, all of them used', () => {
    expect(TUNNELS.length).toBeGreaterThanOrEqual(20);
    for (const story of TUNNEL_STORIES) {
      const own = TUNNELS.filter((name) => TUNNEL_PICTURES[name].story === story);
      expect(own.length, story).toBeGreaterThanOrEqual(story === 'meet' ? 10 : 3);
      expect(new Set(Array.from({ length: 300 }, (_, i) => pickTunnelPicture(story, `m${i}`)))).toEqual(new Set(own));
    }
    for (const name of TUNNELS) checkArt(name, TUNNEL_PICTURES[name]);
  }, 60_000);

  it('every event in the tunnel gets the pictures of its own story', () => {
    const events = ALL_MANAGER_EVENTS.filter((template) => resolveManagerEventSceneId({ template }) === 'stadium_tunnel');
    expect(events.length).toBeGreaterThanOrEqual(3);
    const told = new Set(events.map((e) => tunnelStoryOf(e.id, { rival: false, player: e.targetScope === 'player' })));
    expect([...told].sort()).toEqual(['grass', 'midfield', 'song']);
    expect(tunnelStoryOf('rs_tunnel', { rival: true, player: false })).toBe('meet');
    expect(tunnelStoryOf(undefined, { rival: true, player: false })).toBe('meet');
  });

  it('both managers are in it, the head and the feet inside what a wide popup shows', () => {
    for (const name of TUNNELS) {
      const { story, people } = TUNNEL_PICTURES[name];
      if (story === 'meet') for (const who of ['manager', 'rival']) expect(people.filter((p) => p.who === who).length, `${name} ${who}`).toBeGreaterThanOrEqual(1);
      if (story === 'song' || story === 'grass') expect(people.some((p) => p.who === 'star'), name).toBe(true);
      for (const p of people) {
        if (p.within) continue;
        expect(p.footY, name).toBeLessThanOrEqual(122);
        expect(p.footY - 46, name).toBeGreaterThanOrEqual(18);
      }
    }
  });

  it('one picture before and after the answer, another one for the next match', () => {
    const occasion = '다음 경기 · 12R|펩 과르디올라';
    const [asked, answered] = [popup({ occasion }), popup({ occasion, compact: true })];
    expect(pictureOf(asked)).toBe(pictureOf(answered));
    expect(TUNNEL_PICTURES[pictureOf(asked)!].story).toBe('meet');
    const seen = new Set(Array.from({ length: 60 }, (_, i) => pictureOf(popup({ occasion: `${i}R|펩 과르디올라` }))));
    expect(seen.size).toBeGreaterThanOrEqual(9);
  });

  it('crisp flat dots in every pair of colours, and the ground is that of the hosts', () => {
    for (let i = 0; i < 60; i++) {
      const [primaryColor, secondaryColor, primary, secondary] = CLUBS[i % 4] as readonly [string, string, string, string];
      const html = popup({ occasion: `${i}`, userClub: { primaryColor, secondaryColor } as UserClubProfile, rivalColors: { primary, secondary, ...(i % 3 === 1 ? { away: true as const } : i % 3 === 2 ? { neutral: true as const } : {}) } });
      checkDots(pictureOf(html)!, html.slice(html.indexOf('<svg'), html.lastIndexOf('</svg>')));
    }
    const names = Object.keys(TUNNEL_PICTURES).filter((name) => !('paint' in TUNNEL_PICTURES[name].art) && TUNNEL_PICTURES[name].story === 'meet');
    expect(names.length).toBeGreaterThanOrEqual(5);
    const at = Array.from({ length: 80 }, (_, i) => `${i}`).filter((occasion) => names.includes(pictureOf(popup({ occasion }))!)).slice(0, 12);
    for (const occasion of at) {
      const colours = { primary: '#6cabdd', secondary: '#1c2c5b' };
      expect(new Set([popup({ occasion }), popup({ occasion, rivalColors: { ...colours, away: true } }), popup({ occasion, rivalColors: { ...colours, neutral: true } })]).size, pictureOf(popup({ occasion }))).toBe(3);
    }
  }, 60_000);

  it('the player of the event is there himself, a goalkeeper too', () => {
    for (const eventId of ['lr_plr_06_ace_big_match_talk', 'lr_plr_12_ucl_revenge_fire']) {
      const him = ALL_PLAYERS.find((p) => p.name === '손흥민')!;
      const html = popup({ eventId, rival: undefined, rivalColors: undefined, targetScope: 'player', targetPlayer: { id: him.id, name: him.name, nationality: him.nationality, nationalityCode: him.nationalityCode, ovr: him.ovr, position: him.position, age: him.age } });
      expect(html, eventId).toContain(`data-match-player="${him.id}"`);
    }
    expect(popup({ eventId: 'lr_pos_08_mf_cup_battle', rival: undefined, rivalColors: undefined })).toContain('data-tunnel-picture');
    expect(standInSpritePlayer('squad-7').id).toBeTruthy();
  });
});

describe('v13.3.0 the pictures and their surroundings', () => {
  it('lights that come and go use classes that reduced motion switches off', () => {
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    const classes = new Set([...PICTURES.map(([card, name]) => CHRONICLE_PICTURES[card][name]), ...TUNNELS.map((name) => TUNNEL_PICTURES[name])].flatMap((p) => artsOf(p).flatMap((art) => art.paint().flatMap((l) => (l.motion ? [l.motion] : [])))));
    expect(classes.size).toBeGreaterThan(0);
    for (const cls of classes) expect(reduced.slice(0, reduced.indexOf('display: none'))).toContain(`.${cls}`);
  }, 30_000);

  it('nothing in them is left to chance', () => {
    expect(sources.length).toBeGreaterThanOrEqual(18);
    for (const [file, src] of sources) expect(src, file).not.toMatch(/Math\.random|Date\.now|new Date|backdrop-blur|transition-all|<text/);
  });
});
