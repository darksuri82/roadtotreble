import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { getClubManager } from '../data/aiManagers';
import {
  applyClubhouseDrillResult,
  applyClubhouseEncouragement,
  buildClubhouseCampusMap,
  canClaimDrillReward,
  canEncourageThisRound,
  determineCampusAtmosphere,
  getClubhouseEffectiveRound,
  getDrillCooldownRemaining,
  pixelToTile,
  tileToPixelCenter,
} from '../engine/clubhouseMapEngine';
import { hexToRgba, mixHex } from '../engine/clubhousePixelAtlas';
import { resolvePlayerNpcAppearance } from '../engine/clubhouseCharacterSprites';
import {
  buildMatchdayRoomMap,
  commandMatchdayManagerMoveToPixel,
  computeMatchdayTriggerTagAnchor,
  createMatchdayRoomWorld,
  findMatchdayGridPath,
  isConfirmOrInteractKey,
  loadMatchdayWalkinMode,
  MATCHDAY_LOGICAL_HEIGHT,
  MATCHDAY_LOGICAL_WIDTH,
  MATCHDAY_WALKIN_STORAGE_KEY,
  resolveMatchdayKeyAction,
  resolveMatchdayVenueTheme,
  saveMatchdayWalkinMode,
  shouldUseMatchdayWalkin,
} from '../engine/matchdayRoomEngine';
import {
  computeRpgCameraViewport,
  RPG_FOLLOW_VIEW_H,
  RPG_FOLLOW_VIEW_W,
  screenToWorld,
  worldToViewportPct,
} from '../engine/rpgCameraEngine';
import { resolveClubRoster } from '../utils/playerLookup';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Club } from '../types/league';

function buildCareerState(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return st;
}

