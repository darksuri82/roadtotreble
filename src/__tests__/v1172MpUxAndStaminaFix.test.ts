import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import mpArenaSource from '../components/multiplayer/MultiplayerArena.tsx?raw';
import mpBlindDraftSource from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import preKickoffRevealSource from '../components/multiplayer/PreKickoffRevealModal.tsx?raw';
import mpLeagueDraftBoardSource from '../components/multiplayer/league/MpLeagueDraftBoard.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  simulateFirstHalf,
  simulateSecondHalf,
} from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import { buildQuickLineupOverrides } from '../engine/mpLeagueDraft';
import {
  appendTacticSegment,
  captureLineupStaminaSnapshot,
  computePlayerStaminaPct,
  getPlayerStaminaStat,
  sanitizeTouchlineDirectives,
} from '../engine/staminaEngine';
import {
  createOptimisticSettingsSync,
  MP_GUEST_TEAM_ID,
  MP_HOST_TEAM_ID,
} from '../services/multiplayerService';
import type { FormationId, ManagerTraitId } from '../types/game';
import type {
  Club,
  Fixture,
  LiveTouchlineDirectives,
  TacticId,
} from '../types/league';
import type { MpRoomSettings } from '../types/multiplayer';
import type { Player } from '../types/player';

function buildDistinctSquads(): {
  hostStarters: Player[];
  hostBench: Player[];
  guestStarters: Player[];
  guestBench: Player[];
} {
  const gks = ALL_PLAYERS.filter((p) => p.position === 'GK');
  const dfs = ALL_PLAYERS.filter((p) => p.position === 'DF');
  const mfs = ALL_PLAYERS.filter((p) => p.position === 'MF');
  const fws = ALL_PLAYERS.filter((p) => p.position === 'FW');

  return {
    hostStarters: [
      gks[0],
      dfs[0],
      dfs[1],
      dfs[2],
      dfs[3],
      mfs[0],
      mfs[1],
      mfs[2],
      fws[0],
      fws[1],
      fws[2],
    ],
    hostBench: [gks[1], dfs[4], mfs[3], mfs[4], fws[3]],
    guestStarters: [
      gks[2],
      dfs[5],
      dfs[6],
      dfs[7],
      dfs[8],
      mfs[5],
      mfs[6],
      mfs[7],
      fws[4],
      fws[5],
      fws[6],
    ],
    guestBench: [gks[3], dfs[9], mfs[8], mfs[9], fws[7]],
  };
}

