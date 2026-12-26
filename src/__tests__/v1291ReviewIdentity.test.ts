import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FfpOpeningNoticeModal } from '../components/common/FfpOpeningNoticeModal';
import { DynastyHeroBannerSvg } from '../components/common/DynastyHeroBannerSvg';
import { NEWS_HERO_SCENE_IDS, NewsHeroVisualSvg } from '../components/common/NewsHeroVisualSvg';
import { NEWS_PHOTOS, type NewsPhotoId } from '../components/common/newsPhotos/photoDesk';
import { PenaltyShootoutVisual } from '../components/common/PenaltyShootoutVisual';
import { PixelAcademyBannerSvg } from '../components/common/PixelAcademyBannerSvg';
import { PixelEventSceneBanner } from '../components/common/PixelEventSceneBanner';
import { getManagerAvatarHiResRects, resolveManagerPalette } from '../components/common/PixelManagerAvatar';
import { PixelPlayerSpriteSvg } from '../components/common/PixelPlayerSpriteSvg';
import { PixelYouthPortraitSvg } from '../components/common/PixelYouthPortraitSvg';
import { DynastyHallOfFameBannerSvg } from '../components/dynasty/PixelDynastyHallOfFameSvg';
import { PixelDynastyEpilogueSvg } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { SeasonBridgePixelSceneSvg } from '../components/dynasty/SeasonBridgePixelSceneSvg';
import { TrainingGroundTab } from '../components/league/TrainingGroundTab';
import { PixelDefeatedManagerMotionSvg } from '../components/multiplayer/MpPostMatchManagerPopup';
import { StoryPixelSceneSvg } from '../components/story/StoryPixelSceneSvg';
import { STORY_PLAYER_LOOK_MAP } from '../data/appearances/storyPlayers';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { STORY_SCENARIOS } from '../data/story/storyRegistry';
import { evaluatePostMatchAwakening } from '../engine/awakeningEngine';
import { resolvePlayerNpcAppearance } from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS, getPlayerById } from '../engine/dataLoader';
import { buildDynastyEpilogueChapters, type DynastyEpilogueInput } from '../engine/dynastyEpilogueEngine';
import {
  bakeMatchSpriteGrid,
  getMatchSpriteArt,
  toMatchSpritePlayer,
  type MatchSpriteArtInput,
} from '../engine/matchSpriteArt';
import { createMatchdayRoomWorld } from '../engine/matchdayRoomEngine';
import { getPhonePortraitArt } from '../engine/phonePortraitPixels';
import {
  bakeClubhousePlayerFrameGrid,
  PITCH_SPRITE_ACTION_SPECS,
  poseForFrameView,
  resolveDefaultPitchShorts,
  resolveGkPrimaryColor,
  resolveMatchKitColors,
  resolveSdCharacterSpec,
} from '../engine/pitchPixelSprites';
import { heroFrameGrid, renderHeroFrame } from '../engine/pitchHeroSpriteRig';
import type { PixelGrid } from '../engine/pixelGrid';
import {
  generateFallbackPlayerAppearance,
  hasCuratedPlayerAppearance,
  resolvePlayerAppearance,
} from '../engine/playerAppearanceEngine';
import { findPlayerForArt, lookFromSquadRecords, resolveNewsHeroCast, resolveShootoutCast } from '../engine/playerArtIdentity';
import { createInitialState } from '../store/GameContext';
import type { NewsHeroVisualMeta } from '../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';

