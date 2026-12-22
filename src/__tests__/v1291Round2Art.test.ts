import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import modalSrc from '../components/common/ManagerEventModal.tsx?raw';
import { PixelEventSceneBanner } from '../components/common/PixelEventSceneBanner';
import { PixelEventScene } from '../components/common/pixelEventScenes/PixelEventScene';
import { resolveSceneArt, SCENE_ARTS, sceneInks } from '../components/common/pixelEventScenes/sceneArts';
import { PixelDynastyEpilogueSvg } from '../components/dynasty/PixelDynastyEpilogueSvg';
import {
  ALL_MANAGER_EVENTS,
  assembleManagerEvent,
  resolveManagerEventChoice,
  resolveManagerEventSceneId,
} from '../data/managerEvents';
import { createDefaultCondition } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import type { DynastyEpilogueSceneId } from '../engine/dynastyEpilogueEngine';
import { toMatchSpritePlayer } from '../engine/matchSpriteArt';
import { resolvePitchKitPalette } from '../engine/pitchPixelSprites';
import type { ManagerEventSceneId, PlayerConditionMap } from '../types/condition';
import type { Player } from '../types/player';

const CLUB = { name: '팀', shortName: 'T', primaryColor: '#ef0107', secondaryColor: '#ffffff', pattern: 'solid' as const };
const eventOf = (id: string) => ALL_MANAGER_EVENTS.find((e) => e.id === id)!;
const GK = ACTIVE_PLAYERS.find((p) => p.position === 'GK')!;
const FW = ACTIVE_PLAYERS.find((p) => p.position === 'FW')!;

function picture(sceneId: ManagerEventSceneId, eventId?: string, player?: Player, club = CLUB): string {
  return renderToStaticMarkup(
    createElement(PixelEventSceneBanner, {
      sceneId,
      eventId,
      userClub: club,
      bare: true,
      targetScope: player ? 'player' : 'team',
      targetPlayer: player
        ? {
            id: player.id,
            name: player.name,
            age: player.age,
            nationalityCode: player.nationalityCode,
            position: player.position,
            mainPosition: player.mainPositions[0],
          }
        : null,
    }),
  );
}

const footballers = (html: string) => [...html.matchAll(/data-match-player="([^"]*)"/g)].map((m) => m[1]);
const count = (html: string, needle: string) => html.split(needle).length - 1;

/** [event, how many players its text puts in the room, whether the one it is about stands there himself] */
const PEOPLE: Array<[id: string, players: number, himself?: boolean]> = [
  ['pc_player_13_rainy_hero_comeback', 1, true],
  ['lr_plr_04_mom_celebration', 1, true],
  ['lr_plr_05_bench_unhappy_talk', 1, true],
  ['lr_plr_11_captain_leadership', 1, true],
  ['lr_player_17_away_bus_ace_chat', 3, true],
  ['lr_pos_10_df_conceded_fix', 3],
  ['lr_pos_09_df_clean_sheet_reward', 2],
  ['lr_pos_04_fw_finishing_party', 2],
  ['lr_team_08_comeback_celebration', 2],
  ['lr_team_02_big_match_hype', 1],
  ['lr_pos_03_fw_counter_plan', 3],
  ['lr_pos_05_mf_possession_war', 3],
  ['lr_team_12_video_room_conceded', 5],
  ['lr_team_18_heavy_loss_video_reset', 5],
  ['lr_team_11_away_bus_rally', 4],
  ['pc_team_24_away_bus_hostile', 4],
];

