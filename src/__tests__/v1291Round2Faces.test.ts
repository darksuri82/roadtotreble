import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import campusSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import trainingSrc from '../components/league/TrainingGroundTab.tsx?raw';
import portraitSrc from '../components/phone/ThreadPortrait.tsx?raw';
import cabinetSrc from '../components/common/TrophyCabinetView.tsx?raw';
import mapEngineSrc from '../engine/clubhouseMapEngine.ts?raw';
import characterSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import contextSrc from '../store/GameContext.tsx?raw';
import { ManagerEventModal } from '../components/common/ManagerEventModal';
import { resolveManagerRigSourceFromAvatar } from '../components/common/PixelManagerAvatar';
import { TrophyCabinetView } from '../components/common/TrophyCabinetView';
import { StoryPixelSceneSvg } from '../components/story/StoryPixelSceneSvg';
import { AI_MANAGERS_BY_CLUB_ID } from '../data/aiManagers';
import { COACH_LOOKS } from '../data/coachLooks';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { ALL_MANAGER_EVENTS } from '../data/managerEvents';
import { STORY_SCENARIOS } from '../data/story/storyRegistry';
import { resolveAiManagerAppearance } from '../engine/clubhouseCharacterSprites';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  addInboxQuestion,
  buildPhoneMessages,
  buildPhoneThreads,
  createInboxState,
} from '../engine/managerPhoneEngine';
import { PHONE_PORTRAIT_CELL, PHONE_PORTRAIT_COLOR_LIMIT, getPhonePortraitArt } from '../engine/phonePortraitPixels';
import { findPlayerForArt } from '../engine/playerArtIdentity';
import { STAFF_COACH_LIST } from '../engine/staffCoachEngine';
import type { ActiveManagerEvent } from '../types/condition';
import type { StaffCoachId } from '../types/game';
import type { ManagerInboxItem } from '../types/managerPhone';
import { NAME_TAG_HEIGHT, placeNameTags } from '../utils/nameTagLayout';

const coachLook = (name: string) => {
  const avatar = resolveAiManagerAppearance({ name, clubPrimary: '#ef0107', clubSecondary: '#ffffff' }).avatarConfig;
  return { skinTone: avatar?.skinTone, hairStyle: avatar?.hairStyle, hairColor: avatar?.hairColor };
};

