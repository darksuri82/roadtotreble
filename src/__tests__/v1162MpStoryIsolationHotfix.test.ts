import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import mpLeagueDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import mpLeagueDraftBoardSrc from '../components/multiplayer/league/MpLeagueDraftBoard.tsx?raw';
import mpLeagueFinalBoardSrc from '../components/multiplayer/league/MpLeagueFinalBoard.tsx?raw';
import mpLeagueH2HViewSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import mpLeagueRootSrc from '../components/multiplayer/league/MpLeagueRoot.tsx?raw';
import mpLeagueSeasonSummarySrc from '../components/multiplayer/league/MpLeagueSeasonSummary.tsx?raw';
import mpLeagueSquadEditorSrc from '../components/multiplayer/league/MpLeagueSquadEditor.tsx?raw';
import mpLeagueTransferModalSrc from '../components/multiplayer/league/MpLeagueTransferModal.tsx?raw';
import mpUclPreviewSrc from '../components/multiplayer/league/MpUclMatchPreviewModal.tsx?raw';
import useMpLeagueHostSrc from '../components/multiplayer/league/useMpLeagueHost.ts?raw';
import multiplayerArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import multiplayerBlindDraftSrc from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import { resolveMpPostMatchPenScores } from '../components/multiplayer/MpPostMatchManagerPopup';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  getStoryScenarioMeta,
  loadStoryScenarioBundle,
  STORY_SCENARIOS,
} from '../data/story/storyRegistry';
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
  createMpLeagueSeason,
  grantMpLeagueConsent,
  mpHumanClubId,
} from '../engine/mpLeagueEngine';
import mpLeagueEngineSrc from '../engine/mpLeagueEngine.ts?raw';
import { buildMpH2HClubs, resolveMpH2HFullInstant } from '../engine/mpLeagueH2H';
import type { MpH2HSideInput } from '../engine/mpLeagueH2H';
import { hydrateStoryScenarioBundle } from '../engine/storyModeEngine';
import { createUclTournamentState } from '../engine/uclEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
} from '../store/GameContext';
import gameContextSrc from '../store/GameContext.tsx?raw';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { ManagerTraitId } from '../types/game';
import type { MatchResult } from '../types/league';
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
    const pick = buildAutoPick({
      formation: '4-3-3',
      starters: board.starters,
      bench: board.bench,
      takenIds: collectTakenIds(picks),
      allowedLeagueIds: [...pool],
      shownCandidates: rollCandidates(roll, collectTakenIds(picks)),
      rng,
    });
    if (!pick) throw new Error(`auto-pick failed at ${pickNo}`);
    picks.push({
      room_id: 'room',
      draft_generation: 1,
      pick_no: pickNo,
      player_ref: pick.player.id,
      picker_id: pickerId,
      player_json: pick,
    });
  }
  const squads: Record<string, MpSquadInput> = {};
  for (const h of humans) {
    const board = rebuildSquadFromPicks(picks, h.playerId);
    squads[h.clubId] = {
      managerTraitId: h.managerTraitId,
      formation: '4-3-3',
      tactic: 'balanced',
      starters: board.starters.filter((p): p is Player => p !== null),
      bench: board.bench.filter((p): p is Player => p !== null),
    };
  }
  return squads;
}

