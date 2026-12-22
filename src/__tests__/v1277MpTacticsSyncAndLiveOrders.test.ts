import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import fastSimModalSrc from '../components/league/FastSimModal.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import mpOpeningOrdersRowSrc from '../components/multiplayer/MpOpeningOrdersRow.tsx?raw';
import mpAutoReadyCountdownSrc from '../components/multiplayer/league/MpAutoReadyCountdown.tsx?raw';
import mpLeagueDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import mpLeagueH2HViewSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import mpLeagueRootSrc from '../components/multiplayer/league/MpLeagueRoot.tsx?raw';
import mpLeagueSquadEditorSrc from '../components/multiplayer/league/MpLeagueSquadEditor.tsx?raw';
import useMpLeagueHostSrc from '../components/multiplayer/league/useMpLeagueHost.ts?raw';
import useMpLiveSyncLagSrc from '../components/multiplayer/useMpLiveSyncLag.ts?raw';
import saveRecoverySrc from '../store/saveRecovery.ts?raw';
import multiplayerArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import storyModeHubSrc from '../components/story/StoryModeHub.tsx?raw';
import twoTapConfirmButtonSrc from '../components/common/TwoTapConfirmButton.tsx?raw';
import liveRoleQuickPanelSrc from '../components/tactics/LiveRoleQuickPanel.tsx?raw';
import { PRESS_CONFERENCE_EVENTS } from '../data/managerEventsPress';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { createMatchRng } from '../engine/matchSeed';
import {
  collectTakenIds,
  draftRoundOf,
  rebuildSquadFromPicks,
  rollCandidates,
  roundSpinnerId,
  snakePickerId,
  spinSharedRoll,
  totalSnakePicks,
  buildAutoPick,
} from '../engine/mpLeagueDraft';
import { mpHumanClubId } from '../engine/mpLeagueEngine';
import { isMpH2HBigKnockout, kickoffMpH2H, playMpH2HLiveOrder, secondHalfMpH2H } from '../engine/mpLeagueH2H';
import type { MpH2HSideInput } from '../engine/mpLeagueH2H';
import {
  isMpBigMatch,
  isMpInjuryAlertBlocking,
  isMpLosingStreak,
  MP_UCL_LEG2_AUTO_READY_SECONDS,
  resolveMpUclKoPrepMode,
} from '../engine/mpLeaguePopupPolicy';
import {
  applyPlayerTacticsEdit,
  describeTouchlineChange,
  isMpLiveOrderHandled,
  markMpLiveOrderConsumed,
  MP_LIVE_ORDER_LAST_MINUTE,
  mpLiveHalfOf,
  mpLiveOrderKey,
  nextMpLiveOrderSeq,
  playerTacticsSignature,
  readMpLiveOrderOutcome,
  readPendingMpLiveOrder,
  resolveMpLiveOrderMinute,
  sanitizeMpPlayerTactics,
  sanitizeMpTeamStyle,
} from '../engine/mpTacticsSync';
import { createInitialState, gameReducer, loadSavedStoryGameState } from '../store/GameContext';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { RELEASE_LATEST } from './releaseWindow';
import { STORY_ACTIVE_SAVE_KEY } from '../engine/storyModeEngine';
import type { InjuryAlertItem } from '../types/condition';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState } from '../types/game';
import type { LiveTouchlineDirectives } from '../types/league';
import type {
  MpH2HSpec,
  MpLeagueFlow,
  MpLeagueHuman,
  MpLeaguePickRow,
  MpLiteMatch,
  MpSquadInput,
  MpUclLive,
} from '../types/mpLeague';
import type { MpMatchState, MpTacticSubmission } from '../types/multiplayer';
import type { Player } from '../types/player';
import type { PlayerTacticsConfig } from '../types/tactics';
import { createDefaultPlayerTacticsConfig } from '../types/tactics';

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

function makeHumans(count: number): MpLeagueHuman[] {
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
    managerTraitId: 'big_game_hunter',
  }));
}

