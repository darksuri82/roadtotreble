import { describe, expect, it } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import scoreboardSrc from '../components/common/SoloLiveScoreboard.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { createMatchRng } from '../engine/matchSeed';
import {
  createPitchSimState,
  FIXED_DT,
  isLivePlayedCueKey,
  stepPitchSim,
  syncPitchSimConfig,
  syncPitchSimTargetsOnly,
} from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput } from '../engine/pitchSimTypes';
import { pitchSyncSignature } from '../engine/pitchSyncSignature';
import { createInitialState, gameReducer } from '../store/GameContext';
import gameContextSrc from '../store/GameContext.tsx?raw';
import type { LiveHalftimeState, TacticId } from '../types/league';
import type { Player } from '../types/player';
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

function squad(offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= 78 && p.ovr < 92).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

function teams(m: number): { home: PitchSimTeamInput; away: PitchSimTeamInput; oppId: string } {
  const league = LEAGUES[m % 5];
  const mine = squad(m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const oppTactic = (opp.defaultTactic ?? 'balanced') as TacticId;
  const tactic: TacticId = (['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'] as const)[m % 5];
  return {
    home: { formation: '4-3-3', tactic, starters: mine, chemistry: calculateChemistry('4-3-3', mine, tactic, null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {} },
    away: { formation: '4-3-3', tactic: oppTactic, starters: oppStarters, chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null), managerTraitId: null, managerOvr: 82, enteredAtMinute: {} },
    oppId: opp.id,
  };
}

const TARGETS = {
  targetHomePossession: 52,
  homeShotsTarget: 6,
  awayShotsTarget: 5,
  homeShotsOnTargetTarget: 3,
  awayShotsOnTargetTarget: 2,
  homeXgTarget: 0.62,
  awayXgTarget: 0.45,
};

function liveHalf(m: number): { sim: PitchSimState; home: PitchSimTeamInput; away: PitchSimTeamInput } {
  const { home, away, oppId } = teams(m);
  const sim = createPitchSimState({
    seed: `v1262-${m}`,
    homeTeamId: 'user',
    awayTeamId: oppId,
    home,
    away,
    startMinute: 0,
    endMinute: 45,
    half: 1,
    ...TARGETS,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  });
  return { sim, home, away };
}

/** plays a live half, resyncing the pitch every `every` ticks as a broadcast re-render would */
function playHalf(m: number, every: number) {
  const { sim, home, away } = liveHalf(m);
  let tick = 0;
  let dropped = 0;
  while (!sim.completed && tick < 60 * 400) {
    stepPitchSim(sim, FIXED_DT);
    tick += 1;
    if (every > 0 && tick % every === 0) {
      const before = sim.director;
      syncPitchSimConfig(sim, { home: { ...home, enteredAtMinute: {} }, away: { ...away, enteredAtMinute: {} }, ...TARGETS, events: [] });
      if (before && !sim.director) dropped += 1;
    }
  }
  return {
    dropped,
    shots: sim.liveMetrics.homeShots + sim.liveMetrics.awayShots,
    goals: sim.homeGoalsLive + sim.awayGoalsLive,
    xg: sim.liveMetrics.homeXg + sim.liveMetrics.awayXg,
    attacks: sim.liveAttacksHome + sim.liveAttacksAway,
  };
}

describe('v12.62 live attacks survive a resync', () => {
  it('a live attack key and a live goal reveal are pitch-played cues', () => {
    expect(isLivePlayedCueKey('liveatk:1:h3')).toBe(true);
    expect(isLivePlayedCueKey('live:goal:1')).toBe(true);
    expect(isLivePlayedCueKey('1-23-goal-home-p1--goal#0')).toBe(false);
  });

  it('frequent resyncs no longer drop live attacks, and the half keeps its chances', () => {
    let dropped = 0;
    let shotsSynced = 0;
    let shotsPlain = 0;
    for (let m = 0; m < 4; m += 1) {
      const synced = playHalf(m, 30);
      const plain = playHalf(m, 0);
      dropped += synced.dropped;
      shotsSynced += synced.shots;
      shotsPlain += plain.shots;
      expect(synced.attacks).toBeGreaterThan(4);
    }
    expect(dropped).toBe(0);
    // before v12.62 a resync every 30 ticks cut the shots to about a quarter (1.6 vs 7 a half)
    expect(shotsSynced).toBeGreaterThan(shotsPlain * 0.6);
  }, 120_000);

  it('a touchline re-plan changes the live chance volume (it was fixed at kick-off)', () => {
    const { sim } = liveHalf(1);
    const before = sim.liveXgPaceHome;
    syncPitchSimTargetsOnly(sim, { ...TARGETS, homeXgTarget: 1.1 });
    expect(sim.liveXgPaceHome).toBeGreaterThan(before + 0.3);
    syncPitchSimTargetsOnly(sim, { ...TARGETS, homeXgTarget: 0.3 });
    expect(sim.liveXgPaceHome).toBeLessThan(before);
  });

  it('the broadcast resyncs the pitch only when its input really changes', () => {
    const { home, away } = teams(2);
    const sigA = pitchSyncSignature(home, away, []);
    const sigB = pitchSyncSignature({ ...home, starters: [...home.starters] }, { ...away }, []);
    expect(sigB).toBe(sigA);
    const sigC = pitchSyncSignature({ ...home, touchlineDirectives: { tempo: 'all_out', manMark: null } }, away, []);
    expect(sigC).not.toBe(sigA);
    expect(pitch2dSrc).toContain('syncSigRef.current !== syncSig');
  });
});

describe('v12.62 a match cannot be re-rolled', () => {
  it('the match stream is the same for the same seed and stage', () => {
    const a = createMatchRng('m1|h2');
    const b = createMatchRng('m1|h2');
    const c = createMatchRng('m1|et');
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect([c(), c(), c()]).not.toEqual(seqA);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('a live match keeps its seed, and finishing it twice from the same half-time gives the same result', () => {
    let s = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_LIVE_MATCH' });
    const ht = s.season?.liveHalftime as LiveHalftimeState;
    expect(typeof ht.resultSeed).toBe('string');
    expect(ht.resultSeed!.length).toBeGreaterThan(3);
    const a = gameReducer(gameReducer(s, { type: 'ENTER_HALFTIME_LOCKER' }), {
      type: 'START_SECOND_HALF_BROADCAST',
      payload: { secondHalfTactic: ht.userTacticAtKickoff },
    });
    const b = gameReducer(gameReducer(s, { type: 'ENTER_HALFTIME_LOCKER' }), {
      type: 'START_SECOND_HALF_BROADCAST',
      payload: { secondHalfTactic: ht.userTacticAtKickoff },
    });
    const ra = a.season?.liveHalftime?.fullMatchResult;
    const rb = b.season?.liveHalftime?.fullMatchResult;
    expect(ra).toBeTruthy();
    expect(`${ra!.homeGoals}-${ra!.awayGoals}|${ra!.homeXg}`).toBe(`${rb!.homeGoals}-${rb!.awayGoals}|${rb!.homeXg}`);
    expect(gameContextSrc).toContain("rng: liveMatchRng(halftime, 'h2')");
  });
});

describe('v12.62 save lines sit on the shooting side', () => {
  it('broadcast log and scoreboard feed swap the save badge to the shooter', () => {
    expect(broadcastSrc).toContain("ev.type === 'save'\n                        ? clubsById[ev.teamId === halftime.homeTeamId ? halftime.awayTeamId : halftime.homeTeamId]");
    expect(scoreboardSrc).toContain("e.type === 'save'\n            ? e.teamId === result.homeTeamId");
  });
});

describe('v12.62.0 release', () => {
  it('ships v12.62.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.62.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.61.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.62.0"')).toBe(isInReleaseWindow('v12.62.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.57.0"'); // rolled off with v12.62.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['공격', '찬스', '시드', '선방']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('라이브 공격 · 결과 고정 (v12.62)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.62.0: 끊기지 않는 라이브 공격'),
      tutorialSrc.indexOf('v12.60.0: 팀 스타일 지도'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toContain('결과 시드');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