describe('v11.6.2 Phase 1 — Multiplayer & Story Mode Isolation Hotfix', () => {
  it('1) resolves 1v1 Arena penalty scores without inverting the guest side (seat 0 host vs seat 1 guest)', () => {
    const mockHostHome = {
      homeTeamId: 'mp-host',
      awayTeamId: 'mp-guest',
      extraTime: {
        penalties: {
          homePenGoals: 5,
          awayPenGoals: 3,
          kicks: [],
          winner: 'home' as const,
        },
      },
    } as unknown as MatchResult;

    // Host (isHost: true, seat: 0) sees 5 - 3
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        isHost: true,
        mySeat: 0,
        oppSeat: 1,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });

    // Guest (isHost: false, seat: 1) MUST see 3 - 5 (previously inverted to 5 - 3!)
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        isHost: false,
        mySeat: 1,
        oppSeat: 0,
      }),
    ).toEqual({ myPenScore: 3, oppPenScore: 5 });

    // Swapped homeTeamId ('mp-guest' is home)
    const mockGuestHome = {
      ...mockHostHome,
      homeTeamId: 'mp-guest',
      awayTeamId: 'mp-host',
    } as unknown as MatchResult;
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockGuestHome,
        isHost: false,
        mySeat: 1,
        oppSeat: 0,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });

    // Legacy seat fallback (no isHost passed, seat 1 host vs seat 2 guest)
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        mySeat: 1,
        oppSeat: 2,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        mySeat: 2,
        oppSeat: 1,
      }),
    ).toEqual({ myPenScore: 3, oppPenScore: 5 });
  });

  it('2) triggers symmetric automatic substitutions for away super_sub in instant H2H and applies staffCoach/FFP in buildMpH2HClubs', () => {
    const rng = mulberry32(116201);
    const humans = makeHumans(2, ['big_game_hunter', 'super_sub']);
    const squads = runAutoDraft(humans, rng);
    const homeHuman = humans[0];
    const awayHuman = humans[1];
    const homeSq = squads[homeHuman.clubId];
    const awaySq = squads[awayHuman.clubId];

    const spec: MpH2HSpec = {
      key: 'lg-r1-0-1',
      ctx: 'league',
      round: 1,
      homeClubId: homeHuman.clubId,
      awayClubId: awayHuman.clubId,
      label: '리그 1R',
      knockout: false,
      speed: 2,
    };

    const homeSide: MpH2HSideInput = {
      human: homeHuman,
      formation: homeSq.formation,
      tactic: homeSq.tactic,
      starters: homeSq.starters,
      bench: homeSq.bench,
      teamMorale: 50,
      staffCoachId: 'sys_tactical_mastery',
      ffpChemPenalty: 0,
    };
    const awaySide: MpH2HSideInput = {
      human: awayHuman,
      formation: awaySq.formation,
      tactic: awaySq.tactic,
      starters: awaySq.starters,
      bench: awaySq.bench,
      teamMorale: 50,
      staffCoachId: null,
      ffpChemPenalty: -14,
    };

    const finished = resolveMpH2HFullInstant({
      spec,
      seasonKey: 'test-s1',
      home: homeSide,
      away: awaySide,
      conditions: {},
      rng: mulberry32(116202),
    });

    expect(finished.phase).toBe('finished');
    expect(finished.finalResult).not.toBeNull();
    const awaySubEvents = (finished.finalResult?.events ?? []).filter(
      (ev) => ev.type === 'sub' && ev.teamId === awayHuman.clubId && ev.minute > 46,
    );
    expect(awaySubEvents.length).toBeGreaterThan(0);

    // buildMpH2HClubs reflects staffCoach & FFP chemistry penalty when byClub is passed
    const clubsNoByClub = buildMpH2HClubs(humans, finished);
    const clubsWithByClub = buildMpH2HClubs(humans, finished, {
      [homeHuman.clubId]: {
        staffCoach: { hiredCoachId: 'line_attack' },
        budget: { chemPenalty: 0 },
      },
      [awayHuman.clubId]: {
        staffCoach: { hiredCoachId: 'sys_locker_room' },
        budget: { chemPenalty: 0 },
      },
    });
    const clubsWithAwayFfp = buildMpH2HClubs(humans, finished, {
      [homeHuman.clubId]: {
        staffCoach: { hiredCoachId: 'line_attack' },
        budget: { chemPenalty: 0 },
      },
      [awayHuman.clubId]: {
        staffCoach: { hiredCoachId: 'sys_locker_room' },
        budget: { chemPenalty: -14 },
      },
    });
    expect(clubsWithByClub[homeHuman.clubId].att).toBeGreaterThan(
      clubsNoByClub[homeHuman.clubId].att,
    );
    const sumRating = (c: { att: number; mid: number; def: number }) =>
      c.att + c.mid + c.def;
    expect(sumRating(clubsWithAwayFfp[awayHuman.clubId])).toBeLessThanOrEqual(
      sumRating(clubsWithByClub[awayHuman.clubId]),
    );

    // 4P 1st-meeting auto H2H path in mpLeagueEngine hydrates awakenings and passes staffCoach/ffp/tacticalHistory
    expect(mpLeagueEngineSrc).toContain('hydrateMpSquadWithAwakenings');
    expect(mpLeagueEngineSrc).toContain('staffCoachId: homeHs?.staffCoach?.hiredCoachId ?? null');
    expect(mpLeagueEngineSrc).toContain('ffpChemPenalty: homeHs?.budget?.chemPenalty ?? 0');
  });

  it('3) excludes ALL human clubs full 16-man squads (including non-UCL humans and UCL bench) during grantMpLeagueConsent(allEliminated)', () => {
    const rng = mulberry32(116203);
    const humans = makeHumans(2);
    const squads = runAutoDraft(humans, rng);
    const hostState = createMpLeagueSeason({
      roomId: 'room-1162',
      seasonKey: 's1',
      settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: true }),
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      humans,
      squads,
      rng,
    });

    // Put only human 0 into UCL (human 1 missed UCL); then simulate allEliminated consent
    const uclHumanIds = [humans[0].clubId];
    const allHumanPlayerIds = new Set<string>();
    for (const sq of Object.values(hostState.squads)) {
      for (const p of sq.starters) allHumanPlayerIds.add(p.id);
      for (const p of sq.bench) allHumanPlayerIds.add(p.id);
    }

    const human0Club = hostState.clubs.find((c) => c.id === humans[0].clubId);
    expect(human0Club).toBeDefined();

    const createdUcl = createUclTournamentState({
      userLeagueId: 'epl',
      userClub: human0Club!,
      userSquad: [
        ...hostState.squads[humans[0].clubId].starters,
        ...hostState.squads[humans[0].clubId].bench,
      ],
      userLeagueClubs: hostState.clubs,
      userLeagueStandings: hostState.standings,
      userAiRosters: hostState.aiRosters,
      otherLeagues: hostState.otherLeagues,
      excludeIds: new Set<string>([...hostState.departedIds, ...allHumanPlayerIds]),
      ownedIds: allHumanPlayerIds,
      humanClubIds: new Set(uclHumanIds),
      rng,
    });

    const eliminatedState: MpLeagueHostState = {
      ...hostState,
      stage: 'ucl',
      ucl: createdUcl.ucl,
      uclPlayerStats: createdUcl.uclPlayerStats,
      uclHumanClubIds: uclHumanIds,
      flow: {
        kind: 'consent',
        key: 'ucl-all-eliminated',
        label: 'UCL 전원 탈락 · 잔여 대회 자동 완료',
        allEliminated: true,
      },
    };

    const next = grantMpLeagueConsent(eliminatedState);
    expect(next.ucl).not.toBeNull();
    const humanClubIdSet = new Set(humans.map((h) => h.clubId));
    for (const [clubId, roster] of Object.entries(next.ucl?.aiRosters ?? {})) {
      if (humanClubIdSet.has(clubId)) continue;
      for (const p of roster) {
        expect(allHumanPlayerIds.has(p.id)).toBe(false);
      }
    }
  });

  it('4) keeps FFP Tier-2 embargo transfer modal reachable and isolates all MP PitchBoard/PlayerDetailModal callers from GameContext', () => {
    // FFP Tier-2 embargo UI reachability
    expect(mpLeagueDashboardSrc).toContain('isFfpEmbargoWindow');
    expect(mpLeagueRootSrc).toContain('isFfpEmbargoWindow');
    expect(useMpLeagueHostSrc).toContain('isFfpEmbargoWindow');

    // Every MP PlayerDetailModal caller passes ignoreSeasonCondition
    for (const src of [
      mpLeagueDraftBoardSrc,
      mpLeagueSquadEditorSrc,
      mpLeagueH2HViewSrc,
      mpLeagueFinalBoardSrc,
      mpLeagueSeasonSummarySrc,
      mpLeagueTransferModalSrc,
      mpLeagueDashboardSrc,
      multiplayerBlindDraftSrc,
      multiplayerArenaSrc,
    ]) {
      expect(src).toContain('ignoreSeasonCondition');
    }

    // Every MP PitchBoard / ClubSquadModal / TeamSeasonArchiveTab / MatchDayTacticsRoom caller passes isolateFromGameContext
    for (const src of [
      mpLeagueDraftBoardSrc,
      mpLeagueSquadEditorSrc,
      mpLeagueH2HViewSrc,
      mpLeagueFinalBoardSrc,
      mpLeagueSeasonSummarySrc,
      mpLeagueTransferModalSrc,
      mpUclPreviewSrc,
      mpLeagueDashboardSrc,
      multiplayerBlindDraftSrc,
      multiplayerArenaSrc,
    ]) {
      expect(src).toContain('isolateFromGameContext');
    }

    // LiveMatchBroadcast isolates both PitchBoard & PlayerDetailModal when override is active
    expect(liveMatchBroadcastSrc).toContain('isolateFromGameContext={Boolean(override)}');
    expect(liveMatchBroadcastSrc).toContain('ignoreSeasonCondition={Boolean(override)}');
  });

  it('5) removes anachronistic 2026 formerClubs from all 7 Story Mode scenarios (including Leverkusen duplicate fix)', async () => {
    for (const sc of STORY_SCENARIOS) {
      const bundle = await loadStoryScenarioBundle(sc.id);
      const hydrated = hydrateStoryScenarioBundle(bundle);
      const allPlayers: Player[] = [
        ...hydrated.userStarters,
        ...hydrated.userBench,
        ...hydrated.transferPoolClubs.flatMap((c) => c.roster),
        ...Object.values(hydrated.domesticAiRosters).flat(),
        ...Object.values(hydrated.uclR16Prepared?.aiRosters ?? {}).flat(),
      ];
      expect(allPlayers.length).toBeGreaterThan(200);
      for (const p of allPlayers) {
        expect(p.formerClubs ?? []).toEqual([]);
      }
    }
  });

  it('6) preserves Story Mode explicit attrs and scoutNote on AI rosters across compactGameStateForStorage round-trip and isolates SeasonSummary news tab', async () => {
    const scenarioId = '1516_leicester' as const;
    const bundle = await loadStoryScenarioBundle(scenarioId);
    const meta = getStoryScenarioMeta(scenarioId);
    const setupState = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle },
    });
    const started = gameReducer(setupState, {
      type: 'START_STORY_SEASON',
      payload: { bundle },
    });

    expect(started.storyMode?.scenarioId).toBe(meta.id);
    expect(started.season).not.toBeNull();

    const aiEntries = Object.entries(started.season?.aiRosters ?? {});
    expect(aiEntries.length).toBeGreaterThan(0);
    const [sampleClubId, sampleRoster] = aiEntries[0];
    const samplePlayer = sampleRoster[0];
    expect(samplePlayer.attrs).toBeDefined();

    // Compact for storage and round-trip via JSON (simulating localStorage persistence)
    const compacted = compactGameStateForStorage(started);
    const roundTripped = JSON.parse(JSON.stringify(compacted)) as typeof started;
    const reloadedPlayer = roundTripped.season?.aiRosters[sampleClubId]?.find(
      (p) => p.id === samplePlayer.id,
    );
    expect(reloadedPlayer).toBeDefined();
    expect(reloadedPlayer?.attrs).toEqual(samplePlayer.attrs);
    expect(reloadedPlayer?.scoutNote).toBe(samplePlayer.scoutNote);

    // SeasonSummary skips news generation & hides news tab in Story Mode
    expect(seasonSummarySrc).toContain('if (!season || state.storyMode) return undefined;');
    expect(seasonSummarySrc).toContain('...(!isStoryMode');
    expect(seasonSummarySrc).toContain("!isStoryMode && mainTab === 'news'");
    // GameContext checks both story_ and story- runId prefixes for commercial event isolation
    expect(gameContextSrc).toContain(
      "season.runId?.startsWith('story_') || season.runId?.startsWith('story-')",
    );
  });

  it('7) keeps v11.6.2 release history preserved and 5-update rolling cap synchronized across patchNotes and WhatsNewModal', () => {
    expect(PATCH_NOTES.some((p) => p.version === 'v11.6.2')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
