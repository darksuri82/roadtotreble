import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import fastSimModalSrc from '../components/league/FastSimModal.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import mpTempoLabelSrc from '../components/multiplayer/MpTempoLabel.tsx?raw';
import useMpLiveSyncLagSrc from '../components/multiplayer/useMpLiveSyncLag.ts?raw';
import saveRecoverySrc from '../store/saveRecovery.ts?raw';
import multiplayerArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import storyModeHubSrc from '../components/story/StoryModeHub.tsx?raw';
import twoTapConfirmButtonSrc from '../components/common/TwoTapConfirmButton.tsx?raw';
import liveRoleQuickPanelSrc from '../components/tactics/LiveRoleQuickPanel.tsx?raw';
import { PRESS_CONFERENCE_EVENTS } from '../data/managerEventsPress';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { simulateFirstHalf, simulateSecondHalf } from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import { MP_GUEST_TEAM_ID, MP_HOST_TEAM_ID } from '../services/multiplayerService';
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
  playMpLiveOrder,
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
import type { FormationId, GameState, ManagerTraitId } from '../types/game';
import type { Club, LiveTouchlineDirectives, TacticId } from '../types/league';
import type { MpMatchState, MpTacticSubmission } from '../types/multiplayer';
import type { Player } from '../types/player';
import type { PlayerTacticsConfig } from '../types/tactics';
import { createDefaultPlayerTacticsConfig } from '../types/tactics';

interface SideSquad {
  managerTraitId: ManagerTraitId;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
}

/** Two real squads of the same level, no player in both. */
function squadOf(nth: number): SideSquad {
  const used = new Set<string>();
  const take = (sub: string, from: number): Player => {
    const p = ACTIVE_PLAYERS.filter((x) => !used.has(x.id) && x.mainPositions[0] === sub && x.ovr <= 86)[from];
    used.add(p.id);
    return p;
  };
  return {
    managerTraitId: 'big_game_hunter',
    formation: '4-3-3',
    tactic: 'balanced',
    starters: ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'ST', 'RW'].map((s) => take(s, nth * 4)),
    bench: ['GK', 'CB', 'CM', 'ST', 'LW'].map((s) => take(s, nth * 4)),
  };
}

const homeSquad = squadOf(0);
const awaySquad = squadOf(1);

function roleConfig(playerId: string): PlayerTacticsConfig {
  return {
    ...createDefaultPlayerTacticsConfig(),
    individualRoles: [{ playerId, roleId: 'box_to_box' }],
  };
}

function strengthOf(s: SideSquad) {
  const chem = calculateChemistry(s.formation, s.starters, s.tactic, s.managerTraitId);
  const ratings = calculateTeamRatings(s.formation, s.starters, chem.total, s.managerTraitId, chem.slotSynergies, s.tactic);
  return { chem, ratings };
}

function clubOf(id: string, s: SideSquad): Club {
  const { ratings } = strengthOf(s);
  return {
    id, name: id, shortName: id, primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid',
    formation: s.formation, defaultTactic: s.tactic,
    att: Math.round(ratings.effectiveAtt), mid: Math.round(ratings.effectiveMid), def: Math.round(ratings.effectiveDef),
    topScorers: [s.starters[10].name, s.starters[9].name, s.starters[8].name], isUser: id === MP_HOST_TEAM_ID,
  };
}

/** A side's match context the way the 1v1 host builds it. */
function ctxOf(id: string, s: SideSquad, extra: Partial<UserMatchContext> = {}): UserMatchContext {
  const { chem, ratings } = strengthOf(s);
  return {
    neutralVenue: true, userClubId: id, formation: s.formation, tactic: s.tactic, starters: s.starters, bench: s.bench,
    chemistry: chem.total, ratings, slotSynergies: chem.slotSynergies, managerTraitId: s.managerTraitId,
    halftimeAdjusted: false, halftimeSubsMade: 0, halftimeSubIds: [], liveSubs: [], allowAutoSubs: false,
    opponentRank: 1, competition: 'ucl', ...extra,
  };
}

/** The host plays the first half of a 1v1 and publishes it. */
function kickOff(matchId: string, home = homeSquad, away = awaySquad): MpMatchState {
  const half = simulateFirstHalf({
    fixture: { id: matchId, round: 1, homeTeamId: MP_HOST_TEAM_ID, awayTeamId: MP_GUEST_TEAM_ID, played: false },
    homeClub: clubOf(MP_HOST_TEAM_ID, home),
    awayClub: clubOf(MP_GUEST_TEAM_ID, away),
    homeRoster: home.starters,
    awayRoster: away.starters,
    userContext: ctxOf(MP_HOST_TEAM_ID, home),
    opponentUserContext: ctxOf(MP_GUEST_TEAM_ID, away),
    rng: createMatchRng(`${matchId}:h1`),
  });
  return {
    matchId, matchNumber: 1, phase: 'first_half', hostTeamId: MP_HOST_TEAM_ID, guestTeamId: MP_GUEST_TEAM_ID,
    hostFormation: home.formation, guestFormation: away.formation, hostTactic: home.tactic, guestTactic: away.tactic,
    hostManagerTraitId: home.managerTraitId, guestManagerTraitId: away.managerTraitId,
    hostStarters: home.starters, hostBench: home.bench, guestStarters: away.starters, guestBench: away.bench,
    hostFirstHalfStarters: home.starters, guestFirstHalfStarters: away.starters,
    hostHalftimeSubIds: [], guestHalftimeSubIds: [], hostEtSubIds: [], guestEtSubIds: [],
    appliedLiveOrderKeys: [], liveOrderLastSeq: {}, liveOrderLog: [],
    liveHalftime: { ...half, competition: 'ucl', phase: 'first_half' }, finalResult: null, updatedAt: '',
  };
}