function makePvpContext(params: {
  id: string;
  name: string;
  formation: FormationId;
  tactic: TacticId;
  traitId: ManagerTraitId;
  starters: Player[];
  bench: Player[];
  touchlineDirectives?: LiveTouchlineDirectives;
}): { club: Club; ctx: UserMatchContext } {
  const chem = calculateChemistry(
    params.formation,
    params.starters,
    params.tactic,
    params.traitId,
  );
  const ratings = calculateTeamRatings(
    params.formation,
    params.starters,
    chem.total,
    params.traitId,
    chem.slotSynergies,
  );
  const club: Club = {
    id: params.id,
    name: params.name,
    shortName: params.name.slice(0, 3).toUpperCase(),
    primaryColor: '#10b981',
    secondaryColor: '#0f172a',
    pattern: 'solid',
    formation: params.formation,
    defaultTactic: params.tactic,
    att: Math.round(ratings.effectiveAtt || 84),
    mid: Math.round(ratings.effectiveMid || 84),
    def: Math.round(ratings.effectiveDef || 84),
    topScorers: [
      params.starters[10].name,
      params.starters[9].name,
      params.starters[8].name,
    ],
    isUser: params.id === MP_HOST_TEAM_ID,
  };
  const ctx: UserMatchContext = {
    userClubId: params.id,
    formation: params.formation,
    tactic: params.tactic,
    starters: params.starters,
    bench: params.bench,
    chemistry: chem.total,
    ratings,
    slotSynergies: chem.slotSynergies,
    managerTraitId: params.traitId,
    halftimeAdjusted: false,
    halftimeSubsMade: 0,
    halftimeSubIds: [],
    liveSubs: [],
    allowAutoSubs: false,
    opponentRank: 1,
    competition: 'ucl',
    touchlineDirectives: params.touchlineDirectives,
  };
  return { club, ctx };
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('v11.7.2 — MP Lobby Speed, 1v1 2x/Touchline/Quick-Lineup & Monotonic Stamina', () => {
  it('1. Optimistic lobby settings sync applies at 0ms, coalesces rapid toggles without stale rollback, and rolls back only on failure', async () => {
    const base: MpRoomSettings = {
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      knockoutRules: true,
    };
    const click1: MpRoomSettings = { ...base, draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga'] };
    const click2: MpRoomSettings = { ...base, draftLeaguePool: ['epl', 'laliga', 'seriea'] };
    const click3: MpRoomSettings = { ...base, draftLeaguePool: ['epl', 'laliga'] };

    const applied: MpRoomSettings[] = [];
    const persisted: MpRoomSettings[] = [];
    const rollbacks: Array<{ settings: MpRoomSettings; err: string }> = [];

    let resolveFirstWrite!: (val: { data: boolean | null; error: string | null }) => void;
    let writeCount = 0;

    const sync = createOptimisticSettingsSync({
      debounceMs: 0,
      persist: (settings) => {
        writeCount += 1;
        persisted.push(settings);
        if (writeCount === 1) {
          return new Promise((resolve) => {
            resolveFirstWrite = resolve;
          });
        }
        return Promise.resolve({ data: true, error: null });
      },
      onOptimisticApply: (settings) => applied.push(settings),
      onRollback: (settings, err) => rollbacks.push({ settings, err }),
    });

    // 1) Click 1 applies synchronously (0ms) before persist resolves
    sync.enqueue(click1, base);
    expect(applied).toHaveLength(1);
    expect(applied[0].draftLeaguePool).toEqual(click1.draftLeaguePool);
    expect(sync.getPendingSettings()?.draftLeaguePool).toEqual(click1.draftLeaguePool);

    // 2) Rapid Click 2 & Click 3 arrive while Write #1 is still in flight
    sync.enqueue(click2, click1);
    sync.enqueue(click3, click2);
    expect(applied).toHaveLength(3);
    expect(applied[2].draftLeaguePool).toEqual(click3.draftLeaguePool);

    // Even if stale Write #1 returns an error, it must NOT roll back Click 3!
    resolveFirstWrite({ data: null, error: 'stale timeout' });
    await sync.flushNow();

    expect(rollbacks).toHaveLength(0);
    // Serialized queue only sent Click 1 and latest Click 3 (Click 2 coalesced!)
    expect(persisted).toHaveLength(2);
    expect(persisted[1].draftLeaguePool).toEqual(click3.draftLeaguePool);
    expect(sync.getPendingSettings()).toBeNull();

    // 3) Failure on the latest write rolls back cleanly to last confirmed (click3)
    const failRollbacks: Array<{ settings: MpRoomSettings; err: string }> = [];
    const failSync = createOptimisticSettingsSync({
      debounceMs: 0,
      persist: async () => ({ data: null, error: '네트워크 오류' }),
      onOptimisticApply: () => {},
      onRollback: (settings, err) => failRollbacks.push({ settings, err }),
    });
    failSync.enqueue(click1, click3);
    await failSync.flushNow();
    expect(failRollbacks).toHaveLength(1);
    expect(failRollbacks[0].settings.draftLeaguePool).toEqual(click3.draftLeaguePool);
    expect(failRollbacks[0].err).toBe('네트워크 오류');
  });

  it('2. 1v1 blind broadcast defaults to 2x synced speed', () => {
    expect(mpArenaSource).toContain('lockSpeed: 2');
    expect(mpArenaSource).not.toContain('lockSpeed: 1');
    expect(preKickoffRevealSource).toContain('2x 동기화 중계');
  });

  it('3. 1v1 synced Tempo & 1:1 Man-Marking sanitizes subbed-out/GK players, runs symmetrically without desync, and enforces locker-only UI', () => {
    const { hostStarters, hostBench, guestStarters, guestBench } = buildDistinctSquads();
    const hostDm = hostStarters[5];
    const hostGk = hostStarters[0];
    const guestAce = guestStarters[10];
    const guestGk = guestStarters[0];

    // Valid outfield marker & target preserved
    const valid = sanitizeTouchlineDirectives(
      {
        tempo: 'park',
        manMark: {
          markerPlayerId: hostDm.id,
          markerPlayerName: hostDm.name,
          targetPlayerId: guestAce.id,
          targetPlayerName: guestAce.name,
        },
      },
      hostStarters,
      guestStarters,
    );
    expect(valid.tempo).toBe('park');
    expect(valid.manMark?.markerPlayerId).toBe(hostDm.id);
    expect(valid.manMark?.targetPlayerId).toBe(guestAce.id);

    // Marker subbed out -> auto-cleared to null
    const hostAfterSub = [...hostStarters];
    hostAfterSub[5] = hostBench[2];
    const clearedMarker = sanitizeTouchlineDirectives(valid, hostAfterSub, guestStarters);
    expect(clearedMarker.tempo).toBe('park');
    expect(clearedMarker.manMark).toBeNull();

    // Target subbed out -> auto-cleared to null
    const guestAfterSub = [...guestStarters];
    guestAfterSub[10] = guestBench[4];
    const clearedTarget = sanitizeTouchlineDirectives(valid, hostStarters, guestAfterSub);
    expect(clearedTarget.manMark).toBeNull();

    // GK marker or GK target -> auto-cleared to null
    const gkMark = sanitizeTouchlineDirectives(
      {
        tempo: 'all_out',
        manMark: {
          markerPlayerId: hostGk.id,
          markerPlayerName: hostGk.name,
          targetPlayerId: guestGk.id,
          targetPlayerName: guestGk.name,
        },
      },
      hostStarters,
      guestStarters,
    );
    expect(gkMark.tempo).toBe('all_out');
    expect(gkMark.manMark).toBeNull();

    // Symmetric Host & Guest touchline directives simulate cleanly across 1st + 2nd half
    const hostDirectives: LiveTouchlineDirectives = valid;
    const guestDirectives: LiveTouchlineDirectives = {
      tempo: 'all_out',
      manMark: {
        markerPlayerId: guestStarters[5].id,
        markerPlayerName: guestStarters[5].name,
        targetPlayerId: hostStarters[10].id,
        targetPlayerName: hostStarters[10].name,
      },
    };
    const host = makePvpContext({
      id: MP_HOST_TEAM_ID,
      name: 'Host FC',
      formation: '4-3-3',
      tactic: 'counter',
      traitId: 'catenaccio',
      starters: hostStarters,
      bench: hostBench,
      touchlineDirectives: hostDirectives,
    });
    const guest = makePvpContext({
      id: MP_GUEST_TEAM_ID,
      name: 'Guest FC',
      formation: '4-3-3',
      tactic: 'gegenpressing',
      traitId: 'tiki_taka',
      starters: guestStarters,
      bench: guestBench,
      touchlineDirectives: guestDirectives,
    });
    const fixture: Fixture = {
      id: 'mp-v1172-test',
      round: 1,
      homeTeamId: host.club.id,
      awayTeamId: guest.club.id,
      played: false,
    };

    const rng = makeSeededRng(20261172);
    const firstHalf = simulateFirstHalf({
      fixture,
      homeClub: host.club,
      awayClub: guest.club,
      homeRoster: hostStarters,
      awayRoster: guestStarters,
      userContext: host.ctx,
      opponentUserContext: guest.ctx,
      rng,
    });
    const full = simulateSecondHalf({
      halftime: firstHalf,
      homeClub: host.club,
      awayClub: guest.club,
      homeRoster: hostStarters,
      awayRoster: guestStarters,
      userContext: host.ctx,
      opponentUserContext: guest.ctx,
      rng,
    });
    expect(full.homeGoals).toBeGreaterThanOrEqual(firstHalf.homeGoals);
    expect(full.awayGoals).toBeGreaterThanOrEqual(firstHalf.awayGoals);

    // Structural desync guards in MultiplayerArena.tsx
    // v12.77: touchline orders are no longer locker-only — mid-half orders go to the host, which plays them
    // a few minutes ahead of both screens (see v1277MpTacticsSyncAndLiveOrders.test.ts)
    expect(mpArenaSource).toContain('touchlineLockerOnly: false');
    expect(mpArenaSource).toContain('playMpLiveOrder');
    expect(mpArenaSource).toContain('updatePlayerReadyWithSubmission');
    expect(mpArenaSource).toContain('homeTouchlineDirectivesOverride');
    expect(mpArenaSource).toContain('awayTouchlineDirectivesOverride');
    // Blind pre-match room keeps manMark: null until reveal
    expect(mpArenaSource).toContain('manMark: null');
  });

  it('4. 1v1 Blind & Multi-League draft both expose safe [빠른 선발] preserving all picked players', () => {
    // 1v1 Blind Draft structural checks: button + anti-reroll guard + local cache save
    expect(mpBlindDraftSource).toContain('id="mp-blind-quick-lineup-btn"');
    expect(mpBlindDraftSource).toContain('optimizeBestLineup');
    expect(mpBlindDraftSource).toContain('disabled={draft.hasSpun || myFilledCount < 2}');
    expect(mpBlindDraftSource).toContain('saveLocalMpDraft');

    // Multi-League Draft structural check: always visible on My Team header, disabled when < 2 picks
    expect(mpLeagueDraftBoardSource).toContain('id="mpl-quick-lineup-btn"');
    expect(mpLeagueDraftBoardSource).toContain('disabled={submitting || myPickCount < 2}');

    // Functional test: partial (6 picks) & full (16 picks) quick-lineup preserve 100% of player IDs with zero duplicates
    const { hostStarters, hostBench } = buildDistinctSquads();
    const partialStarters: (Player | null)[] = Array.from({ length: 11 }, () => null);
    const partialBench: (Player | null)[] = Array.from({ length: 5 }, () => null);
    // Intentionally misplace 6 players into bench/wrong starter slots
    partialBench[0] = hostStarters[0]; // GK on bench
    partialBench[1] = hostStarters[10]; // FW on bench
    partialStarters[0] = hostStarters[5]; // MF in GK slot
    partialStarters[9] = hostStarters[1]; // DF in FW slot
    partialStarters[2] = hostStarters[6]; // MF in DF slot
    partialStarters[6] = hostStarters[2]; // DF in MF slot

    const partialOverrides = buildQuickLineupOverrides({
      formation: '4-3-3',
      starters: partialStarters,
      bench: partialBench,
      tactic: 'balanced',
      managerTraitId: null,
    });
    const partialExpectedIds = [
      hostStarters[0].id,
      hostStarters[10].id,
      hostStarters[5].id,
      hostStarters[1].id,
      hostStarters[6].id,
      hostStarters[2].id,
    ].sort();
    expect(Object.keys(partialOverrides).sort()).toEqual(partialExpectedIds);
    // GK should be moved into starter slot 0
    expect(partialOverrides[hostStarters[0].id]).toEqual({ area: 'starter', index: 0 });

    const fullOverrides = buildQuickLineupOverrides({
      formation: '4-3-3',
      starters: hostStarters,
      bench: hostBench,
      tactic: 'gegenpressing',
      managerTraitId: 'gegenpress_guru',
    });
    const fullExpectedIds = [...hostStarters, ...hostBench].map((p) => p.id).sort();
    expect(Object.keys(fullOverrides).sort()).toEqual(fullExpectedIds);
  });

  it('5. Single-player halftime (45\') and ET (90\'/105\') tactic switches NEVER heal already-burned stamina and drain monotonically', () => {
    const { hostStarters } = buildDistinctSquads();
    const cmPlayer = hostStarters[6]; // CM starter in 4-3-3 (index 6)
    const sta = getPlayerStaminaStat(cmPlayer);
    const kickoffTimeline = [
      {
        fromMinute: 0,
        tempo: 'balanced' as const,
        markerPlayerId: null,
        tactic: 'gegenpressing' as TacticId,
      },
    ];

    // 1st half (0' -> 45') played with high-drain gegenpressing
    const snap45 = captureLineupStaminaSnapshot({
      starters: hostStarters,
      formation: '4-3-3',
      tactic: 'gegenpressing',
      minute: 45,
      touchlineTimeline: kickoffTimeline,
    });
    const stam45 = snap45[cmPlayer.id];
    expect(stam45).toBeLessThan(95);

    // Halftime locker room: switch tactic from gegenpressing -> counter / balanced
    const timelineAfterHtCounter = appendTacticSegment(
      kickoffTimeline,
      45,
      'counter',
      'gegenpressing',
    );
    const timelineAfterHtBalanced = appendTacticSegment(
      kickoffTimeline,
      45,
      'balanced',
      'gegenpressing',
    );

    // At 45', remaining stamina MUST be 100% identical (0% healing) regardless of newly chosen tactic
    const at45WithCounterFrozen = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'counter',
      minutesPlayed: 45,
      entryMinute: 0,
      currentMinute: 45,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfterHtCounter,
      frozenStaminaPct: stam45,
      frozenAtMinute: 45,
    });
    const at45WithCounterTimelineOnly = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'counter',
      minutesPlayed: 45,
      entryMinute: 0,
      currentMinute: 45,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfterHtCounter,
    });
    const at45WithBalancedFrozen = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'balanced',
      minutesPlayed: 45,
      entryMinute: 0,
      currentMinute: 45,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfterHtBalanced,
      frozenStaminaPct: stam45,
      frozenAtMinute: 45,
    });

    expect(at45WithCounterFrozen).toBe(stam45);
    expect(at45WithCounterTimelineOnly).toBe(stam45);
    expect(at45WithBalancedFrozen).toBe(stam45);

    // 2nd half (45' -> 90'): switching to counter drains monotonically downward,
    // and drains LESS in 45'->90' than staying on gegenpressing while never recovering above stam45
    const stam90Counter = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'counter',
      minutesPlayed: 90,
      entryMinute: 0,
      currentMinute: 90,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfterHtCounter,
      frozenStaminaPct: stam45,
      frozenAtMinute: 45,
    });
    const stam90Gegen = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'gegenpressing',
      minutesPlayed: 90,
      entryMinute: 0,
      currentMinute: 90,
      playerId: cmPlayer.id,
      touchlineTimeline: kickoffTimeline,
      frozenStaminaPct: stam45,
      frozenAtMinute: 45,
    });
    expect(stam90Counter).toBeLessThan(stam45);
    expect(stam90Gegen).toBeLessThan(stam90Counter);

    // Extra time checkpoints (90' -> 105' -> 120'): freeze at 90' & 105', switch tactics again
    const snap90 = captureLineupStaminaSnapshot({
      starters: hostStarters,
      formation: '4-3-3',
      tactic: 'counter',
      minute: 90,
      prevSnapshot: snap45,
      prevSnapshotMinute: 45,
      touchlineTimeline: timelineAfterHtCounter,
    });
    expect(snap90[cmPlayer.id]).toBe(stam90Counter);

    const timelineAfter90Gegen = appendTacticSegment(
      timelineAfterHtCounter,
      90,
      'gegenpressing',
      'gegenpressing',
    );
    const at90AfterSwitch = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'gegenpressing',
      minutesPlayed: 90,
      entryMinute: 0,
      currentMinute: 90,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfter90Gegen,
      frozenStaminaPct: snap90[cmPlayer.id],
      frozenAtMinute: 90,
    });
    expect(at90AfterSwitch).toBe(snap90[cmPlayer.id]);

    const snap105 = captureLineupStaminaSnapshot({
      starters: hostStarters,
      formation: '4-3-3',
      tactic: 'gegenpressing',
      minute: 105,
      prevSnapshot: snap90,
      prevSnapshotMinute: 90,
      touchlineTimeline: timelineAfter90Gegen,
    });
    expect(snap105[cmPlayer.id]).toBeLessThanOrEqual(snap90[cmPlayer.id]);

    const timelineAfter105Counter = appendTacticSegment(
      timelineAfter90Gegen,
      105,
      'counter',
      'gegenpressing',
    );
    const at105AfterSwitch = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'counter',
      minutesPlayed: 105,
      entryMinute: 0,
      currentMinute: 105,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfter105Counter,
      frozenStaminaPct: snap105[cmPlayer.id],
      frozenAtMinute: 105,
    });
    expect(at105AfterSwitch).toBe(snap105[cmPlayer.id]);

    const stam120 = computePlayerStaminaPct({
      staminaStat: sta,
      subPosition: 'CM',
      tactic: 'counter',
      minutesPlayed: 120,
      entryMinute: 0,
      currentMinute: 120,
      playerId: cmPlayer.id,
      touchlineTimeline: timelineAfter105Counter,
      frozenStaminaPct: snap105[cmPlayer.id],
      frozenAtMinute: 105,
    });
    expect(stam120).toBeLessThanOrEqual(snap105[cmPlayer.id]);
    expect(snap105[cmPlayer.id]).toBeLessThanOrEqual(snap90[cmPlayer.id]);
    expect(snap90[cmPlayer.id]).toBeLessThan(stam45);
  });

  it('6. Docs, Patch Notes, and What\'s New 5-tab rolling window are synced to v11.7.2', () => {
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES.some((e) => e.version === 'v11.7.2')).toBe(true);
    expect(WHATS_NEW_TAB_COUNT).toBe(WHATS_NEW_MAX_UPDATES);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