const COMPONENTS = import.meta.glob<string>('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const STORY_FILES = import.meta.glob<{ default: unknown }>('../data/story/scenarios/*.json', { eager: true });

const real = (name: string): Player => {
  const found = ALL_PLAYERS.find((p) => p.name === name && !p.isLegend);
  if (!found) throw new Error(name);
  return found;
};
const BALLARD = real('대니얼 밸러드');
const PARK = ALL_PLAYERS.find((p) => p.name === '손흥민') as Player;
const KEEPER = real('잔루이지 돈나룸마');
const RED = { primary: '#ef0107', secondary: '#ffffff' };
const CITY = { primary: '#6cabdd', secondary: '#1c2c5b' };
const CLUB = { id: 'c', name: '아스널', shortName: '아스널', primaryColor: RED.primary, secondaryColor: RED.secondary } as unknown as UserClubProfile;
const RIVAL = { id: 'r', name: '맨체스터 시티', shortName: '맨시티', primaryColor: CITY.primary, secondaryColor: CITY.secondary } as unknown as Club;
const AVATAR: ManagerAvatarConfig = { gender: 'male', skinTone: 'light', hairStyle: 'fluffy', hairColor: 'brown', outfit: 'classic_suit' };

const html = (node: ReactElement) => renderToStaticMarkup(node);
const nothing = () => undefined;

function sameGrid(a: PixelGrid, b: PixelGrid): boolean {
  if (a.w !== b.w || a.h !== b.h) return false;
  for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if ((a.get(x, y) ?? null) !== (b.get(x, y) ?? null)) return false;
  return true;
}

const inks = (g: PixelGrid): Set<string> => {
  const out = new Set<string>();
  for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) if (g.get(x, y)) out.add(g.get(x, y) as string);
  return out;
};

/** every dot of the match frame is in the picture */
function shows(markup: string, sprite: MatchSpriteArtInput): boolean {
  return (
    markup.includes(`data-match-player="${sprite.player.id}"`) &&
    getMatchSpriteArt(sprite).paths.every((p) => markup.includes(`<path d="${p.d}" fill="${p.fill}"`))
  );
}

const newsMeta = (kind: NewsHeroVisualMeta['kind'], over: Partial<NewsHeroVisualMeta> = {}): NewsHeroVisualMeta =>
  ({
    kind,
    leftLabel: CLUB.name,
    rightLabel: RIVAL.name,
    leftColor: RED.primary,
    rightColor: CITY.primary,
    playerName: BALLARD.name,
    playerSeed: BALLARD.id,
    playerOvr: BALLARD.ovr,
    playerPosition: BALLARD.position,
    ...over,
  }) as NewsHeroVisualMeta;

const news = (meta: NewsHeroVisualMeta, starters: Player[] = [KEEPER, BALLARD], photo?: NewsPhotoId) =>
  html(
    createElement(NewsHeroVisualSvg, {
      meta,
      photo,
      managerAvatar: AVATAR,
      clubPrimaryColor: RED.primary,
      clubSecondaryColor: RED.secondary,
      castSources: {
        starters,
        bench: [],
        clubName: CLUB.name,
        clubPrimaryColor: RED.primary,
        clubSecondaryColor: RED.secondary,
        clubs: [RIVAL],
      },
    }),
  );

describe('v12.91 review: a named player looks the same on every screen (dot-4)', () => {
  it('scene figures are the match frames themselves, keeper shirt included', () => {
    for (const p of [BALLARD, PARK, KEEPER]) {
      for (const kit of [RED, CITY, { primary: '#0b0f19', secondary: '#e2e8f0' }]) {
        for (const [action, frame, view] of [['idle', 0, 3], ['celebrate', 7, 0], ['power_kick', 5, 4], ['gk_dive', 4, 0]] as const) {
          const player = toMatchSpritePlayer(p);
          const drawn = bakeMatchSpriteGrid({ player, kitPrimary: kit.primary, kitSecondary: kit.secondary, action, frame, view });
          if (view !== 0) continue;
          const spec = resolveSdCharacterSpec({
            appearance: resolvePlayerAppearance(p),
            kitPrimary: kit.primary,
            kitSecondary: kit.secondary,
            isGk: p.position === 'GK',
            playerId: p.id,
          });
          const pitch = heroFrameGrid(renderHeroFrame(spec, poseForFrameView(PITCH_SPRITE_ACTION_SPECS[action].startFrame + frame, 0)));
          expect(sameGrid(drawn, pitch), `${p.name} ${action}`).toBe(true);
        }
      }
    }
  });

  it('news picture: the named player in the match look, in the shirt of the club in the picture', () => {
    const managersOnly = new Set<string>(['tactical_pressure', 'rivalry_tunnel', 'touchline_feud', 'press_night']);
    for (const kind of NEWS_HERO_SCENE_IDS) {
      if (kind === 'gk_heroics') continue;
      const picture = news(newsMeta(kind));
      // the caption names him only where he is in the picture; the manager's own pictures carry the clubs' names
      const drawn = picture.includes(`data-match-player="${BALLARD.id}"`);
      expect(picture.includes(BALLARD.name), kind).toBe(drawn);
      if (managersOnly.has(kind)) expect(drawn, kind).toBe(false);
    }
    // a finished move: already in the new club's shirt
    const moved = news(newsMeta('transfer_here_we_go'));
    expect(moved).toContain(`data-match-player="${BALLARD.id}"`);
    const cast = resolveNewsHeroCast(newsMeta('transfer_here_we_go'), {
      starters: [BALLARD],
      bench: [],
      clubName: CLUB.name,
      clubPrimaryColor: RED.primary,
      clubSecondaryColor: RED.secondary,
      clubs: [RIVAL],
    });
    expect(cast.wears).toBe('right');
    expect(cast.right).toEqual(CITY);
  });

  it('academy banner, training ground, shoot-out and epilogue draw the same person', () => {
    const youth = { ...BALLARD, id: 'hg-review-1', name: '유스', nationalityCode: 'NG', position: 'MF', mainPositions: ['CM'], age: 17 } as Player;
    const academy = html(
      createElement(PixelAcademyBannerSvg, {
        clubName: CLUB.name,
        clubPrimaryColor: RED.primary,
        clubSecondaryColor: RED.secondary,
        managerAvatar: AVATAR,
        academyYouth: [youth],
        totalSquadCount: 16,
        needsRelease: false,
      } as Parameters<typeof PixelAcademyBannerSvg>[0]),
    );
    expect(shows(academy, { player: toMatchSpritePlayer(youth), kitPrimary: RED.primary, kitSecondary: RED.secondary, action: 'trap_thigh', frame: 3, view: 0 })).toBe(true);

    const squads = { a: [KEEPER, BALLARD], b: [KEEPER, PARK] };
    const cast = resolveShootoutCast({ squads, kickerName: PARK.name, kickerTeamId: 'b', keeperTeamId: 'a' });
    expect(cast.kicker).toEqual(toMatchSpritePlayer(PARK));
    expect(cast.keeper).toEqual(toMatchSpritePlayer(KEEPER));
    const kick = { teamId: 'b', teamShortName: '맨시티', kickerName: PARK.name, round: 1, scored: true, homeScoreAfter: 0, awayScoreAfter: 1 };
    const pk = html(
      createElement(PenaltyShootoutVisual, {
        homeClub: { ...CLUB, id: 'a' },
        awayClub: { ...RIVAL, id: 'b' },
        homeTeamId: 'a',
        awayTeamId: 'b',
        homeScore: 0,
        awayScore: 1,
        squads,
        kicks: [kick],
        revealedCount: 1,
        inProgress: true,
        variant: 'broadcast',
      } as unknown as Parameters<typeof PenaltyShootoutVisual>[0]),
    );
    expect(pk).toContain(`data-match-player="${PARK.id}"`);
    expect(pk).toContain(`data-match-player="${KEEPER.id}"`);

    for (const sceneId of ['dynasty_breakout', 'dynasty_youth_star', 'dynasty_rival_betrayal', 'dynasty_rebuild_winter', 'dynasty_baton_pass', 'dynasty_golden_gala'] as const) {
      const epilogue = html(
        createElement(PixelDynastyEpilogueSvg, {
          sceneId,
          managerAvatar: AVATAR,
          clubPrimaryColor: RED.primary,
          clubSecondaryColor: RED.secondary,
          trophyVariants: [],
          trophyCount: 0,
          seasonTrophyCounts: [0],
          cast: [BALLARD, PARK],
        } as unknown as Parameters<typeof PixelDynastyEpilogueSvg>[0]),
      );
      expect(epilogue.includes(`data-match-player="${BALLARD.id}"`), sceneId).toBe(true);
    }

    const training = html(
      createElement(TrainingGroundTab, {
        starters: [BALLARD],
        bench: [],
        formation: '4-3-3',
        chemistry: { total: 80, score: 80, slotSynergies: [], lines: [], bonuses: [] },
        managerTraitId: 'tactician',
        managerAvatar: AVATAR,
        userClub: CLUB,
        awakeningProgressByPlayerId: {},
        awakeningPremonitions: {},
        awakenedPlayers: [],
        allPlayerStats: {},
        focusedPlayerIds: [BALLARD.id],
        onToggleFocusedPlayer: nothing,
      } as unknown as Parameters<typeof TrainingGroundTab>[0]),
    );
    expect(shows(training, { player: toMatchSpritePlayer(BALLARD), kitPrimary: RED.primary, kitSecondary: RED.secondary, action: 'power_kick', frame: 4, view: 0 })).toBe(true);
    expect(training).toContain('data-manager-figure="front"');
  });

  it('caption and picture are one person: the name decides, a stranger’s id is not used', () => {
    const sources = { starters: [BALLARD, KEEPER], bench: [] };
    expect(findPlayerForArt(sources, { id: KEEPER.id, name: BALLARD.name })?.id).toBe(BALLARD.id);
    expect(findPlayerForArt(sources, { id: BALLARD.id })?.id).toBe(BALLARD.id);
    expect(findPlayerForArt(sources, { id: 'x', name: '없는 선수' })).toBeUndefined();
    expect(lookFromSquadRecords([{ id: BALLARD.id, name: BALLARD.name, position: 'DF' }], { name: BALLARD.name })?.nationalityCode).toBe(BALLARD.nationalityCode);
  });

  it('awakening figure: age and main position reach the sprite, so it is the man from the pitch', () => {
    const made = Array.from({ length: 60 }, (_, i) => ({ ...BALLARD, id: `hg-awk-${i}`, nationalityCode: 'BR', position: 'MF', mainPositions: ['CAM'], age: 18 }) as Player);
    const odd = made.find((p) => {
      const full = resolvePlayerAppearance(p);
      const bare = resolvePlayerAppearance({ id: p.id, nationalityCode: 'BR', position: 'MF' });
      return JSON.stringify(full) !== JSON.stringify(bare);
    }) as Player;
    expect(odd).toBeDefined();
    const props = { playerId: odd.id, nationalityCode: 'BR', position: 'MF', kitPrimary: RED.primary, kitSecondary: RED.secondary } as const;
    const figure = html(createElement(PixelPlayerSpriteSvg, { ...props, mainPosition: 'CAM', age: 18 }));
    expect(figure).toBe(html(createElement(PixelPlayerSpriteSvg, { ...props, appearance: resolvePlayerAppearance(odd) })));
    expect(figure).not.toBe(html(createElement(PixelPlayerSpriteSvg, props)));
    expect(COMPONENTS['../components/common/AwakeningCelebrationModal.tsx']).toMatch(/mainPosition=\{alert\.mainPosition\}\s+age=\{alert\.age\}/);

    const young = { ...BALLARD, id: 'hg-awk', ovr: 72, age: 19 } as Player;
    const { alert } = evaluatePostMatchAwakening({
      starters: [young],
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 20,
      round: 20,
      competition: 'league',
      ratingsByPlayerId: { [young.id]: 9.6 },
      goalsByPlayerId: { [young.id]: 2 },
      assistsByPlayerId: { [young.id]: 1 },
      minutesByPlayerId: { [young.id]: 90 },
      allPlayerStats: {},
      slotSynergies: [],
      cleanSheet: true,
      focusedPlayerIds: [young.id],
      awakeningProgressByPlayerId: { [young.id]: 100 },
      momPlayerId: young.id,
      rng: () => 0,
    } as unknown as Parameters<typeof evaluatePostMatchAwakening>[0]);
    expect(alert?.age).toBe(19);
  });

  it('an event about a player shows him, not a stock patient', () => {
    const banner = (p?: Player) =>
      html(
        createElement(PixelEventSceneBanner, {
          sceneId: 'medical_rehab_room',
          userClub: CLUB,
          targetScope: 'player',
          targetPlayer: p && { id: p.id, name: p.name, nationalityCode: p.nationalityCode, position: p.position, mainPosition: p.mainPositions[0], age: p.age },
        }),
      );
    const dark = ALL_PLAYERS.find((p) => !p.isLegend && resolvePlayerAppearance(p).skin === 6) as Player;
    const fair = ALL_PLAYERS.find((p) => !p.isLegend && resolvePlayerAppearance(p).skin === 1 && resolvePlayerAppearance(p).hairColor === 'blonde') as Player;
    expect(new Set([banner(), banner(dark), banner(fair)]).size).toBe(3);
    expect(banner(dark)).toBe(banner(dark));
  });
});

describe('v12.91 review: one keeper shirt (dot-9)', () => {
  const CLUBS = [RED, CITY, { primary: '#132257', secondary: '#ffffff' }, { primary: '#fde100', secondary: '#000000' }, { primary: '#0b0f19', secondary: '#e2e8f0' }];

  it('the locker room hands the club colours to the sprite as they are', () => {
    for (const { primary, secondary } of CLUBS) {
      const npc = resolvePlayerNpcAppearance({ player: KEEPER, clubPrimary: primary, clubSecondary: secondary, roleTag: 'starter', isAcademyYouth: false, matchdayKit: true });
      expect([npc.topMain, npc.topAccent]).toEqual([primary, secondary]);
      const locker = bakeClubhousePlayerFrameGrid(
        { appearance: resolvePlayerAppearance(KEEPER), kitPrimary: npc.topMain, kitSecondary: npc.topAccent, kitShorts: npc.bottomMain, isGk: npc.isGk === true, playerId: KEEPER.id },
        'front',
        0,
      );
      const pitch = inks(bakeMatchSpriteGrid({ player: toMatchSpritePlayer(KEEPER), kitPrimary: primary, kitSecondary: secondary, action: 'idle', view: 3 }));
      const shirt = resolveGkPrimaryColor(primary);
      expect(pitch.has(shirt)).toBe(true);
      expect(inks(locker).has(shirt), primary).toBe(true);
      const phone = getPhonePortraitArt({
        channel: 'player',
        seed: KEEPER.id,
        accentColor: primary,
        player: { id: KEEPER.id, isGk: true, appearance: resolvePlayerAppearance(KEEPER), kitSecondary: secondary },
      });
      expect(phone.cells.includes(shirt), primary).toBe(true);
      const portrait = html(
        createElement(PixelYouthPortraitSvg, {
          playerId: KEEPER.id,
          player: KEEPER,
          nationalityCode: KEEPER.nationalityCode,
          position: 'GK',
          clubPrimaryColor: primary,
          clubSecondaryColor: secondary,
          size: 56,
        } as Parameters<typeof PixelYouthPortraitSvg>[0]),
      );
      expect(portrait).toContain(shirt);
    }
  });

  it('no screen picks a keeper colour of its own', () => {
    for (const [file, src] of Object.entries(COMPONENTS)) {
      expect(/isGk\s*\?\s*'#eab308'|GK'\s*\?\s*'#eab308'/.test(src), file).toBe(false);
    }
    const player = resolvePlayerNpcAppearance({ player: BALLARD, clubPrimary: RED.primary, clubSecondary: RED.secondary, roleTag: 'starter', isAcademyYouth: false });
    expect(player.bottomMain).toBe(resolveDefaultPitchShorts(RED.primary));
  });

  it('visitors walk out of the locker room in the kit they play in', () => {
    const home = { ...RIVAL, primaryColor: '#e11d1d', secondaryColor: '#ffffff' } as Club;
    const state = { ...createInitialState(), userClub: CLUB, starters: [KEEPER, BALLARD] };
    const world = createMatchdayRoomWorld({ state, opponentClub: home, opponentRoster: [KEEPER, PARK], isHome: false, competitionLabel: '리그', roundLabel: '1R' });
    const kits = resolveMatchKitColors(home.primaryColor, home.secondaryColor, RED.primary, RED.secondary);
    expect(kits.awaySwitched).toBe(true);
    const mine = world.npcs.filter((n) => n.role === 'user_starter');
    expect(mine.length).toBeGreaterThan(0);
    for (const n of mine) expect([n.clubPrimary, n.clubSecondary, n.clubShorts]).toEqual([kits.away.primary, kits.away.secondary, kits.away.shorts]);
  });
});

describe('v12.91 review: one manager face (dot-10)', () => {
  const face = () => getManagerAvatarHiResRects({ avatar: AVATAR, clubPrimaryColor: RED.primary, clubSecondaryColor: RED.secondary }).rects;

  it('nobody draws the old 28x34 manager any more', () => {
    for (const [file, src] of Object.entries(COMPONENTS)) {
      if (file.endsWith('/PixelManagerAvatar.tsx')) continue;
      expect(src.includes('getManagerAvatarRects('), file).toBe(false);
    }
  });

  it('every banner carries the avatar’s own head', () => {
    // the top of his hair: a scene may change the arms, the brows and the mouth, never this (hands on the head start at row 6)
    const crown = face().filter((r) => r.y < 6).map((r) => `M${r.x} ${r.y}h${r.w}v1h-${r.w}z`);
    expect(crown.length).toBeGreaterThan(10);
    const club = { managerAvatar: AVATAR, clubPrimaryColor: RED.primary, clubSecondaryColor: RED.secondary };
    const banners: Record<string, string> = {
      dynasty: html(createElement(DynastyHeroBannerSvg, club as Parameters<typeof DynastyHeroBannerSvg>[0])),
      hall: html(createElement(DynastyHallOfFameBannerSvg, { ...club, leagueId: 'epl', leagueTitles: 1, cupTitles: 0, uclTitles: 0 } as Parameters<typeof DynastyHallOfFameBannerSvg>[0])),
      bridge: html(createElement(SeasonBridgePixelSceneSvg, { mood: 'league_double', userClub: CLUB, managerAvatar: AVATAR, managerName: '김', seasonNumber: 1 } as Parameters<typeof SeasonBridgePixelSceneSvg>[0])),
      ffp: html(createElement(FfpOpeningNoticeModal, { budgetState: { ffpTier: 2, excessRatio: 0.2, capM: 500, spentM: 600, openingGrantM: 3 }, managerAvatar: AVATAR, managerName: '김', userClub: CLUB, onDismiss: nothing } as unknown as Parameters<typeof FfpOpeningNoticeModal>[0])),
      academy: html(createElement(PixelAcademyBannerSvg, { ...club, clubName: CLUB.name, academyYouth: [], totalSquadCount: 16, needsRelease: false } as Parameters<typeof PixelAcademyBannerSvg>[0])),
      news: news(newsMeta('training_awakening'), undefined, 'training_day'),
    };
    for (const [name, markup] of Object.entries(banners)) {
      if (!markup.includes('data-manager-figure')) throw new Error(`${name}: no manager`);
      expect(crown.filter((run) => !markup.includes(run)), name).toEqual([]);
    }
  });

  it('a real manager has one face in the story, the all-time teams and the decade teams', () => {
    const faces = new Map<string, { skin: Set<string>; hair: Map<string, Set<string>> }>();
    const add = (name: string | undefined, period: string, avatar: ManagerAvatarConfig | undefined) => {
      if (!name || !avatar) return;
      const entry = faces.get(name) ?? { skin: new Set<string>(), hair: new Map<string, Set<string>>() };
      entry.skin.add(avatar.skinTone);
      const cut = entry.hair.get(period) ?? new Set<string>();
      cut.add(`${avatar.hairStyle}/${avatar.hairColor}`);
      entry.hair.set(period, cut);
      faces.set(name, entry);
    };
    for (const s of STORY_SCENARIOS) add(s.managerName, s.id.slice(0, 4), s.managerAvatar);
    for (const t of HISTORICAL_BENCHMARK_TEAMS) add(t.managerName, t.id.replace('hist-', '').slice(0, 4), t.managerAvatar);
    for (const t of ERA_BEST_XI_DREAM_TEAMS) add(t.managerName, t.id, t.managerAvatar);
    expect(faces.size).toBeGreaterThan(15);
    for (const [name, { skin, hair }] of faces) {
      expect([...skin], name).toHaveLength(1);
      for (const [period, cuts] of hair) expect([...cuts], `${name} ${period}`).toHaveLength(1);
    }
  });

  it('the beaten manager of an online match is the same avatar in each of the four falls', () => {
    for (const motion of ['turf_pound', 'kneel_wail', 'flat_soul_out', 'otl_faceplant'] as const) {
      const fallen = html(createElement(PixelDefeatedManagerMotionSvg, { avatar: AVATAR, clubPrimaryColor: RED.primary, clubSecondaryColor: RED.secondary, motion }));
      const other = html(createElement(PixelDefeatedManagerMotionSvg, { avatar: { ...AVATAR, hairStyle: 'bald' }, clubPrimaryColor: RED.primary, clubSecondaryColor: RED.secondary, motion }));
      expect(fallen).not.toBe(other);
      expect(fallen).toContain(resolveManagerPalette(AVATAR, RED.primary, RED.secondary).hair.base);
      expect((fallen.match(/<rect/g) ?? []).length).toBeGreaterThan(200);
    }
  });
});

describe('v12.91 review: the save picture (dot-14)', () => {
  it('shows a keeper diving in his match shirt, under his own name', () => {
    const own = news(newsMeta('gk_heroics', { playerName: KEEPER.name, playerSeed: KEEPER.id, playerPosition: 'GK' }), undefined, 'keeper_dive');
    const { people } = NEWS_PHOTOS.keeper_dive;
    const him = (Array.isArray(people) ? people : []).find((p) => p.who === 'star');
    expect(him?.action).toMatch(/^gk_/);
    expect(shows(own, { ...him, player: toMatchSpritePlayer(KEEPER), kitPrimary: RED.primary, kitSecondary: RED.secondary })).toBe(true);
    // the item names an outfield player: the man in goal is shown, and the caption says who he is
    const swapped = news(newsMeta('gk_heroics'));
    expect(swapped).toContain(`data-match-player="${KEEPER.id}"`);
    expect(swapped).toContain(KEEPER.name);
    expect(swapped).not.toContain(BALLARD.name);
  });

  it('keeps the 31 kinds of story, each with the same picture every time', () => {
    expect(NEWS_HERO_SCENE_IDS).toHaveLength(31);
    const pictures = NEWS_HERO_SCENE_IDS.map((kind) => news(newsMeta(kind)));
    NEWS_HERO_SCENE_IDS.forEach((kind, i) => expect(news(newsMeta(kind))).toBe(pictures[i]));
  });
});

describe('v12.91 review: youth portraits (dot-25)', () => {
  const luminance = (hex: string) => {
    const n = Number.parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  };

  it('56 dots are drawn at 56px, on a backdrop light enough to frame dark hair', () => {
    const markup = html(
      createElement(PixelYouthPortraitSvg, { playerId: 'hg-1', player: { id: 'hg-1', nationalityCode: 'KR', position: 'FW', age: 17 }, nationalityCode: 'KR', position: 'FW', clubPrimaryColor: RED.primary, clubSecondaryColor: RED.secondary, size: 56 } as Parameters<typeof PixelYouthPortraitSvg>[0]),
    );
    expect(markup).toContain('viewBox="0 0 56 56"');
    expect(markup).toContain('width="56"');
    // the three bands behind him, top to bottom
    const area = new Map<string, number>();
    for (const [, w, fill] of markup.matchAll(/<rect[^>]*?width="(\d+)"[^>]*?fill="(#[0-9a-f]{6})"/g)) area.set(fill, (area.get(fill) ?? 0) + Number(w));
    for (const band of ['#1f3049', '#273c59', '#2f4868']) {
      expect(area.get(band) ?? 0, band).toBeGreaterThan(20);
      expect(luminance(band)).toBeGreaterThan(44);
    }
    for (const [file, src] of Object.entries(COMPONENTS)) {
      for (const use of src.match(/<PixelYouthPortraitSvg[\s\S]*?\/>/g) ?? []) {
        expect(use, file).toMatch(/size=\{(56|84)\}/);
        expect(use, file).toContain('player={');
      }
    }
  });
});

describe('v12.91 review: story cards', () => {
  type Seed = { id: string; name: string; code: string; pos: string; main: string[]; age?: number };
  const seeds = new Map<string, Seed>();
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      const s = o as Partial<Seed>;
      if (s.id && s.name && s.pos && s.main) seeds.set(s.id, s as Seed);
      else Object.values(o).forEach(walk);
    }
  };
  Object.values(STORY_FILES).forEach((f) => walk(f.default));

  it('everyone on a chapter card is the squad player of that name, drawn as in his match', () => {
    let players = 0;
    for (const meta of STORY_SCENARIOS) {
      for (const slide of meta.introSlides) {
        const card = html(
          createElement(StoryPixelSceneSvg, {
            backdrop: slide.backdrop,
            characters: slide.characters,
            clubPrimary: meta.clubProfile.primaryColor,
            clubSecondary: meta.clubProfile.secondaryColor,
            managerAvatar: meta.managerAvatar,
          }),
        );
        for (const c of slide.characters) {
          if (c.kind === 'manager') {
            expect(card).toContain('data-manager-figure');
            continue;
          }
          players += 1;
          const seed = seeds.get(c.player?.id ?? '');
          expect(seed, c.name).toBeDefined();
          if (!seed || !c.player) continue;
          expect(seed.name).toContain(c.name);
          expect(c.player).toEqual({ id: seed.id, nationalityCode: seed.code, position: seed.pos, mainPositions: seed.main });
          // the squad player built from the seed and the card resolve to one look
          const squad = { id: seed.id, nationalityCode: seed.code, position: seed.pos, mainPositions: seed.main, age: seed.age } as Player;
          expect(resolvePlayerAppearance(c.player)).toEqual(resolvePlayerAppearance(squad));
          expect(
            shows(card, {
              player: toMatchSpritePlayer(squad),
              kitPrimary: meta.clubProfile.primaryColor,
              kitSecondary: meta.clubProfile.secondaryColor,
              action: 'idle',
              view: 3,
            }),
            c.name,
          ).toBe(true);
        }
      }
    }
    expect(players).toBe(43);
  });

  it('a look for a named story player never touches his height, so his attributes stay', () => {
    for (const [id, look] of Object.entries(STORY_PLAYER_LOOK_MAP)) {
      const seed = seeds.get(id) as Seed;
      expect(seed, id).toBeDefined();
      const player = { id, nationalityCode: seed.code, position: seed.pos, mainPositions: seed.main, age: seed.age } as Player;
      const resolved = resolvePlayerAppearance(player);
      expect(resolved.height).toBe(generateFallbackPlayerAppearance(player).height);
      if (typeof look !== 'string') continue;
      const same = getPlayerById(look) as Player;
      expect(hasCuratedPlayerAppearance(look), id).toBe(true);
      expect(same.name.split(' ').pop(), id).toBe(seed.name.split(' ').pop());
      expect({ ...resolved, height: null }).toEqual({ ...resolvePlayerAppearance(same), height: null });
    }
  });
});