/** ... and the second half, with nothing changed at the break. */
function secondHalf(match: MpMatchState, home = homeSquad, away = awaySquad): MpMatchState {
  const full = simulateSecondHalf({
    halftime: match.liveHalftime,
    homeClub: clubOf(MP_HOST_TEAM_ID, home),
    awayClub: clubOf(MP_GUEST_TEAM_ID, away),
    homeRoster: home.starters,
    awayRoster: away.starters,
    userContext: ctxOf(MP_HOST_TEAM_ID, home, { firstHalfStarters: home.starters }),
    opponentUserContext: ctxOf(MP_GUEST_TEAM_ID, away, { firstHalfStarters: away.starters }),
    rng: createMatchRng(`${match.matchId}:h2`),
  });
  return {
    ...match,
    phase: 'second_half',
    hostHalftimeAdjusted: false,
    guestHalftimeAdjusted: false,
    liveHalftime: { ...match.liveHalftime, phase: 'second_half', fullMatchResult: full },
    finalResult: full,
  };
}

/** The host plays his own order from `atMinute` on. */
function playHostOrder(
  match: MpMatchState,
  key: string,
  atMinute: number,
  directives: LiveTouchlineDirectives,
  home = homeSquad,
  away = awaySquad,
): MpMatchState | null {
  const secondHalfNow = match.phase === 'second_half';
  return playMpLiveOrder({
    match,
    side: 'host',
    orderKey: key,
    atMinute,
    directives,
    homeClub: clubOf(MP_HOST_TEAM_ID, home),
    awayClub: clubOf(MP_GUEST_TEAM_ID, away),
    buildCtx: (side, extra) => {
      const h = side === 'host';
      const squad = h ? home : away;
      return ctxOf(h ? MP_HOST_TEAM_ID : MP_GUEST_TEAM_ID, squad, {
        ...extra,
        halftimeAdjusted: secondHalfNow && Boolean(h ? match.hostHalftimeAdjusted : match.guestHalftimeAdjusted),
        firstHalfStarters: secondHalfNow ? squad.starters : undefined,
      });
    },
    rng: createMatchRng(`${match.matchId}:${key}`),
  });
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

  it('5) the host plays a mid-half order from its minute on, keeps what both screens already saw, and logs it once', () => {
    const kicked = kickOff('mp-v1277-live');
    const key = mpLiveOrderKey(kicked.matchId, 'host', 1);
    const play = () => playHostOrder(kicked, key, 20, ALL_OUT);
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
    const kicked = kickOff('mp-v1277-consume');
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
});

describe('v12.77 wiring, story fixes and guardrails', () => {
  it('11) roles, team style and live orders ride the 1v1 path', () => {
    expect(multiplayerArenaSrc).toContain('sanitizeMpPlayerTactics(');
    expect(multiplayerArenaSrc).toContain('playMpLiveOrder({');
    expect(multiplayerArenaSrc).toContain('readPendingMpLiveOrder(');
    expect(multiplayerArenaSrc).toContain("phase: 'live_order'");
    expect(liveMatchBroadcastSrc).toContain('override?.topBarAction');
    expect(multiplayerArenaSrc).toContain('touchlineLockerOnly: false');
    expect(multiplayerArenaSrc).toContain('MP_ABSENT_BREAK_GRACE_MS');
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
      mpTempoLabelSrc,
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
  it('18) a host order in the 2nd half never hands the guest a half-time bonus he did not earn', () => {
    const guest: SideSquad = { ...awaySquad, managerTraitId: 'halftime_wizard' };
    const second = secondHalf(kickOff('mp-v1277-ht', homeSquad, guest), homeSquad, guest);
    expect(second.phase).toBe('second_half');
    // The guest changed nothing at half-time
    expect(second.guestHalftimeAdjusted ?? false).toBe(false);
    const key = mpLiveOrderKey(second.matchId, 'host', 1);
    const playWith = (match: MpMatchState) => playHostOrder(match, key, 60, ALL_OUT, homeSquad, guest);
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
    const second = secondHalf(kickOff('mp-v1277-window'));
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

  it('20) extra time keeps the roles and style changed in its locker (1v1)', () => {
    // Every barrier that starts a period reads roles / style from its submissions: kickoff, 2nd half, ET1, ET2
    expect(multiplayerArenaSrc.match(/const hostPlayerTactics = resolveBarrierPlayerTactics\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(multiplayerArenaSrc.match(/const guestTeamStyle = resolveBarrierTeamStyle\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(multiplayerArenaSrc).not.toContain('sanitizeMpPlayerTactics(matchState.hostPlayerTactics, hSub.starters, hSub.bench)');
  });

  it('21) the 90\' call waits for an order still being played, and a closed or reloaded screen cannot hang a match', () => {
    expect(liveMatchBroadcastSrc).toContain('holdFullTimeDecision');
    expect(liveMatchBroadcastSrc).toContain('MP_FULL_TIME_HOLD_MAX_MS');
    expect(multiplayerArenaSrc).toContain('holdFullTimeDecision: liveOrderInFlight');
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
    expect(multiplayerArenaSrc).toContain('useMpLiveSyncLag');
    expect(multiplayerArenaSrc).toContain('requestedMinute: minute + (syncLag ?? 0)');
    expect(multiplayerArenaSrc).toContain('MP_LIVE_ORDER_MAX_PER_SIDE');
    expect(multiplayerArenaSrc).toContain('nextMpLiveOrderSeq');
  });

  it('23) a reload into a finished 1v1 and the resume marker', () => {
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
