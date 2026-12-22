import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import playerDetailModalSrc from '../components/common/PlayerDetailModal.tsx?raw';
import trainingGroundTabSrc from '../components/league/TrainingGroundTab.tsx?raw';
import mpLeagueDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import mpLeagueH2HViewSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import mpLeagueRootSrc from '../components/multiplayer/league/MpLeagueRoot.tsx?raw';
import mpLeagueSquadEditorSrc from '../components/multiplayer/league/MpLeagueSquadEditor.tsx?raw';
import mpLeagueTransferModalSrc from '../components/multiplayer/league/MpLeagueTransferModal.tsx?raw';
import useMpLeagueHostSrc from '../components/multiplayer/league/useMpLeagueHost.ts?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { MAX_FOCUSED_DEVELOPMENT_PLAYERS } from '../engine/awakeningEngine';
import {
  REGULAR_TRANSFER_ADAPTATION_MATCHES,
  UCL_TRANSFER_ADAPTATION_MATCHES,
} from '../engine/chemistryEngine';
import {
  buildAutoPick,
  collectTakenIds,
  draftRoundOf,
  rebuildSquadFromPicks,
  rollCandidates,
  roundSpinnerId,
  snakePickerId,
  spinSharedRoll,
  totalSnakePicks,
} from '../engine/mpLeagueDraft';
import {
  buildMpLeagueLive,
  createMpLeagueSeason,
  dismissMpLeaguePremonitionAlert,
  grantMpLeagueConsent,
  mpHumanClubId,
  runMpLeague,
  submitMpLeagueTrade,
  toggleMpLeagueFocusedPlayer,
} from '../engine/mpLeagueEngine';
import { buildMpH2HClubs, kickoffMpH2H } from '../engine/mpLeagueH2H';
import { finalizeMpLeagueSeason } from '../engine/mpLeagueScore';
import { extractClubStintAsSeasonStats } from '../engine/standingsEngine';
import { analyzeClubPositionNeeds } from '../engine/transferEngine';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { IncomingTradeOffer, ManagerTraitId } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type {
  MpH2HSpec,
  MpLeagueHostState,
  MpLeagueHuman,
  MpLeaguePickRow,
  MpSquadInput,
} from '../types/mpLeague';
import { normalizeMpLeagueSettings } from '../types/mpLeague';
import type { Player } from '../types/player';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeHumans(count: number, traits?: ManagerTraitId[]): MpLeagueHuman[] {
  return Array.from({ length: count }, (_, i) => ({
    playerId: `p${i + 1}`,
    clubId: mpHumanClubId(i),
    nickname: `감독${i + 1}`,
    avatar: DEFAULT_MANAGER_AVATAR,
    profile: {
      name: `FC 친구${i + 1}`,
      shortName: `F${i + 1}`,
      primaryColor: '#10b981',
      secondaryColor: '#f8fafc',
      pattern: 'solid' as const,
    },
    managerTraitId: traits?.[i] ?? 'big_game_hunter',
  }));
}

function runAutoDraft(
  humans: MpLeagueHuman[],
  rng: () => number,
): Record<string, MpSquadInput> {
  const order = humans.map((h) => h.playerId);
  const picks: MpLeaguePickRow[] = [];
  const total = totalSnakePicks(order.length);
  const pool = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'] as const;
  let roll: ReturnType<typeof spinSharedRoll> = [];
  for (let pickNo = 0; pickNo < total; pickNo += 1) {
    const pickerId = snakePickerId(pickNo, order);
    if (!pickerId) throw new Error('missing picker');
    const round = draftRoundOf(pickNo, order.length);
    if (pickNo % order.length === 0) {
      const spinnerId = roundSpinnerId(round, order);
      if (spinnerId !== pickerId) throw new Error('spinner must pick first');
      const sBoard = rebuildSquadFromPicks(picks, pickerId);
      roll = spinSharedRoll({
        formation: '4-3-3',
        starters: sBoard.starters,
        bench: sBoard.bench,
        takenIds: collectTakenIds(picks),
        allowedLeagueIds: [...pool],
        playerCount: order.length,
        rng,
      });
    }
    const board = rebuildSquadFromPicks(picks, pickerId);
    const takenIds = collectTakenIds(picks);
    const pick = buildAutoPick({
      formation: '4-3-3',
      starters: board.starters,
      bench: board.bench,
      takenIds,
      allowedLeagueIds: [...pool],
      shownCandidates: rollCandidates(roll, takenIds),
      rng,
    });
    if (!pick) throw new Error(`no pick at ${pickNo}`);
    picks.push({
      room_id: 'room-v1170',
      draft_generation: 1,
      pick_no: pickNo,
      player_ref: pick.player.id,
      picker_id: pickerId,
      player_json: pick,
      created_at: new Date().toISOString(),
    });
  }

  const squads: Record<string, MpSquadInput> = {};
  for (const h of humans) {
    const board = rebuildSquadFromPicks(picks, h.playerId);
    squads[h.clubId] = {
      managerTraitId: h.managerTraitId,
      formation: '4-3-3',
      tactic: 'balanced',
      starters: board.starters.filter((p): p is Player => Boolean(p)),
      bench: board.bench.filter((p): p is Player => Boolean(p)),
    };
  }
  return squads;
}