function runAutoDraft(humans: MpLeagueHuman[], rng: () => number): Record<string, MpSquadInput> {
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
      room_id: 'room-v1277',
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

const humans = makeHumans(2);
const squads = runAutoDraft(humans, mulberry32(127701));
const homeId = humans[0].clubId;
const awayId = humans[1].clubId;
const homeSquad = squads[homeId];
const awaySquad = squads[awayId];

const leagueSpec: MpH2HSpec = {
  key: 'league:r3',
  ctx: 'league',
  label: '리그 3R',
  homeClubId: homeId,
  awayClubId: awayId,
  knockout: false,
  round: 3,
  speed: 2,
};

function roleConfig(playerId: string): PlayerTacticsConfig {
  return {
    ...createDefaultPlayerTacticsConfig(),
    individualRoles: [{ playerId, roleId: 'box_to_box' }],
  };
}

function side(
  human: MpLeagueHuman,
  squad: MpSquadInput,
  extra?: Partial<MpH2HSideInput>,
): MpH2HSideInput {
  return {
    human,
    formation: squad.formation,
    tactic: squad.tactic,
    starters: squad.starters,
    bench: squad.bench,
    teamMorale: 0,
    ...extra,
  };
}

const ALL_OUT: LiveTouchlineDirectives = { tempo: 'all_out', manMark: null, focus: null };
const PARK: LiveTouchlineDirectives = { tempo: 'park', manMark: null, focus: null };

describe('v12.77 multiplayer tactics sync — roles, team style and live orders', () => {
  it('1) roles and team style that travel over the network are cleaned against the squad', () => {
    const starterId = homeSquad.starters[5].id;
    expect(sanitizeMpPlayerTactics(null, homeSquad.starters, homeSquad.bench)).toBeNull();
    expect(sanitizeMpPlayerTactics('garbage', homeSquad.starters, homeSquad.bench)).toBeNull();
    expect(
      sanitizeMpPlayerTactics(createDefaultPlayerTacticsConfig(), homeSquad.starters, homeSquad.bench),
    ).toBeNull();
    const kept = sanitizeMpPlayerTactics(roleConfig(starterId), homeSquad.starters, homeSquad.bench);
    expect(kept?.individualRoles).toEqual([{ playerId: starterId, roleId: 'box_to_box' }]);
    // A role for a player who is not in this squad is dropped (an old or forged row)
    expect(
      sanitizeMpPlayerTactics(roleConfig('not-in-squad'), homeSquad.starters, homeSquad.bench),
    ).toBeNull();

    expect(sanitizeMpTeamStyle(undefined)).toBeNull();
    expect(sanitizeMpTeamStyle({ passing: 0 })).toBeNull();
    expect(sanitizeMpTeamStyle({ passing: 99, width: -1.2, bogus: 3 })).toEqual({ passing: 4, width: -1 });

    // Same caps as single player: a fourth role is refused
    let cfg: PlayerTacticsConfig | null = null;
    for (const p of homeSquad.starters.slice(1, 5)) {
      cfg = applyPlayerTacticsEdit(cfg, { kind: 'role', playerId: p.id, roleId: 'box_to_box' }, homeSquad.starters, homeSquad.bench);
    }
    expect(cfg?.individualRoles).toHaveLength(3);
    // Role order never changes the signature (no spurious "역할 변경" orders)
    const a = roleConfig(starterId);
    const b: PlayerTacticsConfig = {
      ...a,
      individualRoles: [
        { playerId: homeSquad.starters[6].id, roleId: 'mezzala' },
        ...a.individualRoles,
      ],
    };
    const c: PlayerTacticsConfig = { ...b, individualRoles: [...b.individualRoles].reverse() };
    expect(playerTacticsSignature(b)).toBe(playerTacticsSignature(c));
  });

  it('2) a live order plays a few minutes ahead and is refused once a half is nearly over', () => {
    expect(resolveMpLiveOrderMinute({ half: 1, requestedMinute: 10 })).toBe(14);
    expect(resolveMpLiveOrderMinute({ half: 1, requestedMinute: 10, observedMinute: 21.6 })).toBe(25);
    expect(resolveMpLiveOrderMinute({ half: 1, requestedMinute: 38 })).toBe(MP_LIVE_ORDER_LAST_MINUTE[1]);
    expect(resolveMpLiveOrderMinute({ half: 1, requestedMinute: 39 })).toBeNull();
    // A second-half order never lands in the first half (a stale minute reads as 46')
    expect(resolveMpLiveOrderMinute({ half: 2, requestedMinute: 10 })).toBe(50);
    expect(resolveMpLiveOrderMinute({ half: 2, requestedMinute: 83 })).toBe(MP_LIVE_ORDER_LAST_MINUTE[2]);
    expect(resolveMpLiveOrderMinute({ half: 2, requestedMinute: 84 })).toBeNull();
    expect(resolveMpLiveOrderMinute({ half: 2, requestedMinute: Number.NaN })).toBe(50);

    expect(mpLiveHalfOf('first_half')).toBe(1);
    expect(mpLiveHalfOf('second_half')).toBe(2);
    // Extra time and locker rooms take their orders at the next break
    expect(mpLiveHalfOf('extra_time')).toBeNull();
    expect(mpLiveHalfOf('halftime')).toBeNull();
  });

  it('3) the order chip names the change in the manager vocabulary (잠그기 · 총공세 · 마크)', () => {
    const balanced: LiveTouchlineDirectives = { tempo: 'balanced', manMark: null, focus: null };
    expect(describeTouchlineChange(balanced, ALL_OUT)).toBe('총공세');
    expect(describeTouchlineChange(balanced, PARK)).toBe('잠그기');
    expect(describeTouchlineChange(balanced, balanced)).toBe('');
    expect(describeTouchlineChange(balanced, balanced, true)).toBe('역할 변경');
    const mark: LiveTouchlineDirectives = {
      tempo: 'balanced',
      focus: null,
      manMark: {
        markerPlayerId: awaySquad.starters[4].id,
        targetPlayerId: homeSquad.starters[9].id,
        targetPlayerName: homeSquad.starters[9].name,
      } as LiveTouchlineDirectives['manMark'],
    };
    expect(describeTouchlineChange(balanced, mark)).toBe(`${homeSquad.starters[9].name} 마크`);
    expect(describeTouchlineChange(mark, balanced)).toBe('마크 해제');
  });

  it('4) H2H kickoff carries both managers\' orders, roles and style and replays identically for the same seed', () => {
    const homeRoles = roleConfig(homeSquad.starters[7].id);
    const run = () =>
      kickoffMpH2H({
        spec: leagueSpec,
        seasonKey: 's-v1277',
        home: side(humans[0], homeSquad, {
          touchlineDirectives: ALL_OUT,
          playerTactics: homeRoles,
          teamStyle: { tempo: 2 },
        }),
        away: side(humans[1], awaySquad, { touchlineDirectives: PARK }),
        conditions: {},
        rng: createMatchRng('mpl-s-v1277-league:r3:h1'),
      });
    const m1 = run();
    const m2 = run();
    expect(m1.hostTouchlineDirectives?.tempo).toBe('all_out');
    expect(m1.guestTouchlineDirectives?.tempo).toBe('park');
    expect(m1.hostPlayerTactics?.individualRoles).toEqual(homeRoles.individualRoles);
    expect(m1.guestPlayerTactics ?? null).toBeNull();
    expect(m1.hostTeamStyle).toEqual({ tempo: 2 });
    expect(m1.appliedLiveOrderKeys).toEqual([]);
    expect(m1.liveOrderLog).toEqual([]);
    // Deterministic: host and every guest screen compute the very same half
    expect(m2.liveHalftime.firstHalfEvents).toEqual(m1.liveHalftime.firstHalfEvents);
    expect(m2.liveHalftime.homeGoals).toBe(m1.liveHalftime.homeGoals);
    expect(m2.liveHalftime.awayGoals).toBe(m1.liveHalftime.awayGoals);
  });

  it('5) the host plays a mid-half order from its minute on, keeps what both screens already saw, and logs it once', () => {
    const home = side(humans[0], homeSquad);
    const away = side(humans[1], awaySquad);
    const kicked = kickoffMpH2H({
      spec: leagueSpec,
      seasonKey: 's-v1277-live',
      home,
      away,
      conditions: {},
      rng: createMatchRng('v1277-live:h1'),
    });
    const key = mpLiveOrderKey(kicked.matchId, 'host', 1);
    const play = () =>
      playMpH2HLiveOrder({
        spec: leagueSpec,
        match: kicked,
        home,
        away,
        conditions: {},
        side: 'host',
        orderKey: key,
        atMinute: 20,
        directives: ALL_OUT,
        rng: createMatchRng(`${kicked.matchId}:${key}`),
      });
    const played = play();
    expect(played).not.toBeNull();
    if (!played) return;
    expect(played.appliedLiveOrderKeys).toContain(key);
    expect(played.liveOrderLog?.filter((l) => l.key === key)).toHaveLength(1);
    expect(played.liveOrderLog?.[0]?.minute).toBe(20);
    expect(played.hostTouchlineDirectives?.tempo).toBe('all_out');
    const before = (events: MpMatchState['liveHalftime']['firstHalfEvents']) =>
      events.filter((e) => e.minute < 20);
    expect(before(played.liveHalftime.firstHalfEvents)).toEqual(before(kicked.liveHalftime.firstHalfEvents));
    // Deterministic re-simulation
    expect(play()?.liveHalftime.firstHalfEvents).toEqual(played.liveHalftime.firstHalfEvents);
    expect(readMpLiveOrderOutcome(played, key)).toBe('played');
  });

  it('6) orders that cannot be played are consumed once and read as "applied at the next break"', () => {
    const kicked = kickoffMpH2H({
      spec: leagueSpec,
      seasonKey: 's-v1277-consume',
      home: side(humans[0], homeSquad),
      away: side(humans[1], awaySquad),
      conditions: {},
      rng: createMatchRng('v1277-consume:h1'),
    });
    const key = mpLiveOrderKey(kicked.matchId, 'guest', 1);
    expect(readMpLiveOrderOutcome(kicked, key)).toBe('pending');
    const consumed = markMpLiveOrderConsumed(kicked, key);
    expect(readMpLiveOrderOutcome(consumed, key)).toBe('deferred');
    expect(markMpLiveOrderConsumed(consumed, key)).toBe(consumed);

    const sub: MpTacticSubmission = {
      phase: 'live_order',
      barrierKey: key,
      formation: awaySquad.formation,
      tactic: awaySquad.tactic,
      starters: awaySquad.starters,
      bench: awaySquad.bench,
      subPlayerIds: [],
      touchlineDirectives: PARK,
      liveOrder: { half: 1, requestedMinute: 12 },
      submittedAt: new Date().toISOString(),
    };
    expect(readPendingMpLiveOrder(sub, kicked)?.key).toBe(key);
    // Already handled, wrong half or another match: nothing pending
    expect(readPendingMpLiveOrder(sub, consumed)).toBeNull();
    expect(readPendingMpLiveOrder({ ...sub, liveOrder: { half: 2, requestedMinute: 50 } }, kicked)).toBeNull();
    expect(readPendingMpLiveOrder({ ...sub, barrierKey: 'live:other-match:guest:1' }, kicked)).toBeNull();
  });

  it('7) big-game stages: cup semi-final / final and every UCL knockout tie', () => {
    expect(isMpH2HBigKnockout(leagueSpec)).toBe(false);
    expect(isMpH2HBigKnockout({ ...leagueSpec, ctx: 'cup', round: 2, knockout: true })).toBe(false);
    expect(isMpH2HBigKnockout({ ...leagueSpec, ctx: 'cup', round: 3, knockout: true })).toBe(true);
    expect(isMpH2HBigKnockout({ ...leagueSpec, ctx: 'cup', round: 4, knockout: true, isFinal: true })).toBe(true);
    expect(isMpH2HBigKnockout({ ...leagueSpec, ctx: 'ucl_lp' })).toBe(false);
    expect(isMpH2HBigKnockout({ ...leagueSpec, ctx: 'ucl_ko', knockout: false })).toBe(true);
  });
});

describe('v12.77 multi-league popup policy — only the moments that change a match stop the screen', () => {
  it('8) an injury only blocks for a starter out two matches or more', () => {
    const alert = (isStarter: boolean, matchesRemaining: number): InjuryAlertItem =>
      ({
        playerId: 'x',
        playerName: 'x',
        isStarter,
        injury: { matchesRemaining },
      }) as unknown as InjuryAlertItem;
    expect(isMpInjuryAlertBlocking(undefined)).toBe(false);
    expect(isMpInjuryAlertBlocking([alert(true, 1)])).toBe(false);
    expect(isMpInjuryAlertBlocking([alert(false, 4)])).toBe(false);
    expect(isMpInjuryAlertBlocking([alert(false, 4), alert(true, 2)])).toBe(true);
  });

  it('9) UCL knockout prep: friend ties, second legs and the eliminated never get the blocking room', () => {
    const four = makeHumans(4);
    const ucl = {
      stage: 'qf',
      ties: {
        qf: [
          { teamAId: four[0].clubId, teamBId: four[1].clubId, winnerId: null },
          { teamAId: four[2].clubId, teamBId: 'ai-bayern', winnerId: null },
        ],
      },
    } as unknown as MpUclLive;
    const flow = (key: string, extra?: Partial<Extract<MpLeagueFlow, { kind: 'consent' }>>) =>
      ({ kind: 'consent', key, label: '8강', requiredClubIds: four.slice(0, 3).map((h) => h.clubId), ...extra }) as MpLeagueFlow;
    const mode = (f: MpLeagueFlow, me: number) =>
      resolveMpUclKoPrepMode({ flow: f, ucl, humans: four, myClubId: four[me].clubId });

    expect(mode(flow('ucl-consent-qf-leg1'), 0)).toBe('friend_tie');
    expect(mode(flow('ucl-consent-qf-leg1'), 2)).toBe('blocking');
    expect(mode(flow('ucl-consent-qf-leg2'), 2)).toBe('auto_leg2');
    expect(mode(flow('ucl-consent-qf-leg1'), 3)).toBe('spectate');
    expect(mode(flow('ucl-consent-qf-leg1', { allEliminated: true }), 2)).toBe('spectate');
    expect(mode({ kind: 'auto' }, 2)).toBeNull();
    expect(MP_UCL_LEG2_AUTO_READY_SECONDS).toBeGreaterThanOrEqual(5);
  });

  it('10) losing streak and big match chips', () => {
    const m = (hg: number, ag: number, etWinnerId?: string): MpLiteMatch =>
      ({ homeTeamId: homeId, awayTeamId: awayId, homeGoals: hg, awayGoals: ag, etWinnerId }) as MpLiteMatch;
    expect(isMpLosingStreak([m(0, 1), m(1, 2)], homeId)).toBe(false);
    expect(isMpLosingStreak([m(0, 1), m(1, 2), m(2, 3)], homeId)).toBe(true);
    expect(isMpLosingStreak([m(0, 1), m(1, 1, awayId), m(2, 3)], homeId)).toBe(true);
    expect(isMpLosingStreak([m(0, 1), m(1, 1), m(2, 3)], homeId)).toBe(false);
    expect(isMpLosingStreak([m(3, 0), m(0, 1), m(1, 2), m(2, 3)], homeId)).toBe(true);

    const standings = ['a', 'b', 'c', 'd', 'e'];
    expect(isMpBigMatch({ nextOpponentId: awayId, humanClubIds: [homeId, awayId], standingsTeamIds: standings })).toBe(true);
    expect(isMpBigMatch({ nextOpponentId: 'd', humanClubIds: [homeId], standingsTeamIds: standings })).toBe(true);
    expect(isMpBigMatch({ nextOpponentId: 'e', humanClubIds: [homeId], standingsTeamIds: standings })).toBe(false);
    expect(isMpBigMatch({ nextOpponentId: null, humanClubIds: [homeId], standingsTeamIds: standings })).toBe(false);
  });
});

describe('v12.77 wiring, story fixes and guardrails', () => {
  it('11) roles and team style ride every multi-league path (editor → action → host → all sims)', () => {
    expect(mpLeagueSquadEditorSrc).toContain('PlayerTacticsPanel');
    expect(mpLeagueSquadEditorSrc).toContain('TeamStylePanel');
    expect(mpLeagueRootSrc).toContain('playerTactics');
    expect(useMpLeagueHostSrc).toContain("'playerTactics' in action.payload");
    expect(useMpLeagueHostSrc).toContain('playMpH2HLiveOrder');
    expect(useMpLeagueHostSrc).toContain('readPendingMpLiveOrder');
    expect(mpLeagueH2HViewSrc).toContain("phase: 'live_order'");
    expect(mpLeagueH2HViewSrc).toContain('MpOpeningOrdersRow');
    expect(mpLeagueH2HViewSrc).toContain('topBarAction');
    // The friend-match skip button lives in the broadcast bar, never floating over the pitch
    expect(mpLeagueH2HViewSrc).not.toContain('fixed bottom-3 right-3');
    expect(liveMatchBroadcastSrc).toContain('override?.topBarAction');
    expect(multiplayerArenaSrc).toContain('touchlineLockerOnly: false');
    expect(multiplayerArenaSrc).toContain('MP_ABSENT_BREAK_GRACE_MS');
  });

  it('12) the 1 Hz lock countdown ticks in its own small component, not the whole dashboard', () => {
    expect(mpLeagueDashboardSrc).toContain('MpLockNotesText');
    expect(mpLeagueDashboardSrc).not.toContain('setLockClockMs');
    expect(mpLeagueDashboardSrc).toContain('mpl-key-moment-chips');
    expect(mpLeagueDashboardSrc).toContain('MpAutoReadyCountdown');
    expect(mpLeagueDashboardSrc).toContain('onRetryHostLoad');
  });

  it('13) a second [시즌 시작] tap never restarts a running story season', () => {
    const running = { ...createInitialState(), phase: 'season' } as GameState;
    const after = gameReducer(running, {
      type: 'START_STORY_SEASON',
      payload: { bundle: {} as never },
    });
    expect(after).toBe(running);
  });

  it('14) story: refresh resumes the run, the hub labels it and asks before overwriting it, skips stop at big matches', () => {
    expect(gameContextSrc).toContain("readLastActiveSlot() === 'story'");
    expect(gameContextSrc).toContain("markLastActiveSlot('none')");
    expect(gameContextSrc).toContain("if (state.phase !== 'story_setup') return state;");
    expect(storyModeHubSrc).toContain('readStoryActiveSaveMeta');
    expect(storyModeHubSrc).toContain('한 번 더 눌러 새로 시작');
    expect(fastSimModalSrc).toContain('storyBigMatchStopName');
    expect(fastSimModalSrc).toContain('sessionSnap.startRound');
  });

  it('15) every story scenario has unique scoreboard short names', () => {
    const scenarios = import.meta.glob('../data/story/scenarios/*.json', {
      eager: true,
      import: 'default',
    }) as Record<string, unknown>;
    expect(Object.keys(scenarios).length).toBeGreaterThanOrEqual(7);
    for (const [file, data] of Object.entries(scenarios)) {
      const byShort = new Map<string, Set<string>>();
      const walk = (o: unknown) => {
        if (Array.isArray(o)) {
          o.forEach(walk);
          return;
        }
        if (!o || typeof o !== 'object') return;
        const rec = o as Record<string, unknown>;
        if (typeof rec.shortName === 'string' && typeof rec.id === 'string') {
          const ids = byShort.get(rec.shortName) ?? new Set<string>();
          ids.add(rec.id);
          byShort.set(rec.shortName, ids);
        }
        Object.values(rec).forEach(walk);
      };
      walk(data);
      for (const [short, ids] of byShort) {
        expect(ids.size, `${file}: ${short} → ${[...ids].join(', ')}`).toBe(1);
      }
    }
  });

  it('16) no glow, blur or zoom in the new screens, and no "AI · 봇 · 컴퓨터" in visible text', () => {
    for (const src of [
      mpOpeningOrdersRowSrc,
      mpAutoReadyCountdownSrc,
      twoTapConfirmButtonSrc,
      liveRoleQuickPanelSrc,
    ]) {
      expect(src).not.toMatch(/backdrop-blur|zoom:|shadow-\[0_0/);
      expect(src).not.toMatch(/[>'"`][^<'"`]*(\bAI\b|봇|컴퓨터)/);
    }
    const pressText = JSON.stringify(PRESS_CONFERENCE_EVENTS);
    expect(pressText).not.toContain('컴퓨터');
    expect(pressText).toContain('도박사 배당률');
  });

  it('17) version docs move to v12.77.0 with the 5-update window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.77.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
  });
});

describe('v12.77 re-audit — what the second review found', () => {
  const secondHalfOf = (guestTrait: MpLeagueHuman['managerTraitId'], seasonKey: string) => {
    const guestHuman: MpLeagueHuman = { ...humans[1], managerTraitId: guestTrait };
    const home = side(humans[0], homeSquad);
    const away = side(guestHuman, awaySquad);
    const kicked = kickoffMpH2H({
      spec: leagueSpec,
      seasonKey,
      home,
      away,
      conditions: {},
      rng: createMatchRng(`${seasonKey}:h1`),
    });
    const second = secondHalfMpH2H({
      spec: leagueSpec,
      match: kicked,
      home,
      away,
      conditions: {},
      rng: createMatchRng(`${seasonKey}:h2`),
    });
    return { home, away, second };
  };

  it('18) a host order in the 2nd half never hands the guest a half-time bonus he did not earn', () => {
    const { home, away, second } = secondHalfOf('halftime_wizard', 's-v1277-ht');
    expect(second.phase).toBe('second_half');
    // The guest changed nothing at half-time
    expect(second.guestHalftimeAdjusted ?? false).toBe(false);
    const key = mpLiveOrderKey(second.matchId, 'host', 1);
    const playWith = (match: MpMatchState) =>
      playMpH2HLiveOrder({
        spec: leagueSpec,
        match,
        home,
        away,
        conditions: {},
        side: 'host',
        orderKey: key,
        atMinute: 60,
        directives: ALL_OUT,
        rng: createMatchRng(`${match.matchId}:${key}`),
      });
    const honest = playWith(second);
    const ifAdjusted = playWith({ ...second, guestHalftimeAdjusted: true });
    expect(honest).not.toBeNull();
    expect(ifAdjusted).not.toBeNull();
    if (!honest || !ifAdjusted) return;
    // The guest's own half-time state is what the rest of the half is played with
    expect(honest.finalResult?.awayXg).not.toBe(ifAdjusted.finalResult?.awayXg);
    // Events up to the order minute stay as both screens showed them
    const upTo = (m: MpMatchState) =>
      (m.liveHalftime.fullMatchResult?.events ?? []).filter((e) => e.minute <= 60 && e.type !== 'fulltime');
    expect(upTo(honest)).toEqual(upTo(second));
  });

  it('19) an old order is never played again, however many keys the other side pushed through the window', () => {
    const { second } = secondHalfOf('big_game_hunter', 's-v1277-window');
    const guestKey = mpLiveOrderKey(second.matchId, 'guest', 5);
    let m = markMpLiveOrderConsumed(second, guestKey);
    for (let i = 0; i < 60; i += 1) {
      m = markMpLiveOrderConsumed(m, mpLiveOrderKey(second.matchId, 'host', 100 + i));
    }
    expect(m.appliedLiveOrderKeys).not.toContain(guestKey);
    expect(isMpLiveOrderHandled(m, guestKey)).toBe(true);
    expect(readMpLiveOrderOutcome(m, guestKey)).toBe('deferred');
    const sub: MpTacticSubmission = {
      phase: 'live_order',
      barrierKey: guestKey,
      formation: awaySquad.formation,
      tactic: awaySquad.tactic,
      starters: awaySquad.starters,
      bench: awaySquad.bench,
      subPlayerIds: [],
      touchlineDirectives: PARK,
      liveOrder: { half: 2, requestedMinute: 55 },
      submittedAt: new Date().toISOString(),
    };
    expect(readPendingMpLiveOrder(sub, m)).toBeNull();
    // A side's next order always sorts after every order of that side already handled
    expect(nextMpLiveOrderSeq(m, 'host', 3)).toBe(160);
    expect(nextMpLiveOrderSeq(m, 'guest', 10_000)).toBe(10_000);
    expect(isMpLiveOrderHandled(m, mpLiveOrderKey(second.matchId, 'guest', nextMpLiveOrderSeq(m, 'guest', 1)))).toBe(false);
  });

  it('20) extra time keeps the roles and style changed in its locker (1v1 as in the league)', () => {
    // Every barrier that starts a period reads roles / style from its submissions: kickoff, 2nd half, ET1, ET2
    expect(multiplayerArenaSrc.match(/const hostPlayerTactics = resolveBarrierPlayerTactics\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(multiplayerArenaSrc.match(/const guestTeamStyle = resolveBarrierTeamStyle\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(multiplayerArenaSrc).not.toContain('sanitizeMpPlayerTactics(matchState.hostPlayerTactics, hSub.starters, hSub.bench)');
  });

  it('21) the 90\' call waits for an order still being played, and a closed or reloaded screen cannot hang a match', () => {
    expect(liveMatchBroadcastSrc).toContain('holdFullTimeDecision');
    expect(liveMatchBroadcastSrc).toContain('MP_FULL_TIME_HOLD_MAX_MS');
    expect(multiplayerArenaSrc).toContain('holdFullTimeDecision: liveOrderInFlight');
    expect(mpLeagueH2HViewSrc).toContain('holdFullTimeDecision: liveOrderInFlight');
    // A guest screen that already closed the match answers no break: the host locks its plan
    expect(multiplayerArenaSrc).toContain('MP_CLOSED_GUEST_BREAK_GRACE_MS');
    // A guest still in a locker when the match is over leaves it
    expect(multiplayerArenaSrc).toContain("prev === 'halftime' || prev === 'extra_time_break' || prev === 'extra_time_ht' ? null : prev");
    // The rematch waits for the guest's ack (sent again if lost), at most a fixed time
    expect(multiplayerArenaSrc).toContain('MP_REMATCH_ACK_WAIT_MS');
    expect(multiplayerArenaSrc).toContain('startReportSave({ roomId: room.id, matchId: matchState.matchId, playerId, ack: ackSub, finished })');
  });

  it('22) orders are timed by the slower-looking screen: background time pushes them later, a reload keeps them for the break', () => {
    expect(useMpLiveSyncLagSrc).toContain('visibilitychange');
    expect(useMpLiveSyncLagSrc).toContain('MP_SYNC_MIN_MS_PER_MINUTE');
    for (const src of [multiplayerArenaSrc, mpLeagueH2HViewSrc]) {
      expect(src).toContain('useMpLiveSyncLag');
      expect(src).toContain('requestedMinute: minute + (syncLag ?? 0)');
      expect(src).toContain('MP_LIVE_ORDER_MAX_PER_SIDE');
      expect(src).toContain('nextMpLiveOrderSeq');
    }
  });

  it('23) multi-league: leg-2 auto-ready pauses in the squad editor, and a reloaded lock still becomes the saved squad', () => {
    expect(mpLeagueDashboardSrc).toContain('paused={editorOpen || squadSaving}');
    expect(mpLeagueRootSrc).toContain('squadSaving={savingSquad}');
    expect(mpLeagueRootSrc).toContain('mpH2HPreMatchKey');
    expect(mpLeagueRootSrc).toContain('isSameMpLineup');
    // A reload into a finished 1v1 replays it with the lineup that played
    expect(multiplayerArenaSrc).toContain("matchState && (isMatchLiveNow || matchState.phase === 'finished')");
    // The resume marker follows the tab that saved last
    expect(saveRecoverySrc).toContain("addEventListener('storage'");
  });
});

describe('v12.77 story reload keeps the scenario sheets', () => {
  it('24) a story run reloaded from its slot has the same sub-attributes as when it started (03-04 Cole · Vieira · Bergkamp)', async () => {
    const bundle = await loadStoryScenarioBundle('0304_arsenal');
    const setup = gameReducer({} as GameState, { type: 'ENTER_STORY_SETUP', payload: { bundle } });
    const started = gameReducer(setup, { type: 'START_STORY_SEASON', payload: { bundle } });
    const sheets = (state: GameState) =>
      Object.fromEntries(
        [...state.starters, ...state.bench]
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => [p.id, { ovr: p.ovr, attrs: getPlayerAttributes(p) }]),
      );
    const before = sheets(started);
    expect(Object.keys(before)).toContain('s0304_ars_0304_cole_a');

    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      },
    });
    try {
      store.set(STORY_ACTIVE_SAVE_KEY, JSON.stringify(started));
      const loaded = loadSavedStoryGameState();
      expect(loaded).not.toBeNull();
      expect(sheets(loaded!)).toEqual(before);
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
    // Career saves keep the v12.48 repair
    expect(gameContextSrc).toContain('const repairSheet = parsed.storyMode');
  });
});