describe('v12.91 review: epilogue cast', () => {
  it('a chapter that names a player hands him to the picture', () => {
    const season = (seasonNumber: 1 | 2 | 3, startersSnapshot: unknown[]) => ({
      seasonNumber, leagueId: 'epl', leagueKoreanName: '프리미어리그', finalLeagueRank: 3, leaguePoints: 70, leagueTotalRounds: 38,
      leagueRecord: '21승 7무 10패', cupName: 'FA 컵', cupResultLabel: '8강', cupWon: false, uclResultLabel: '16강', uclWon: false,
      isLeagueChampion: false, isTreble: false, trophies: [], teamAvgOvr: 84, chemistry: 80, awakenedCountThisSeason: 0,
      seasonScore: { totalScore: 3000, grade: 'A' }, topScorerSummary: '-', completedAt: '2026-05-01T00:00:00.000Z', startersSnapshot,
    });
    const kept = { id: BALLARD.id, name: BALLARD.name, ovr: 86, position: 'DF', mainPositions: ['CB'], isLegend: false, age: 26 };
    const awakened = { ...kept, awakening: { originalOvr: 78, ovrGain: 8, round: 20, competition: 'league', awakenedSeasonNumber: 2, statDeltas: [] } };
    const chapters = buildDynastyEpilogueChapters({
      id: 'dyn-review', clubName: CLUB.name, managerName: '홍길동', leagueId: 'epl', leagueKoreanName: '프리미어리그',
      seasonSnapshots: [season(1, [kept]), season(2, [awakened]), season(3, [awakened])],
      teamAvgOvr: 85, chemistry: 80, totalScore: 9000, grade: 'A', trophies: [],
    } as unknown as DynastyEpilogueInput);
    const about = chapters.filter((c) => c.scene.cast?.length);
    expect(about.length).toBeGreaterThan(0);
    for (const c of about) {
      expect(`${c.title} ${c.caption}`).toContain(BALLARD.name);
      expect(c.scene.cast?.[0].id).toBe(BALLARD.id);
      expect(resolvePlayerAppearance(c.scene.cast![0])).toEqual(resolvePlayerAppearance(BALLARD));
    }
    expect(COMPONENTS['../components/dynasty/DynastyEpilogueModal.tsx']).toMatch(/cast=\{/);
  });
});
