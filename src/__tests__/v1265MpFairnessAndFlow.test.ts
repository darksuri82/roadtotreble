import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import {
  buildAutoPick,
  collectTakenIds,
  draftRoundOf,
  rebuildSquadFromPicks,
  resolveMpRouletteTargetDisplay,
  rollCandidates,
  roundSpinnerId,
  snakePickerId,
  spinSharedRoll,
  totalSnakePicks,
} from '../engine/mpLeagueDraft';
import {
  closeMpLeagueTransferWindow,
  createMpLeagueSeason,
  createMpLeagueStepRng,
  endMpLeagueCast,
  grantMpLeagueConsent,
  mpHumanClubId,
  resolveMpLeagueEvent,
  runMpLeague,
} from '../engine/mpLeagueEngine';
import { computeExpectedGoals, XG_BASE_AWAY, XG_BASE_HOME, XG_BASE_NEUTRAL } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import { computeMpH2HPoints, MP_H2H_MAX_POINTS, MP_H2H_PRIOR_MATCHES } from '../engine/mpLeagueScore';
import type { MpLeagueHostState, MpLeagueHuman, MpLeaguePickRow, MpSquadInput } from '../types/mpLeague';
import {
  getMpLeagueLockRemainingMs,
  MP_LEAGUE_LOCK_MAX_MS,
  normalizeMpLeagueSettings,
} from '../types/mpLeague';
import type { Player } from '../types/player';
import { pickSeededIndex, pickUiRandomIndex } from '../utils/uiRandom';
import hostSrc from '../components/multiplayer/league/useMpLeagueHost.ts?raw';
import dashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import rootSrc from '../components/multiplayer/league/MpLeagueRoot.tsx?raw';
import h2hViewSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import draftBoardSrc from '../components/multiplayer/league/MpLeagueDraftBoard.tsx?raw';
import snakeDraftSrc from '../components/multiplayer/league/MpLeagueSnakeDraft.tsx?raw';
import arenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import blindDraftSrc from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import postMatchSrc from '../components/multiplayer/MpPostMatchManagerPopup.tsx?raw';
import engineSrc from '../engine/mpLeagueEngine.ts?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

const POOL = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'] as const;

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