describe('v11.7.0 Multiplayer League core system port (Phase 3)', () => {
  it('1) toggleMpLeagueFocusedPlayer enforces max 2 & OVR<=89/non-legend eligibility, dismissMpLeaguePremonitionAlert clears alerts, and buildMpLeagueLive publishes all fields', () => {
    const rng = mulberry32(117001);
    const humans = makeHumans(2);
    const squads = runAutoDraft(humans, rng);
    const clubId = humans[0].clubId;

    // Ensure our squad has at least 3 eligible (OVR <= 89, non-legend) players and 1 ineligible legend/90+
    const patchedStarters = squads[clubId].starters.map((p, idx) => {
      if (idx <= 2) return { ...p, ovr: 81 + idx, isLegend: false };
      if (idx === 3) return { ...p, ovr: 92, isLegend: true };
      return p;
    });
    squads[clubId] = { ...squads[clubId], starters: patchedStarters };

    let state = createMpLeagueSeason({
      roomId: 'room-v1170-focus',
      seasonKey: 's1170-focus',
      settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: false }),
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      humans,
      squads,
      rng,
    });

    const p0 = patchedStarters[0].id;
    const p1 = patchedStarters[1].id;
    const p2 = patchedStarters[2].id;
    const legendP = patchedStarters[3].id;

    // Toggle on 1st & 2nd eligible players
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, p0);
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, p1);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds).toEqual([p0, p1]);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds?.length).toBe(
      MAX_FOCUSED_DEVELOPMENT_PLAYERS,
    );

    // 3rd player blocked while full
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, p2);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds).toEqual([p0, p1]);

    // Toggle off 1st player, then attempt ineligible legend -> blocked, then add p2 -> allowed
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, p0);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds).toEqual([p1]);
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, legendP);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds).toEqual([p1]);
    state = toggleMpLeagueFocusedPlayer(state, squads, clubId, p2);
    expect(state.perHuman[clubId].focusedDevelopmentPlayerIds).toEqual([p1, p2]);

    // Premonition alerts + progress + adaptation published via buildMpLeagueLive
    state = {
      ...state,
      perHuman: {
        ...state.perHuman,
        [clubId]: {
          ...state.perHuman[clubId],
          awakeningProgressByPlayerId: { [p1]: 100 },
          awakeningPremonitions: {
            [p1]: {
              playerId: p1,
              playerName: patchedStarters[1].name,
              triggeredRound: 12,
              competition: 'league',
              progressScore: 100,
              hintText: '강팀전 고평점 또는 MOM 활약 시 각성 점화',
            },
          },
          pendingPremonitionAlerts: [
            {
              id: `premonition-${p1}-12`,
              playerId: p1,
              playerName: patchedStarters[1].name,
              position: patchedStarters[1].position,
              mainPosition: patchedStarters[1].mainPositions[0] ?? 'CM',
              nationality: patchedStarters[1].nationality,
              nationalityCode: patchedStarters[1].nationalityCode,
              ovr: patchedStarters[1].ovr,
              expectedGainText: '+3~+7',
              hintText: '강팀전 고평점 또는 MOM 활약 시 각성 점화',
              round: 12,
              competition: 'league',
            },
          ],
          playerAdaptationMatches: { [p2]: 2 },
        },
      },
    };

    const live = buildMpLeagueLive(state, squads);
    const liveMine = live.byClub[clubId];
    expect(liveMine.focusedDevelopmentPlayerIds).toEqual([p1, p2]);
    expect(liveMine.awakeningProgressByPlayerId?.[p1]).toBe(100);
    expect(liveMine.awakeningPremonitions?.[p1]?.triggeredRound).toBe(12);
    expect(liveMine.pendingPremonitionAlerts?.length).toBe(1);
    expect(liveMine.playerAdaptationMatches?.[p2]).toBe(2);

    // Dismiss premonition alert cleanly
    state = dismissMpLeaguePremonitionAlert(state, clubId, p1);
    expect(state.perHuman[clubId].pendingPremonitionAlerts).toBeUndefined();
  });

  it('2) submitMpLeagueTrade assigns adaptation matches (3 league / 2 UCL), scrubs traded-out player focus/premonition/adaptation, preserves clubStints, and isolates final squadStats strictly per club stint', () => {
    const rng = mulberry32(117002);
    const humans = makeHumans(2);
    const squads = runAutoDraft(humans, rng);
    const clubId = humans[0].clubId;

    let state: MpLeagueHostState = createMpLeagueSeason({
      roomId: 'room-v1170-trade',
      seasonKey: 's1170-trade',
      settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: false }),
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      humans,
      squads,
      rng,
    });

    // Pick an AI club from the same league and a non-GK starter from our squad
    const aiClub = state.clubs.find((c) => !c.id.startsWith('mp-'))!;
    const aiRoster = state.aiRosters[aiClub.id];
    const incoming = aiRoster.find((p) => p.position !== 'GK')!;
    const outgoing = squads[clubId].starters.find((p) => p.position !== 'GK')!;

    // Seed prior AI club stats for incoming (7 goals at aiClub) + focus/premonition/adaptation on outgoing
    const priorEntry: PlayerSeasonStats = {
      playerId: incoming.id,
      playerName: incoming.name,
      teamId: aiClub.id,
      teamName: aiClub.name,
      teamShortName: aiClub.shortName,
      teamPrimaryColor: aiClub.primaryColor,
      teamSecondaryColor: aiClub.secondaryColor,
      isUserTeam: false,
      position: incoming.position,
      mainPositions: incoming.mainPositions,
      ovr: incoming.ovr,
      appearances: 10,
      starts: 10,
      subAppearances: 0,
      minutesPlayed: 900,
      goals: 7,
      assists: 3,
      xgSum: 5.5,
      cleanSheets: 0,
      avgRating: 7.4,
      ratingSum: 74,
      momCount: 2,
      positionCounts: {},
      isLegend: Boolean(incoming.isLegend),
    };

    const offer: IncomingTradeOffer = {
      id: 'offer-test-1',
      club: aiClub,
      leagueId: state.settings.leagueId,
      clubRank: 6,
      leagueSize: 20,
      clubNeeds: analyzeClubPositionNeeds(aiRoster),
      userRequestedPlayers: [outgoing],
      aiOffersPlayers: [incoming],
      aiPitch: '보강 제안',
      status: 'pending',
    };

    state = {
      ...state,
      round: 14,
      flow: { kind: 'transfer', key: 'transfer:1' },
      transferWindowIndex: 1,
      allPlayerStats: {
        ...state.allPlayerStats,
        [incoming.id]: priorEntry,
      },
      perHuman: {
        ...state.perHuman,
        [clubId]: {
          ...state.perHuman[clubId],
          offers: [offer],
          attemptsLeft: 3,
          focusedDevelopmentPlayerIds: [outgoing.id],
          awakeningProgressByPlayerId: { [outgoing.id]: 64 },
          awakeningPremonitions: {
            [outgoing.id]: {
              playerId: outgoing.id,
              playerName: outgoing.name,
              triggeredRound: 12,
              competition: 'league',
              progressScore: 100,
              hintText: '테스트 전조',
            },
          },
          playerAdaptationMatches: { [outgoing.id]: 1 },
        },
      },
    };

    // Execute league-stage trade
    const traded = submitMpLeagueTrade({
      state,
      env: { squads, rng },
      clubId,
      offerId: offer.id,
    });
    expect(traded.note.success).toBe(true);
    expect(traded.squad).not.toBeNull();
    const afterHs = traded.state.perHuman[clubId];
    // Incoming gets REGULAR_TRANSFER_ADAPTATION_MATCHES (3), outgoing scrubbed completely
    expect(afterHs.playerAdaptationMatches?.[incoming.id]).toBe(
      REGULAR_TRANSFER_ADAPTATION_MATCHES,
    );
    expect(afterHs.playerAdaptationMatches?.[outgoing.id]).toBeUndefined();
    expect(afterHs.focusedDevelopmentPlayerIds).toBeUndefined();
    expect(afterHs.awakeningPremonitions).toBeUndefined();
    expect(afterHs.awakeningProgressByPlayerId).toBeUndefined();

    // Verify clubStints preservation & transferHistory
    const retagged = traded.state.allPlayerStats[incoming.id];
    expect(retagged.teamId).toBe(clubId);
    expect(retagged.clubStints?.[aiClub.id]?.goals).toBe(7);
    expect(extractClubStintAsSeasonStats(retagged, clubId)).toBeNull();
    expect(retagged.transferHistory?.length).toBe(1);
    expect(retagged.transferHistory?.[0].fromClubId).toBe(aiClub.id);
    expect(retagged.transferHistory?.[0].toClubId).toBe(clubId);

    // Simulate 2 goals scored for the friend's club and check finalizeMpLeagueSeason squadStats isolation
    const updatedSquads = { ...squads, [clubId]: traded.squad! };
    const withNewStintGoals: MpLeagueHostState = {
      ...traded.state,
      squads: updatedSquads,
      allPlayerStats: {
        ...traded.state.allPlayerStats,
        [incoming.id]: {
          ...retagged,
          appearances: 13,
          goals: 9,
          assists: 4,
          clubStints: {
            ...retagged.clubStints,
            [clubId]: {
              teamId: clubId,
              teamName: humans[0].profile.name,
              teamShortName: humans[0].profile.shortName,
              teamPrimaryColor: humans[0].profile.primaryColor,
              teamSecondaryColor: humans[0].profile.secondaryColor,
              isUserTeam: true,
              appearances: 3,
              starts: 3,
              subAppearances: 0,
              minutesPlayed: 270,
              goals: 2,
              assists: 1,
              xgSum: 1.8,
              cleanSheets: 0,
              ratingSum: 22.5,
              avgRating: 7.5,
              momCount: 1,
              positionCounts: {},
            },
          },
        },
      },
    };
    const finalState = finalizeMpLeagueSeason(withNewStintGoals, updatedSquads);
    const friendStat = finalState.final?.squadStats?.[clubId]?.find(
      (s) => s.playerId === incoming.id,
    );
    expect(friendStat).toBeDefined();
    // Strictly 2 goals / 3 apps for the friend club — NOT 9 goals from prior AI club!
    expect(friendStat?.goals).toBe(2);
    expect(friendStat?.appearances).toBe(3);

    // Also verify UCL-stage trade sets UCL_TRANSFER_ADAPTATION_MATCHES (2)
    const uclIncoming = aiRoster.find(
      (p) => p.position !== 'GK' && p.id !== incoming.id,
    )!;
    const uclOutgoing = traded.squad!.starters.find(
      (p) => p.position !== 'GK' && p.id !== incoming.id,
    )!;
    const uclOffer: IncomingTradeOffer = {
      ...offer,
      id: 'offer-ucl-2',
      userRequestedPlayers: [uclOutgoing],
      aiOffersPlayers: [uclIncoming],
      status: 'pending',
    };
    const uclState: MpLeagueHostState = {
      ...traded.state,
      stage: 'ucl',
      perHuman: {
        ...traded.state.perHuman,
        [clubId]: {
          ...traded.state.perHuman[clubId],
          offers: [uclOffer],
          attemptsLeft: 2,
        },
      },
    };
    const uclTraded = submitMpLeagueTrade({
      state: uclState,
      env: { squads: updatedSquads, rng },
      clubId,
      offerId: uclOffer.id,
    });
    expect(uclTraded.note.success).toBe(true);
    expect(
      uclTraded.state.perHuman[clubId].playerAdaptationMatches?.[uclIncoming.id],
    ).toBe(UCL_TRANSFER_ADAPTATION_MATCHES);

    // Verify adaptation decrements after playing a match round
    let roundState: MpLeagueHostState = {
      ...traded.state,
      round: 0,
      flow: { kind: 'consent', key: 'league-start', label: '개막' },
      todo: [{ t: 'league_round' }],
    };
    roundState = runMpLeague(grantMpLeagueConsent(roundState), {
      squads: updatedSquads,
      rng,
    });
    if (roundState.flow.kind !== 'h2h') {
      expect(
        roundState.perHuman[clubId].playerAdaptationMatches?.[incoming.id],
      ).toBe(REGULAR_TRANSFER_ADAPTATION_MATCHES - 1);
    }
  });

  it('3) buildMpH2HClubs reflects playerAdaptationMatches in H2H chemistry calculation', () => {
    const rng = mulberry32(117003);
    const humans = makeHumans(2);
    const squads = runAutoDraft(humans, rng);
    const homeId = humans[0].clubId;
    const awayId = humans[1].clubId;
    const spec: MpH2HSpec = {
      key: 'league:r1',
      ctx: 'league',
      label: '리그 1R',
      homeClubId: homeId,
      awayClubId: awayId,
      knockout: false,
      round: 1,
      speed: 2,
    };

    const match = kickoffMpH2H({
      spec,
      seasonKey: 's-h2h-adapt',
      home: {
        human: humans[0],
        formation: squads[homeId].formation,
        tactic: squads[homeId].tactic,
        starters: squads[homeId].starters,
        bench: squads[homeId].bench,
        teamMorale: 0,
      },
      away: {
        human: humans[1],
        formation: squads[awayId].formation,
        tactic: squads[awayId].tactic,
        starters: squads[awayId].starters,
        bench: squads[awayId].bench,
        teamMorale: 0,
      },
      conditions: {},
      rng,
    });

    const baseClubs = buildMpH2HClubs(humans, match, undefined);
    const adaptMap: Record<string, number> = {};
    for (const p of squads[homeId].starters) {
      adaptMap[p.id] = 3;
    }
    const adaptedClubs = buildMpH2HClubs(humans, match, {
      [homeId]: {
        playerAdaptationMatches: adaptMap,
      },
    });
    expect(
      adaptedClubs[homeId].att +
        adaptedClubs[homeId].mid +
        adaptedClubs[homeId].def,
    ).toBeLessThan(
      baseClubs[homeId].att + baseClubs[homeId].mid + baseClubs[homeId].def,
    );
  });

  it('4) UI wiring & v11.7.0 docs/modals 5-update rolling cap are cleanly synchronized', () => {
    // UI & Host wiring checks
    expect(mpLeagueSquadEditorSrc).toContain('TrainingGroundTab');
    expect(mpLeagueSquadEditorSrc).toContain('isMultiplayer');
    expect(mpLeagueSquadEditorSrc).toContain('playerAdaptationMatches');
    expect(trainingGroundTabSrc).toContain('isMultiplayer?: boolean');
    expect(mpLeagueTransferModalSrc).toContain('isCoreAceNfs');
    expect(mpLeagueTransferModalSrc).toContain('판매 불가');
    expect(mpLeagueDashboardSrc).toContain('AwakeningPremonitionModal');
    expect(mpLeagueDashboardSrc).toContain("activeOverlayModal === 'premonition'");
    expect(mpLeagueH2HViewSrc).toContain('playerAdaptationMatches');
    expect(useMpLeagueHostSrc).toContain("action.kind === 'focus_toggle'");
    expect(useMpLeagueHostSrc).toContain("action.kind === 'premonition_dismiss'");
    expect(mpLeagueRootSrc).toContain("'focus_toggle'");
    expect(mpLeagueRootSrc).toContain("'premonition_dismiss'");
    expect(playerDetailModalSrc).toContain('adaptationMatchesRemaining');

    // Release docs & What's New 5-update rolling cap
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES.some((e) => e.version === 'v11.7.0')).toBe(true);
    expect(WHATS_NEW_TAB_COUNT).toBe(WHATS_NEW_MAX_UPDATES);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