describe('2-dot-4 opponent head coaches have their own faces', () => {
  const names = [...new Set(Object.values(AI_MANAGERS_BY_CLUB_ID).map((m) => m.name))];

  it('no look is left empty, and no single look is shared by a crowd', () => {
    const count = new Map<string, number>();
    for (const name of names) {
      const look = coachLook(name);
      expect(Object.values(look).every(Boolean), name).toBe(true);
      const key = Object.values(look).join('/');
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    expect(names.length).toBeGreaterThan(90);
    // the signed shift put 34 of them on the default face of the player's own manager
    expect(Math.max(...count.values())).toBeLessThanOrEqual(8);
    expect(count.size).toBeGreaterThanOrEqual(50);
  });

  it('what is known of a man is drawn that way', () => {
    expect(coachLook('뱅상 콤파니')).toEqual({ skinTone: 'deep', hairStyle: 'shaved', hairColor: 'black' });
    expect(coachLook('미켈 아르테타')).toMatchObject({ hairStyle: 'parted', hairColor: 'black' });
    for (const [name, known] of Object.entries(COACH_LOOKS)) expect(coachLook(name), name).toMatchObject(known);
  });

  it('a coach of a great team or a story keeps the same face in the tunnel', () => {
    const drawn = [
      ...HISTORICAL_BENCHMARK_TEAMS.map((t) => [t.managerName, t.managerAvatar] as const),
      ...STORY_SCENARIOS.map((s) => [s.managerName, s.managerAvatar] as const),
    ];
    // Mourinho and Luis Enrique went grey between two of their teams: one of the two faces has to match
    const faces = new Map<string, boolean[]>();
    for (const [name, avatar] of drawn) {
      const known = COACH_LOOKS[name];
      if (!known) continue;
      const same = (['skinTone', 'hairStyle', 'hairColor'] as const).every((k) => !known[k] || known[k] === avatar[k]);
      faces.set(name, [...(faces.get(name) ?? []), same]);
    }
    for (const [name, same] of faces) expect(same, name).toContain(true);
    expect(faces.size).toBeGreaterThan(5);
  });

  it('no signed shift feeds an index in the clubhouse engines', () => {
    for (const src of [characterSrc, mapEngineSrc]) expect(src).not.toMatch(/\((?:h|seed) >> \d+\) %/);
  });
});

const byScope = (scope: string) =>
  ALL_MANAGER_EVENTS.find((e) => e.category === 'locker_room' && e.targetScope === scope)!;
const send = (scope: string, over: { captainId?: string | null; captainName?: string; coachId?: StaffCoachId | null }) =>
  addInboxQuestion(createInboxState(), {
    template: byScope(scope), target: undefined, streak: 2, opponentName: '본머스', rank: 4, captainName: '주장 이름',
    seasonNumber: 1, round: 6, competition: 'league', matchIndex: 6, ...over,
  }).items[0]!;
const threadOf = (item: ManagerInboxItem) =>
  buildPhoneThreads(buildPhoneMessages(undefined, { items: [item], serial: 1, matchesSinceQuestion: 0 }))[0]!;

describe('2-dot-5 a former captain keeps his face', () => {
  const kane = ACTIVE_PLAYERS.find((p) => p.name === '해리 케인')!;

  it('the text remembers who wore the armband', () => {
    const item = send('team', { captainId: kane.id, captainName: kane.name });
    expect(item).toMatchObject({ channel: 'captain', senderName: kane.name, senderId: kane.id });
    expect(threadOf(item)).toMatchObject({ channel: 'captain', senderName: kane.name, playerId: kane.id });
  });

  it('an old text without an id is still found by name, also outside our league', () => {
    const old = send('team', { captainName: kane.name });
    expect(old.senderId).toBeUndefined();
    const thread = threadOf(old);
    expect(findPlayerForArt({ starters: [], bench: [] }, { id: thread.playerId, name: thread.senderName })?.id).toBe(kane.id);
    expect(portraitSrc).toContain('findPlayerForArt(collectPlayerArtSources(state)');
  });

  it('both places that write texts pass the captain and the coach', () => {
    expect(contextSrc.match(/captainId: /g)?.length).toBeGreaterThanOrEqual(2);
    expect(contextSrc.match(/coachId: season\.staffCoach\?\.hiredCoachId \?\? null/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('2-dot-6 the coach on the phone is the coach I hired', () => {
  it('before the club has one the coaching staff writes, also in an old save', () => {
    const item = send('position_group', { coachId: null });
    expect(item).toMatchObject({ channel: 'staff', senderName: '코치진' });
    const old = threadOf({ ...item, senderName: '수석코치' });
    expect(old).toMatchObject({ channel: 'staff', senderName: '코치진' });
    expect(old.coachId).toBeUndefined();
  });

  it('after that every coach writes under his or her own name', () => {
    expect(STAFF_COACH_LIST).toHaveLength(12);
    for (const coach of STAFF_COACH_LIST) {
      const thread = threadOf(send('position_group', { coachId: coach.id }));
      expect(thread).toMatchObject({ senderName: `${coach.name} 수석코치`, coachId: coach.id });
    }
  });

  it('and with his or her own face', () => {
    const portrait = (coach?: (typeof STAFF_COACH_LIST)[number]) =>
      getPhonePortraitArt({
        channel: 'staff', seed: 'staff', mood: 'neutral', accentColor: '#10b981',
        coach: coach && resolveManagerRigSourceFromAvatar(coach.avatar, '#10b981', '#0f172a'),
      });
    const drawn = [portrait(), ...STAFF_COACH_LIST.map((c) => portrait(c))];
    expect(new Set(drawn.map((a) => a.cells.join())).size).toBe(13);
    for (const art of drawn) {
      expect(art.cells).toHaveLength(PHONE_PORTRAIT_CELL ** 2);
      expect(new Set(art.cells.filter(Boolean)).size).toBeLessThanOrEqual(PHONE_PORTRAIT_COLOR_LIMIT);
    }
  });
});

describe('2-dot-3 / 2-dot-11 trophy cabinet and training ground pictures', () => {
  it('a cup won three times is one large cup on a phone, and the row of cups starts at sm', () => {
    const items = ([1, 2, 3] as const).map((n) => ({
      id: `l${n}`, seasonNumber: n, category: 'club' as const, variant: 'epl_league' as const, title: '프리미어리그 우승',
      recipientName: '우리 팀', recordSummary: '28승 6무 4패', competitionLabel: '프리미어리그',
    }));
    const html = renderToStaticMarkup(
      createElement(TrophyCabinetView, {
        clubName: '우리 팀', leagueId: 'epl', cupName: 'FA 컵', items, currentSeasonNumber: 3,
      }),
    );
    expect(html.match(/<button[^>]*class="[^"]*sm:hidden[^"]*"/g)).toHaveLength(1);
    expect(html.match(/<div[^>]*class="[^"]*\bhidden sm:flex\b/g)).toHaveLength(1);
    expect(html).toContain('시즌 1·2·3');
    expect(html).toContain('3회');
  });

  it('a wide cabinet crops the dark ceiling, never the light under the lamps', () => {
    expect(cabinetSrc).toMatch(/preserveAspectRatio="xMidYMax slice"/);
    expect(cabinetSrc).not.toContain('xMidYMid slice');
  });

  it('the banner keeps y 24..108 on every width, and nobody stands below that', () => {
    expect(trainingSrc).toContain('aspect-[360/84] min-h-[120px] sm:min-h-[144px]');
    const feet = [...trainingSrc.matchAll(/footY=\{(\d+)\}|footY: (\d+)/g)].map((m) => Number(m[1] ?? m[2]));
    expect(feet.length).toBeGreaterThan(0);
    expect(Math.max(...feet)).toBeLessThanOrEqual(104);
  });
});

describe('2-dot-8 a name tag stays off the legs', () => {
  const H = NAME_TAG_HEIGHT;
  // two men side by side, the left one named first: his tag takes the row under the boots
  const body = (x: number) => ({ left: x - 12, right: x + 12, top: 40, bottom: 94 });
  const face = (x: number) => ({ left: x - 12, right: x + 12, top: 40, bottom: 66 });
  const offsets = [0, H + 1, 40 - (H + 1) - 98, 2 * (H + 1)];

  it('a blocked tag goes lower or over the head', () => {
    const tag = (id: string, cx: number) => ({ id, cx, top: 98, width: 70, offsets, ownFace: face(cx) });
    const men = [100, 140];
    const moves = placeNameTags(men.map((x, i) => tag(`p${i}`, x)), [], men.map(face), men.map(body));
    expect(moves.get('p0')).toBe(0);
    expect(moves.get('p1')).toBe(H + 1);
    // a wall right under the boots leaves only the place over the head
    const wall = { left: 0, right: 300, top: 97, bottom: 160 };
    const up = placeNameTags([tag('p', 100)], [wall], [face(100)], [body(100)]).get('p')!;
    expect(98 + up + H).toBeLessThanOrEqual(40);
  });

  it('a place across the legs of another man loses to a free one', () => {
    const behind = { left: 90, right: 114, top: 60, bottom: 120 };
    const tag = { id: 'p', cx: 100, top: 98, width: 70, offsets: [0, 2 * (H + 1)] };
    expect(placeNameTags([tag], [], []).get('p')).toBe(0);
    expect(placeNameTags([tag], [], [], [behind]).get('p')).toBe(2 * (H + 1));
  });

  it('the clubhouse passes whole people and has no "one row up" across the shins', () => {
    expect(campusSrc).not.toContain('[0, 1, -1, 2, 3]');
    expect(campusSrc).toMatch(/faces,\s+bodies,\s+getCharacterHeadTopOffset/);
  });
});

describe('2-dot-12 a near-black goalkeeper kit is visible on the name chip', () => {
  it('every swatch has a light edge', () => {
    const story = STORY_SCENARIOS.find((s) => s.introSlides.some((x) => x.characters.some((c) => c.player?.position === 'GK')))!;
    const slide = story.introSlides.find((x) => x.characters.some((c) => c.player?.position === 'GK'))!;
    const html = renderToStaticMarkup(
      createElement(StoryPixelSceneSvg, {
        backdrop: slide.backdrop, characters: slide.characters,
        clubPrimary: story.clubProfile.primaryColor, clubSecondary: story.clubProfile.secondaryColor,
      }),
    );
    const swatches = html.match(/<span class="[^"]*h-2 w-2 rounded-xs[^"]*"/g) ?? [];
    expect(swatches).toHaveLength(slide.characters.length);
    for (const s of swatches) expect(s).toContain('ring-1 ring-white/30');
  });
});

describe('a scene before a head coach is hired', () => {
  const speech = (hasHeadCoach: boolean) => {
    const template = ALL_MANAGER_EVENTS.find((e) => e.speakerLabel.includes('수석코치'))!;
    const activeEvent = {
      templateId: template.id,
      category: template.category,
      targetScope: template.targetScope,
      title: template.title,
      speakerLabel: template.speakerLabel,
      prompt: '본문',
      choices: [],
    } as unknown as ActiveManagerEvent;
    return renderToStaticMarkup(
      createElement(ManagerEventModal, { activeEvent, lastResolution: null, hasHeadCoach, onSelectChoice: () => {}, onDismissResolution: () => {} }),
    );
  };

  it('is told by the coaching staff, and by the head coach once there is one', () => {
    expect(speech(false)).toContain('코치진');
    expect(speech(false)).not.toContain('수석코치');
    expect(speech(true)).toContain('수석코치');
  });
});