function draftSquads(humans: MpLeagueHuman[]): Record<string, MpSquadInput> {
  const rng = createMatchRng('v1265-draft');
  const order = humans.map((h) => h.playerId);
  const picks: MpLeaguePickRow[] = [];
  let roll: ReturnType<typeof spinSharedRoll> = [];
  for (let pickNo = 0; pickNo < totalSnakePicks(order.length); pickNo += 1) {
    const pickerId = snakePickerId(pickNo, order)!;
    if (pickNo % order.length === 0) {
      const spinner = roundSpinnerId(draftRoundOf(pickNo, order.length), order)!;
      const sb = rebuildSquadFromPicks(picks, spinner);
      roll = spinSharedRoll({
        formation: '4-3-3',
        starters: sb.starters,
        bench: sb.bench,
        takenIds: collectTakenIds(picks),
        allowedLeagueIds: [...POOL],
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
      allowedLeagueIds: [...POOL],
      shownCandidates: rollCandidates(roll, collectTakenIds(picks)),
      rng,
    })!;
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

/** Plays the host loop with no injected rng, the way the room runs it, up to `rounds` league rounds. */
function playHost(
  start: MpLeagueHostState,
  squads: Record<string, MpSquadInput>,
  rounds: number,
): MpLeagueHostState {
  let s = start;
  for (let i = 0; i < 400 && s.round < rounds; i += 1) {
    const kind = s.flow.kind;
    if (kind === 'consent') s = grantMpLeagueConsent(s);
    else if (kind === 'cast') s = endMpLeagueCast(s);
    else if (kind === 'transfer') s = closeMpLeagueTransferWindow(s);
    else if (kind === 'event') {
      for (const h of s.humans) {
        const ev = s.perHuman[h.clubId]?.events.activeEvent;
        if (ev) s = resolveMpLeagueEvent(s, { squads }, h.clubId, ev.choices[0].id);
      }
    } else if (kind === 'auto') {
      const next = runMpLeague(s, { squads });
      if (next === s) break;
      s = next;
    } else break;
  }
  return s;
}

describe('v12.65 the room never waits forever on one friend', () => {
  it('a lock counts down from its own limit and stops holding the room at zero', () => {
    for (const reason of ['tactics', 'interview', 'injury', 'transfer'] as const) {
      const max = MP_LEAGUE_LOCK_MAX_MS[reason];
      expect(max).toBeGreaterThanOrEqual(60_000);
      expect(max).toBeLessThanOrEqual(180_000);
      expect(getMpLeagueLockRemainingMs(reason, 1000, 1000)).toBe(max);
      expect(getMpLeagueLockRemainingMs(reason, 1000, 1000 + max / 2)).toBe(max / 2);
      expect(getMpLeagueLockRemainingMs(reason, 1000, 1000 + max + 1)).toBe(0);
      // a clock that runs behind never stretches the limit
      expect(getMpLeagueLockRemainingMs(reason, 5000, 1000)).toBe(max);
    }
    expect(getMpLeagueLockRemainingMs('tactics', Number.NaN, 0)).toBe(0);
  });

  it('the host times locks on its own clock and the dashboard shows the countdown', () => {
    expect(hostSrc).toContain('lockSeenAtRef');
    expect(hostSrc).toContain('getMpLeagueLockRemainingMs(effectiveLock.reason, seenAt, now)');
    expect(dashboardSrc).toContain('getMpLeagueLockRemainingMs(');
    expect(dashboardSrc).toContain('곧 진행');
    expect(dashboardSrc).toContain('방장 연결 대기');
    expect(rootSrc).toContain('hostPlayerId={room.host_player_id}');
    expect(rootSrc).toContain("useTurnAttention(");
    expect(draftBoardSrc).toContain("useTurnAttention(Boolean(myTurnCueId)");
  });
});

describe('v12.65 the host cannot re-roll a room', () => {
  it('step randomness is a function of room, season, revision and step', () => {
    const base = { roomId: 'r', seasonKey: 's', rev: 3 };
    const a = createMpLeagueStepRng(base, 'league_round');
    const b = createMpLeagueStepRng(base, 'league_round');
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect(createMpLeagueStepRng({ ...base, rev: 4 }, 'league_round')()).not.toBe(seqA[0]);
    expect(createMpLeagueStepRng(base, 'cup_stage')()).not.toBe(seqA[0]);
  });

  it('season creation and the host loop replay identically and never touch Math.random', () => {
    const humans = makeHumans(2);
    const squads = draftSquads(humans);
    const spy = vi.spyOn(Math, 'random');
    try {
      const make = () =>
        createMpLeagueSeason({
          roomId: 'room-v1265',
          seasonKey: 's1',
          settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: true }),
          draftLeaguePool: [...POOL],
          humans,
          squads,
        });
      const first = make();
      const second = make();
      expect(JSON.stringify(second)).toBe(JSON.stringify(first));
      const a = playHost(first, squads, 6);
      const b = playHost(second, squads, 6);
      expect(a.round).toBeGreaterThan(0);
      expect(JSON.stringify(b.standings)).toBe(JSON.stringify(a.standings));
      expect(JSON.stringify(b.allPlayerStats)).toBe(JSON.stringify(a.allPlayerStats));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  }, 120_000);

  it('multiplayer screens and the engine draw no Math.random', () => {
    for (const src of [engineSrc, hostSrc, blindDraftSrc, snakeDraftSrc, postMatchSrc]) {
      expect(src).not.toContain('Math.random');
    }
    expect(hostSrc).toContain('mpl-draft|');
    expect(postMatchSrc).toContain('pickSeededIndex(');
    for (let i = 0; i < 50; i += 1) {
      const v = pickUiRandomIndex(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
    expect(pickSeededIndex(9, 'mp-ABC-m1')).toBe(pickSeededIndex(9, 'mp-ABC-m1'));
    expect(pickUiRandomIndex(1)).toBe(0);
  });
});

describe('v12.65 fair head-to-heads', () => {
  it('neutral ground gives equal teams equal expected goals; home ground keeps its edge', () => {
    const side = { att: 80, mid: 80, def: 80, tacticBonus: 0, xgBonus: 0, oppXgPenalty: 0, possessionBonus: 0 };
    const home = computeExpectedGoals({ ...side }, { ...side });
    expect(home.lambdaHome).toBeGreaterThan(home.lambdaAway);
    const neutral = computeExpectedGoals({ ...side, neutralVenue: true }, { ...side });
    expect(neutral.lambdaHome).toBeCloseTo(neutral.lambdaAway, 10);
    expect(XG_BASE_NEUTRAL).toBeCloseTo((XG_BASE_HOME + XG_BASE_AWAY) / 2, 10);
    expect(arenaSrc).toContain('neutralVenue: true');
    expect(arenaSrc).toContain('neutralVenue\n');
  });

  it('the friend in a head-to-head reads with fit and chemistry, not a raw average', () => {
    expect(h2hViewSrc).toContain('calculateTeamRatings(');
    expect(h2hViewSrc).toContain('att: oppRatings.att');
    expect(h2hViewSrc).not.toContain('oppStarters.reduce((s, p) => s + p.att');
  });

  it('short head-to-head records are pulled toward 50% under the same cap', () => {
    const rec = (played: number, won: number, drawn = 0) => ({
      played,
      won,
      drawn,
      lost: played - won - drawn,
      goalsFor: 0,
      goalsAgainst: 0,
    });
    expect(MP_H2H_PRIOR_MATCHES).toBe(2);
    const swing2 = computeMpH2HPoints(rec(2, 2)) - computeMpH2HPoints(rec(2, 0));
    expect(swing2).toBe(MP_H2H_MAX_POINTS / 2);
    for (let played = 1; played <= 12; played += 1) {
      expect(computeMpH2HPoints(rec(played, played))).toBeLessThan(MP_H2H_MAX_POINTS);
      expect(computeMpH2HPoints(rec(played, 0))).toBeGreaterThan(0);
    }
    expect(computeMpH2HPoints(rec(12, 12))).toBeGreaterThan(computeMpH2HPoints(rec(2, 2)));
  });

  it('friends waiting their turn see the reels judged for the manager on the clock', () => {
    const roll = { subPosition: 'ST' as const, label: 'ST' };
    const mine = { subPosition: 'GK' as const, label: 'GK' };
    const picker = { subPosition: 'CB' as const, label: 'CB' };
    const waiting = resolveMpRouletteTargetDisplay({
      previewSlot: null,
      roll,
      myNextOpenSlot: mine,
      spinnerNextOpenSlot: roll,
      iAmSpinner: false,
      pickerNextOpenSlot: picker,
      iAmPicker: false,
    });
    expect(waiting.subPosition).toBe('CB');
    const myTurn = resolveMpRouletteTargetDisplay({
      previewSlot: null,
      roll,
      myNextOpenSlot: mine,
      spinnerNextOpenSlot: roll,
      iAmSpinner: false,
      pickerNextOpenSlot: mine,
      iAmPicker: true,
    });
    expect(myTurn.subPosition).toBe('GK');
  });

  it('trade offers put like-for-like swaps first and hide offers for players already gone', () => {
    expect(engineSrc).toContain('like-for-like swaps');
    expect(engineSrc).toContain("o.status !== 'pending' ||");
  });
});

describe('v12.65.0 release', () => {
  it('ships v12.65.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.65.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.64.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.65.0"')).toBe(isInReleaseWindow('v12.65.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.60.0"'); // rolled off with v12.65.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['잠금', '중립', '맞대결', '트레이드', '방장']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('멈추지 않는 방 · 공정한 맞대결 (v12.65)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.65.0: 멈추지 않는 방'),
      tutorialSrc.indexOf('v12.64.0: 한 시즌에 몰리지 않는 각성'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toContain('NEUTRAL');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