describe('v12.22.0 Mobile Follow-Zoom Camera, UCL Unified Round, Gambit Removal, and Phase 3 Matchday Room', () => {
  it('1) Shared RPG follow-zoom camera computes 320x240 viewport with edge clamp, integer snap, and screenToWorld/worldToViewportPct round-trip', () => {
    const full = computeRpgCameraViewport(640, 320, 320, 240, 50, 50, 'full_map');
    expect(full.camX).toBe(0);
    expect(full.camY).toBe(0);
    expect(full.viewW).toBe(640);
    expect(full.viewH).toBe(320);

    const topLeft = computeRpgCameraViewport(
      640,
      320,
      RPG_FOLLOW_VIEW_W,
      RPG_FOLLOW_VIEW_H,
      40.7,
      30.4,
      'follow_zoom',
    );
    expect(topLeft.camX).toBe(0);
    expect(topLeft.camY).toBe(0);

    const mid = computeRpgCameraViewport(
      640,
      320,
      RPG_FOLLOW_VIEW_W,
      RPG_FOLLOW_VIEW_H,
      310.6,
      195.2,
      'follow_zoom',
    );
    expect(Number.isInteger(mid.camX)).toBe(true);
    expect(Number.isInteger(mid.camY)).toBe(true);
    expect(mid.camX).toBe(Math.round(310.6 - 160));
    expect(mid.camY).toBe(Math.round(195.2 - 120));

    const botRight = computeRpgCameraViewport(
      640,
      320,
      RPG_FOLLOW_VIEW_W,
      RPG_FOLLOW_VIEW_H,
      620,
      310,
      'follow_zoom',
    );
    expect(botRight.camX).toBe(320);
    expect(botRight.camY).toBe(80);

    // Center pixel projected to % and inverted back via screenToWorld stays 1:1
    const worldPt = { x: 420, y: 185 };
    const pct = worldToViewportPct(worldPt.x, worldPt.y, botRight);
    expect(pct.visible).toBe(true);
    const inv = screenToWorld(
      (pct.leftPct / 100) * 320,
      (pct.topPct / 100) * 240,
      { left: 0, top: 0, width: 320, height: 240 },
      botRight,
    );
    expect(inv).not.toBeNull();
    expect(Math.abs(inv!.x - worldPt.x)).toBeLessThan(0.01);
    expect(Math.abs(inv!.y - worldPt.y)).toBeLessThan(0.01);
  });

  it('2) Unified UCL effective round counter increases monotonically across UCL stages and drives encouragement, 3R drill cooldown, and night atmosphere', () => {
    const base = buildCareerState();
    const uclLeaguePhase: GameState = {
      ...base,
      phase: 'ucl',
      season: {
        ...base.season!,
        currentRound: 38,
        ucl: {
          seasonLabel: 'UCL',
          clubs: base.season!.clubs,
          teams: [],
          leaguePhaseRound: 2,
          leaguePhaseFixtures: [],
          standings: base.season!.standings,
          aiRosters: {},
          ties: { playoff: [], r16: [], qf: [], sf: [], final: [] },
          knockoutLeg: 1,
          stage: 'league_phase',
          completed: false,
          userParticipated: true,
          championTeamId: null,
          userEliminatedAt: null,
          userLeaguePhaseRank: null,
          enteredViaPlayoff: false,
          lastUserMatch: null,
          isDirectR16: false,
        },
      },
    };

    const effLp2 = getClubhouseEffectiveRound(uclLeaguePhase);
    expect(effLp2).toBe(40);
    expect(determineCampusAtmosphere(uclLeaguePhase).timeOfDay).toBe('night');

    // Encourage at LP round 2 (effective 40) -> locks 40, unlocks when advancing to LP round 3 (effective 41)
    const encRes = applyClubhouseEncouragement(
      uclLeaguePhase,
      base.starters[0]!.id,
    );
    expect(encRes.result.applied).toBe(true);
    expect(
      canEncourageThisRound(encRes.nextState.season?.clubhouseState, effLp2),
    ).toBe(false);

    const uclLp3: GameState = {
      ...encRes.nextState,
      season: {
        ...encRes.nextState.season!,
        ucl: { ...uclLeaguePhase.season!.ucl!, leaguePhaseRound: 3 },
      },
    };
    const effLp3 = getClubhouseEffectiveRound(uclLp3);
    expect(effLp3).toBe(41);
    expect(canEncourageThisRound(uclLp3.season?.clubhouseState, effLp3)).toBe(
      true,
    );

    // Claim drill reward at effective 41 -> requires +3 progression (effective 44) across knockouts
    const drillRes = applyClubhouseDrillResult(uclLp3, {
      drillKind: 'rondo',
      score: 980,
      grade: 'A',
      participantIds: [base.starters[0]!.id],
    });
    expect(drillRes.result.applied).toBe(true);
    const afterDrillClubhouse = drillRes.nextState.season?.clubhouseState;
    expect(canClaimDrillReward(afterDrillClubhouse, effLp3)).toBe(false);
    expect(getDrillCooldownRemaining(afterDrillClubhouse, 42)).toBe(2);
    expect(canClaimDrillReward(afterDrillClubhouse, 44)).toBe(true);

    const uclFinal: GameState = {
      ...uclLp3,
      season: {
        ...uclLp3.season!,
        ucl: { ...uclLp3.season!.ucl!, stage: 'final', knockoutLeg: 1 },
      },
    };
    expect(getClubhouseEffectiveRound(uclFinal)).toBeGreaterThan(effLp3);
  });

  it('3) Phase 3 Matchday Locker Room & Tunnel themes build valid A* paths, dual palettes, trophy plinth, real rosters/coaches without meta terms, and strict isolation', () => {
    const st = buildCareerState();
    const opponent: Club =
      st.season!.clubs.find((c) => !c.isUser) ?? st.season!.clubs[0];
    const oppRoster = resolveClubRoster({
      clubId: opponent.id,
      club: opponent,
      leagueId: st.season!.leagueId,
      season: st.season!,
      userStarters: st.starters,
      userBench: st.bench,
    });

    expect(resolveMatchdayVenueTheme({ isHome: true, isFinal: false })).toBe(
      'home',
    );
    expect(resolveMatchdayVenueTheme({ isHome: false, isFinal: false })).toBe(
      'away',
    );
    expect(resolveMatchdayVenueTheme({ isHome: true, isFinal: true })).toBe(
      'neutral_final',
    );

    const themes = ['home', 'away', 'neutral_final'] as const;
    for (const theme of themes) {
      const map = buildMatchdayRoomMap(theme, {
        userClub: st.userClub,
        opponentClub: opponent,
        competitionLabel: 'UEFA 챔피언스리그 결승',
      });
      expect(map.width * map.tileSize).toBe(MATCHDAY_LOGICAL_WIDTH);
      expect(map.height * map.tileSize).toBe(MATCHDAY_LOGICAL_HEIGHT);

      const boardTrig = map.layers.triggers.find(
        (t) => t.id === 'matchday_whiteboard',
      );
      const exitTrig = map.layers.triggers.find((t) => t.id === 'pitch_exit');
      expect(boardTrig).toBeDefined();
      expect(exitTrig).toBeDefined();

      const pathToBoard = findMatchdayGridPath(map, map.spawn, {
        tx: boardTrig!.interactTx,
        ty: boardTrig!.interactTy,
      });
      const pathToExit = findMatchdayGridPath(map, map.spawn, {
        tx: exitTrig!.interactTx,
        ty: exitTrig!.interactTy,
      });
      expect(pathToBoard.length).toBeGreaterThan(0);
      expect(pathToExit.length).toBeGreaterThan(0);

      if (theme === 'away') {
        expect(map.tunnelPrimary).toBe(opponent.primaryColor);
        expect(map.tunnelSecondary).toBe(opponent.secondaryColor);
        expect(map.stadiumBannerTitle).toContain(opponent.name);
      }

      const plinthTrig = map.layers.triggers.find(
        (t) => t.id === 'trophy_plinth',
      );
      const hasPlinthProp = map.layers.props.some(
        (p) => p.kind === 'trophy_plinth',
      );
      if (theme === 'neutral_final') {
        expect(plinthTrig).toBeDefined();
        expect(hasPlinthProp).toBe(true);
        expect(
          map.layers.props.some((p) => p.kind === 'split_final_banner'),
        ).toBe(true);
        const pathToTrophy = findMatchdayGridPath(map, map.spawn, {
          tx: plinthTrig!.interactTx,
          ty: plinthTrig!.interactTy,
        });
        expect(pathToTrophy.length).toBeGreaterThan(0);
      } else {
        expect(plinthTrig).toBeUndefined();
        expect(hasPlinthProp).toBe(false);
      }
    }

    const expectedCoach = getClubManager(opponent);
    const rivalPlayer = oppRoster[oppRoster.length - 1] ?? oppRoster[0];
    const world = createMatchdayRoomWorld({
      state: st,
      opponentClub: opponent,
      opponentRoster: oppRoster,
      isHome: false,
      isFinal: true,
      competitionLabel: '챔피언스리그 결승',
      roundLabel: '결승',
      spotlight: rivalPlayer
        ? {
            tag: 'revenge',
            icon: '⚔️',
            badgeLabel: '복수전',
            headline: `${rivalPlayer.name}와의 재회`,
            subtext: '전 소속팀 상대 빅매치',
            competition: 'ucl',
            round: 38,
            opponentClubId: opponent.id,
            opponentClubName: opponent.name,
            mandatoryLive2D: true,
            revengePlayers: [
              {
                playerId: rivalPlayer.id,
                playerName: rivalPlayer.name,
                position: rivalPlayer.position,
                ovr: rivalPlayer.ovr,
                reason: 'sold',
              },
            ],
          }
        : null,
    });

    const userNpcs = world.npcs.filter((n) => n.role === 'user_starter');
    const oppNpcs = world.npcs.filter((n) => n.role === 'opponent_starter');
    const coachNpc = world.npcs.find((n) => n.role === 'opponent_manager');

    expect(userNpcs.length).toBeGreaterThanOrEqual(6);
    expect(userNpcs.length).toBeLessThanOrEqual(8);
    expect(oppNpcs.length).toBeGreaterThanOrEqual(3);
    expect(oppNpcs.length).toBeLessThanOrEqual(4);
    expect(coachNpc).toBeDefined();
    expect(coachNpc!.name).toContain(expectedCoach.name);

    if (rivalPlayer) {
      expect(oppNpcs[0].player?.id).toBe(rivalPlayer.id);
      expect(oppNpcs[0].isSpotlightRival).toBe(true);
    }

    // Zero user-facing meta terms ("AI", "봇", "컴퓨터") anywhere in Phase 3 entities/labels
    const forbiddenRe = /\bAI\b|봇|컴퓨터/i;
    expect(forbiddenRe.test(world.context.stadiumTitle)).toBe(false);
    for (const npc of world.npcs) {
      expect(forbiddenRe.test(npc.name)).toBe(false);
      expect(forbiddenRe.test(npc.positionLabel)).toBe(false);
      expect(forbiddenRe.test(npc.quote)).toBe(false);
    }
    for (const trig of world.map.layers.triggers) {
      expect(forbiddenRe.test(trig.label)).toBe(false);
      expect(forbiddenRe.test(trig.subtitle)).toBe(false);
    }

    // Matchday kit appearance clears training bibs
    const kitApp = resolvePlayerNpcAppearance({
      player: st.starters[0]!,
      clubPrimary: st.userClub.primaryColor,
      clubSecondary: st.userClub.secondaryColor,
      roleTag: 'focused',
      isAcademyYouth: false,
      matchdayKit: true,
    });
    expect(kitApp.bibAccent).toBeNull();

    // Campus scenes remain intact and non-regressed
    const indoorMap = buildClubhouseCampusMap('indoor');
    const outdoorMap = buildClubhouseCampusMap('outdoor');
    expect(indoorMap.width).toBe(40);
    expect(outdoorMap.width).toBe(40);
  });

  it('4) Walk-in mode gating handles all/spotlight_only/off, localStorage persistence, and strictly blocks Story Mode and Multiplayer', () => {
    expect(
      shouldUseMatchdayWalkin({ mode: 'all', isSpotlight: false }),
    ).toBe(true);
    expect(
      shouldUseMatchdayWalkin({ mode: 'spotlight_only', isSpotlight: false }),
    ).toBe(false);
    expect(
      shouldUseMatchdayWalkin({ mode: 'spotlight_only', isSpotlight: true }),
    ).toBe(true);
    expect(shouldUseMatchdayWalkin({ mode: 'spotlight_only', isFirstMatch: true })).toBe(true);
    expect(shouldUseMatchdayWalkin({ mode: 'off', isFirstMatch: true })).toBe(false);
    expect(
      shouldUseMatchdayWalkin({
        mode: 'spotlight_only',
        isKnockoutOrCup: true,
      }),
    ).toBe(true);
    expect(
      shouldUseMatchdayWalkin({ mode: 'off', isSpotlight: true }),
    ).toBe(false);
    expect(
      shouldUseMatchdayWalkin({
        mode: 'all',
        isSpotlight: true,
        isStoryMode: true,
      }),
    ).toBe(false);
    expect(
      shouldUseMatchdayWalkin({
        mode: 'all',
        isSpotlight: true,
        isMultiplayer: true,
      }),
    ).toBe(false);

    const store = new Map<string, string>();
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };
    try {
      // v15.8 the first match and the big ones, until the player picks something else
      expect(loadMatchdayWalkinMode()).toBe('spotlight_only');
      saveMatchdayWalkinMode('all');
      expect(loadMatchdayWalkinMode()).toBe('all');
      saveMatchdayWalkinMode('spotlight_only');
      expect(store.get(MATCHDAY_WALKIN_STORAGE_KEY)).toBe('spotlight_only');
      expect(loadMatchdayWalkinMode()).toBe('spotlight_only');
      saveMatchdayWalkinMode('off');
      expect(loadMatchdayWalkinMode()).toBe('off');
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });

  it('5) Luxury dressing room/tunnel layout places non-overlapping props & walkable NPCs, resolves Korean-IME Spacebar dialogue confirmation, and mixes club colors safely', () => {
    const st = buildCareerState();
    const opponent: Club =
      st.season!.clubs.find((c) => !c.isUser) ?? st.season!.clubs[0];
    const oppRoster = resolveClubRoster({
      clubId: opponent.id,
      club: opponent,
      leagueId: st.season!.leagueId,
      season: st.season!,
      userStarters: st.starters,
      userBench: st.bench,
    });

    const world = createMatchdayRoomWorld({
      state: st,
      opponentClub: opponent,
      opponentRoster: oppRoster,
      isHome: true,
      isFinal: true,
      competitionLabel: 'UEFA 챔피언스리그 결승',
      roundLabel: '결승',
      spotlight: null,
    });

    const whiteboard = world.map.layers.props.find(
      (p) => p.id === 'md_whiteboard',
    );
    const tacticsTv = world.map.layers.props.find(
      (p) => p.id === 'md_tactics_tv',
    );
    const lockerBanks = world.map.layers.props.filter(
      (p) => p.kind === 'locker_bank',
    );
    const mediaBoards = world.map.layers.props.filter(
      (p) => p.kind === 'tunnel_media_board',
    );
    const ledPylons = world.map.layers.props.filter(
      (p) => p.kind === 'tunnel_led_pylon',
    );
    const kitTrunks = world.map.layers.props.filter(
      (p) => p.kind === 'kit_trunk',
    );

    expect(whiteboard?.wTiles).toBe(4);
    expect(whiteboard?.hTiles).toBe(2);
    expect(tacticsTv?.wTiles).toBe(3);
    expect(tacticsTv?.hTiles).toBe(2);
    expect(lockerBanks.length).toBe(2);
    expect(mediaBoards.length).toBe(1);
    expect(ledPylons.length).toBe(4);
    expect(kitTrunks.length).toBe(1);

    // Final championship trophy plinth is enlarged to 3x3 (48x48) with collision-free approach
    const trophyPlinth = world.map.layers.props.find(
      (p) => p.id === 'md_trophy_plinth',
    );
    const trophyTrig = world.map.layers.triggers.find(
      (t) => t.id === 'trophy_plinth',
    );
    const whiteboardTrig = world.map.layers.triggers.find(
      (t) => t.id === 'matchday_whiteboard',
    );
    expect(trophyPlinth).toBeDefined();
    expect(trophyPlinth?.tx).toBe(27);
    expect(trophyPlinth?.ty).toBe(4);
    expect(trophyPlinth?.wTiles).toBe(3);
    expect(trophyPlinth?.hTiles).toBe(3);
    expect(trophyPlinth?.footY).toBe(112);
    expect(trophyTrig?.interactTx).toBe(28);
    expect(trophyTrig?.interactTy).toBe(7);
    expect(world.map.layers.collision[7][28]).toBe(false);
    expect(
      findMatchdayGridPath(world.map, world.map.spawn, { tx: 28, ty: 7 }).length,
    ).toBeGreaterThan(0);

    // Floating trigger labels must anchor strictly outside the trophy & whiteboard visuals (0px overlap)
    const trophyAnchor = computeMatchdayTriggerTagAnchor(world.map, trophyTrig!);
    expect(trophyAnchor.worldX).toBe(28.5 * 16);
    expect(trophyAnchor.worldY).toBeLessThanOrEqual(4 * 16 - 4);
    expect(trophyAnchor.anchorBelow).toBe(false);

    const boardAnchor = computeMatchdayTriggerTagAnchor(world.map, whiteboardTrig!);
    expect(boardAnchor.worldY).toBeGreaterThanOrEqual((1 + 2) * 16 + 2);
    expect(boardAnchor.anchorBelow).toBe(true);

    // Clicking anywhere on the enlarged 3x3 trophy podium navigates to trophy_plinth trigger
    const upperLeftCorner = tileToPixelCenter(27, 4);
    expect(
      commandMatchdayManagerMoveToPixel(world, upperLeftCorner.x, upperLeftCorner.y),
    ).toBe(true);
    expect(world.manager.pendingInteraction).toEqual({
      kind: 'trigger',
      triggerId: 'trophy_plinth',
    });

    // Every NPC must stand on a valid collision-free walkable tile and be reachable from spawn
    for (const npc of world.npcs) {
      const tile = pixelToTile(npc.x, npc.y);
      expect(world.map.layers.collision[tile.ty][tile.tx]).toBe(false);
      const path = findMatchdayGridPath(world.map, world.map.spawn, tile);
      expect(path.length).toBeGreaterThan(0);
    }

    // Korean-IME-safe Spacebar confirmation & free-roam interaction
    expect(isConfirmOrInteractKey('Process', 'Space')).toBe(true);
    expect(isConfirmOrInteractKey(' ', 'Space')).toBe(true);
    expect(isConfirmOrInteractKey('Enter', 'Enter')).toBe(true);
    expect(isConfirmOrInteractKey('e', 'KeyE')).toBe(true);

    expect(
      resolveMatchdayKeyAction({
        key: 'Process',
        code: 'Space',
        repeat: false,
        enteringFade: false,
        tacticsOpen: false,
        trophyNoticeOpen: false,
        hasActiveBubble: true,
      }),
    ).toEqual({ kind: 'confirm_bubble' });

    expect(
      resolveMatchdayKeyAction({
        key: ' ',
        code: 'Space',
        repeat: true,
        enteringFade: false,
        tacticsOpen: false,
        trophyNoticeOpen: false,
        hasActiveBubble: true,
      }),
    ).toEqual({ kind: 'none' });

    expect(
      resolveMatchdayKeyAction({
        key: ' ',
        code: 'Space',
        repeat: false,
        enteringFade: false,
        tacticsOpen: false,
        trophyNoticeOpen: true,
        hasActiveBubble: false,
      }),
    ).toEqual({ kind: 'close_trophy_notice' });

    expect(
      resolveMatchdayKeyAction({
        key: 'Escape',
        code: 'Escape',
        repeat: false,
        enteringFade: false,
        tacticsOpen: true,
        trophyNoticeOpen: false,
        hasActiveBubble: false,
      }),
    ).toEqual({ kind: 'close_tactics' });

    expect(
      resolveMatchdayKeyAction({
        key: 'Process',
        code: 'Space',
        repeat: false,
        enteringFade: false,
        tacticsOpen: false,
        trophyNoticeOpen: false,
        hasActiveBubble: false,
      }),
    ).toEqual({ kind: 'interact_nearest' });

    // Color mixing & rgba helpers remain valid and clamped
    expect(mixHex('#000000', '#ffffff', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
    expect(mixHex('#123456', '#abcdef', -1)).toBe('#123456');
    expect(hexToRgba('#38bdf8', 0.25)).toBe('rgba(56, 189, 248, 0.25)');
  });
});