describe('v12.91 round 2: what the text points at is in the picture', () => {
  it.each(PEOPLE)('%s: the players it talks about are there', (id, players, himself) => {
    const event = eventOf(id);
    const scene = resolveManagerEventSceneId({ template: event });
    expect(footballers(picture(scene)), 'the empty room has nobody of its own').toHaveLength(0);
    const names = footballers(picture(scene, id, himself ? FW : undefined));
    expect(names).toHaveLength(players);
    expect(names.includes(toMatchSpritePlayer(FW).id)).toBe(Boolean(himself));
    expect(new Set(names).size, 'nobody stands there twice').toBe(players);
  });

  it('seats the old hands and the young ones apart, in the coach and in the lounge', () => {
    for (const scene of ['team_bus_away', 'team_charter_lounge'] as const) {
      const names = footballers(picture(scene, 'lr_team_09_midseason_team_dinner'));
      const senior = names.map((n) => n.endsWith('-senior'));
      expect(senior.slice(0, 2)).toEqual([true, true]);
      expect(senior.slice(2)).not.toContain(true);
      expect(names.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('puts the child at the fence of the open training', () => {
    expect(picture('fan_open_training')).not.toContain('data-fan-fence');
    expect(picture('fan_open_training', 'pc_team_14_home_atmosphere')).toContain('data-fan-fence');
  });

  it('shows many red shots and a single green goal on the xG screen', () => {
    const board = picture('tv_broadcast_studio', 'pc_team_23_xg_clinical_studio').split('data-scene-staging')[1];
    expect(count(board, 'fill="#ef4444"')).toBeGreaterThanOrEqual(10);
    expect(count(board, 'fill="#4ade80"')).toBe(1);
  });

  it('gives every studio talk about a screen a screen of its own', () => {
    const ids = [
      'pc_team_13_tactic_predictable', 'pc_team_19_tv_tactics_debate', 'pc_group_11_df_high_line_risk',
      'pc_team_23_xg_clinical_studio', 'pc_group_10_mf_tempo_control', 'pc_team_25_defensive_wall_praise',
    ];
    const plain = picture('tv_broadcast_studio');
    const boards = ids.map((id) => {
      expect(resolveManagerEventSceneId({ template: eventOf(id) })).toBe('tv_broadcast_studio');
      return picture('tv_broadcast_studio', id);
    });
    expect(new Set([plain, ...boards]).size).toBe(ids.length + 1);
  });

  it('repaints the rooms where the text asks for more than the room, inside the same colour and node budget', () => {
    const variants: Array<[string, ManagerEventSceneId]> = [
      ['lr_team_14_medical_recovery_talk', 'medical_rehab_room'],
      ['lr_pos_11_df_high_line_courage', 'training_rainy_ground'],
      ['lr_plr_06_ace_big_match_talk', 'stadium_tunnel'],
      ['lr_pos_08_mf_cup_battle', 'stadium_tunnel'],
    ];
    for (const [id, scene] of variants) {
      expect(resolveManagerEventSceneId({ template: eventOf(id) }), id).toBe(scene);
      expect(resolveSceneArt(scene, id), id).not.toBe(SCENE_ARTS[scene]);
      const html = (['back', 'front'] as const)
        .map((plane) => renderToStaticMarkup(createElement(PixelEventScene, { sceneId: scene, plane, primary: '#dc2626', secondary: '#f8fafc', eventId: id })))
        .join('');
      expect(new Set([...html.matchAll(/ fill="([^"]*)"/g)].map((m) => m[1])).size, id).toBeLessThanOrEqual(20);
      expect(count(html, '<'), id).toBeLessThanOrEqual(900);
    }
    expect(resolveSceneArt('stadium_tunnel', 'some_other_event')).toBe(SCENE_ARTS.stadium_tunnel);
  });

  it('keeps the same picture after the answer', () => {
    const conditionMap: PlayerConditionMap = { [FW.id]: createDefaultCondition() };
    const squad = { starters: [FW], bench: [], conditionMap };
    const event = assembleManagerEvent({
      template: eventOf('lr_team_14_medical_recovery_talk'),
      streak: 0,
      ...squad,
      teamName: '팀',
      managerName: '감독',
      nextOpponentName: '상대',
      userRank: 3,
    });
    const { resolution } = resolveManagerEventChoice({
      event,
      choiceId: event.choices[0].id,
      ...squad,
      currentTeamMorale: 60,
      rng: () => 0.5,
    });
    expect(resolution.target?.templateId).toBe('lr_team_14_medical_recovery_talk');
    expect(modalSrc).toContain('eventId={about?.templateId}');
  });
});

describe('v12.91 round 2: one kit in every room', () => {
  const ROOMS = ['locker_defeat_silence', 'medical_rehab_room', 'training_rainy_ground', 'stadium_tunnel'] as const;
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };

  it('dresses a goalkeeper in his own shirt and gloves wherever he is the one the event is about', () => {
    for (const room of ROOMS) {
      const inks = (player: Player) =>
        sceneInks(SCENE_ARTS[room]!, CLUB.primaryColor, CLUB.secondaryColor, undefined, toMatchSpritePlayer(player));
      const keeper = inks(GK);
      const striker = inks(FW);
      expect([striker.A, striker.B, striker.C], room).toEqual([striker.p, striker.P, striker['+']]);
      expect([striker.I, striker.J, striker.K], 'bare hands').toEqual([striker.u, striker.v, striker.W]);
      expect(keeper.B, room).not.toBe(keeper.P);
      const { topRim, gloveRim } = resolvePitchKitPalette(CLUB.primaryColor, CLUB.secondaryColor, true, toMatchSpritePlayer(GK).id);
      expect([keeper.C, keeper.K], room).toEqual([topRim, gloveRim]);

      const drawn = (player: Player) => picture(room, undefined, player);
      // in the rain his hands are on his hips, out of sight
      for (const ink of room === 'training_rainy_ground' ? [keeper.B] : [keeper.B, keeper.J]) {
        expect(drawn(GK), `${room} ${ink}`).toContain(`fill="${ink}"`);
        expect(drawn(FW), `${room} ${ink}`).not.toContain(`fill="${ink}"`);
      }
    }
  });

  it('takes the shorts from the match kit in every room, without a new colour', () => {
    for (const [primary, secondary] of [['#ef0107', '#ffffff'], ['#132257', '#ffffff'], ['#fde100', '#000000'], ['#ffffff', '#1e3a8a']]) {
      const wanted = resolvePitchKitPalette(primary, secondary, false, 'any').bottomMain;
      for (const room of ROOMS) {
        const art = SCENE_ARTS[room]!;
        const { k, l, m } = sceneInks(art, primary, secondary);
        for (const ink of [k, l, m]) expect(Object.values(art.palette), room).toContain(ink);
        // dark shorts are dark and white shorts are white, whichever room it is
        expect(light(l) > 128, `${room} ${primary}`).toBe(light(wanted) > 128);
      }
    }
  });
});

describe('v12.91 round 2: epilogue pictures', () => {
  const SCENES: DynastyEpilogueSceneId[] = [
    'dynasty_baton_pass', 'dynasty_iron_fortress', 'dynasty_rebuild_winter', 'dynasty_cup_night', 'dynasty_late_miracle',
  ];
  const epilogue = (sceneId: DynastyEpilogueSceneId, cast?: Player[]) =>
    renderToStaticMarkup(
      createElement(PixelDynastyEpilogueSvg, {
        sceneId,
        clubPrimaryColor: '#ef0107',
        clubSecondaryColor: '#ffffff',
        trophyVariants: ['league'],
        trophyCount: 1,
        seasonTrophyCounts: [1],
        cast,
      } as unknown as Parameters<typeof PixelDynastyEpilogueSvg>[0]),
    );
  const scales = (html: string) =>
    [...html.matchAll(/data-match-player="[^"]*">(?:<rect[^>]*>(?:<\/rect>)?)?<g transform="translate\([^)]*\) scale\(([-\d.]+)/g)].map((m) => Math.abs(Number(m[1])));

  it('draws the named players at the size of everybody else', () => {
    for (const scene of SCENES) {
      for (const cast of [undefined, [FW, GK]]) {
        const html = epilogue(scene, cast);
        const sizes = scales(html);
        expect(sizes.length, scene).toBeGreaterThan(0);
        expect(sizes, scene).toHaveLength(footballers(html).length);
        expect(new Set(sizes), scene).toEqual(new Set([0.5]));
      }
    }
  });

  it('makes the armband a band, not a plank', () => {
    const html = epilogue('dynasty_baton_pass', [FW, ACTIVE_PLAYERS.find((p) => p.position === 'MF')!]);
    const width = Number(/data-armband="true"[^>]*><rect width="([\d.]+)"/.exec(html)?.[1]);
    expect(width).toBeGreaterThanOrEqual(5);
    expect(width).toBeLessThanOrEqual(6);
  });

  it('puts a goalkeeper of the match, gloves and all, in the goal of the fortress', () => {
    const backs = ACTIVE_PLAYERS.filter((p) => p.position === 'DF').slice(0, 4);
    for (const cast of [undefined, [...backs, GK]]) {
      const html = epilogue('dynasty_iron_fortress', cast);
      expect(footballers(html).length).toBeGreaterThanOrEqual(5);
      if (cast) expect(footballers(html)).toEqual(expect.arrayContaining(cast.map((p) => toMatchSpritePlayer(p).id)));
      const { gloveMain } = resolvePitchKitPalette('#ef0107', '#ffffff', true, GK.id);
      // the diver faces the other way: his gloves sit in the mirrored figure
      const diver = html.split('data-match-player=').find((part) => part.includes('scale(-0.5'));
      expect(diver).toContain(`fill="${gloveMain}"`);
    }
  });
});
