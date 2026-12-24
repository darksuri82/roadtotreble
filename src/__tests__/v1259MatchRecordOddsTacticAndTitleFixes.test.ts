import { describe, expect, it } from 'vitest';
import oddsGraphPanelSrc from '../components/common/LiveOddsGraphPanel.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import {
  computeSeasonAwards,
  getSeasonTitleWinners,
  rankLeaderboardWithTies,
  SEASON_LEADERBOARD_SIZE,
} from '../engine/awardsEngine';
import {
  buildOddsGraphLinePaths,
  buildOddsGraphLinePoints,
  ODDS_GRAPH_MAX_LINES,
  selectOddsGraphLineIds,
} from '../engine/oddsGraphSeries';
import type { OddsGraphSnapshotLike } from '../engine/oddsGraphSeries';
import { ODDS_GRAPH_TRACK_MAX, selectCarriedOddsEntries } from '../engine/oddsEngine';
import { getAllMatchEvents, reconcileMatchCreditRatings } from '../engine/matchEventList';
import type { MatchCreditRosterEntry } from '../engine/matchEventList';
import { resolveLiveBroadcastUserTactic } from '../store/GameContext';
import gameContextSrc from '../store/GameContext.tsx?raw';
import matchDetailModalSrc from '../components/common/MatchDetailModal.tsx?raw';
import legacyEngineSrc from '../engine/legacyEngine.ts?raw';
import teamStoryEngineSrc from '../engine/teamStoryEngine.ts?raw';
import type {
  LiveHalftimeState,
  MatchEvent,
  MatchPlayerRating,
  MatchResult,
  PlayerSeasonStats,
  SeasonAwards,
  StandingRow,
} from '../types/league';
import type { Position } from '../types/player';

// ── 1-2 odds graph ─────────────────────────────────────────────────────────────────────────────

interface E {
  id: string;
  odds: number;
  probPct: number;
  isEliminated?: boolean;
}
const idOf = (e: E) => e.id;
const read = (e: E) => ({ odds: e.odds, probPct: e.probPct, isEliminated: e.isEliminated });
const e = (id: string, probPct: number, isEliminated?: boolean): E => ({
  id,
  odds: Math.max(1.01, 100 / Math.max(0.1, probPct)),
  probPct,
  isEliminated,
});

describe('v12.59.0 odds graph: a line never breaks', () => {
  it('carries the previous contenders that dropped out of the top list (graph only)', () => {
    const ranked = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => e(id, 40 - i * 5));
    const picked = ranked.slice(0, 5);
    const carried = selectCarriedOddsEntries({ ranked, picked, prevIds: ['f', 'x', 'a'], idOf });
    // f was in the last snapshot and is no longer in the top list: kept; a is already picked; x is gone
    expect(carried.map(idOf)).toEqual(['f']);
    expect(selectCarriedOddsEntries({ ranked, picked, prevIds: [], idOf })).toEqual([]);
    expect(
      selectCarriedOddsEntries({ ranked, picked, prevIds: ['f', 'g'], idOf, max: 6 }).map(idOf),
    ).toEqual(['f']);
    expect(ODDS_GRAPH_TRACK_MAX).toBeGreaterThanOrEqual(8);
  });

  it('bridges a legacy hole (old saves) with estimated points instead of breaking the line', () => {
    const snaps: OddsGraphSnapshotLike<E>[] = [
      { round: 1, entries: [e('a', 30), e('b', 20)] },
      { round: 2, entries: [e('a', 32)] }, // b fell out of the top list (old save: no trackedEntries)
      { round: 3, entries: [e('a', 33)] },
      { round: 4, entries: [e('a', 30), e('b', 26)] },
    ];
    const pts = buildOddsGraphLinePoints(snaps, 'b', idOf, read);
    expect(pts.map((p) => p.round)).toEqual([1, 2, 3, 4]);
    expect(pts.map((p) => p.estimated)).toEqual([false, true, true, false]);
    // probability bridged in between the real points
    expect(pts[1].probPct).toBeGreaterThan(20);
    expect(pts[2].probPct).toBeLessThan(26);
    const paths = buildOddsGraphLinePaths(pts, (p) => ({ x: p.snapIndex * 10, y: 100 - p.probPct }));
    expect(paths.solid).toBe('');
    // three bridged segments that join end to end: no gap anywhere
    const segs = paths.dashed.split('M').filter(Boolean).map((seg) => seg.trim().split(/\s+L\s+/));
    expect(segs.length).toBe(3);
    for (let i = 1; i < segs.length; i += 1) expect(segs[i][0]).toBe(segs[i - 1][1]);
    // a new-save snapshot (trackedEntries) gives a real point: no estimate
    snaps[1] = { round: 2, entries: [e('a', 32)], trackedEntries: [e('b', 19)] };
    const fixed = buildOddsGraphLinePoints(snaps, 'b', idOf, read);
    expect(fixed.map((p) => p.estimated)).toEqual([false, false, true, false]);
  });

  it('draws a line for every contender a past round lists, the user always included', () => {
    const snaps: OddsGraphSnapshotLike<E>[] = [
      { round: 1, entries: [e('old', 40), e('a', 30), e('u', 2)] },
      { round: 2, entries: [e('a', 45), e('b', 30), e('u', 2)] },
    ];
    const ids = selectOddsGraphLineIds({
      snaps,
      activeSnapIndex: 0,
      idOf,
      isUserOf: (x) => x.id === 'u',
      probOf: (x) => x.probPct,
    });
    expect(ids).toEqual(expect.arrayContaining(['old', 'a', 'b', 'u']));
    expect(ODDS_GRAPH_MAX_LINES).toBeGreaterThanOrEqual(ODDS_GRAPH_TRACK_MAX);
  });

  it('the panel draws the bridged run dashed and keeps the selected round lines in focus', () => {
    expect(oddsGraphPanelSrc).toContain('selectOddsGraphLineIds');
    expect(oddsGraphPanelSrc).toContain('buildOddsGraphLinePaths');
    expect(oddsGraphPanelSrc).toContain('strokeDasharray');
  });
});

// ── 1-3 halftime tactic ────────────────────────────────────────────────────────────────────────

const halftime = (over: Partial<LiveHalftimeState>): LiveHalftimeState =>
  ({
    phase: 'second_half',
    isUserHome: true,
    userTacticAtKickoff: 'balanced',
    streamAutoMode: false,
    fullMatchResult: { homeTactic: 'gegenpressing', awayTactic: 'counter' },
    ...over,
  }) as unknown as LiveHalftimeState;

describe('v12.59.0 a tactic changed at halftime is the tactic shown in the second half', () => {
  it('reads the played second-half tactic, not the kickoff tactic', () => {
    expect(resolveLiveBroadcastUserTactic(halftime({}))).toBe('gegenpressing');
    expect(resolveLiveBroadcastUserTactic(halftime({ isUserHome: false }))).toBe('counter');
    expect(resolveLiveBroadcastUserTactic(halftime({ phase: 'halftime' }))).toBe('balanced');
    expect(resolveLiveBroadcastUserTactic(halftime({ phase: 'first_half' }))).toBe('balanced');
    expect(resolveLiveBroadcastUserTactic(halftime({ phase: 'extra_time' }))).toBe('gegenpressing');
    expect(resolveLiveBroadcastUserTactic(halftime({ streamAutoMode: true }))).toBeNull();
    expect(resolveLiveBroadcastUserTactic(null)).toBeNull();
  });

  it('the live-sub board and the halftime locker read the current tactic', () => {
    expect(liveBroadcastSrc).toContain('tactic={override ? state.defaultTactic : userActiveTactic}');
    expect(liveBroadcastSrc).toContain('chemistry={lockerChemistry}');
    expect(liveBroadcastSrc).not.toMatch(/backdrop-blur|zoom:/);
  });
});

// ── 1-4 shared titles ──────────────────────────────────────────────────────────────────────────

let seq = 0;
function st(over: Partial<PlayerSeasonStats> & { position?: Position }): PlayerSeasonStats {
  seq += 1;
  const appearances = over.appearances ?? 30;
  const avgRating = over.avgRating ?? 6.8;
  return {
    playerId: `p${seq}`,
    playerName: `선수${seq}`,
    teamId: `t${seq % 4}`,
    teamName: 'T',
    teamShortName: 'T',
    teamPrimaryColor: '#111',
    teamSecondaryColor: '#222',
    isUserTeam: false,
    position: 'FW',
    mainPositions: ['ST'],
    ovr: 80,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals: 0,
    assists: 0,
    xgSum: 0,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: avgRating * appearances,
    avgRating,
    positionCounts: {},
    isLegend: false,
    ...over,
  };
}

function awardsFrom(players: PlayerSeasonStats[]): SeasonAwards {
  const map: Record<string, PlayerSeasonStats> = {};
  for (const p of players) map[`${p.teamId}:${p.playerId}`] = p;
  const standings = [0, 1, 2, 3].map((i) => ({ teamId: `t${i}` })) as unknown as StandingRow[];
  return computeSeasonAwards(map, standings, 38);
}

describe('v12.59.0 level on the count: the title is shared', () => {
  it('two top assist makers level on assists share the 도움왕 (no hidden goals / rating tie-break)', () => {
    const a = st({ assists: 14, goals: 2, avgRating: 7.0 });
    const b = st({ assists: 14, goals: 9, avgRating: 7.4, isUserTeam: true, teamId: 'user-club' });
    const c = st({ assists: 11, goals: 4 });
    const aw = awardsFrom([a, b, c, ...Array.from({ length: 12 }, (_, i) => st({ assists: i % 5 }))]);
    const t = getSeasonTitleWinners(aw, 'playmaker');
    expect(t.shared).toBe(true);
    expect(t.value).toBe(14);
    expect(t.winners.map((w) => w.playerId).sort()).toEqual([a.playerId, b.playerId].sort());
  });

  it('a lone leader wins alone; nobody on 0 wins the 득점왕', () => {
    const top = st({ goals: 22 });
    const aw = awardsFrom([top, st({ goals: 21 }), st({ goals: 21 })]);
    const t = getSeasonTitleWinners(aw, 'golden_boot');
    expect(t.shared).toBe(false);
    expect(t.winners.map((w) => w.playerId)).toEqual([top.playerId]);
    expect(getSeasonTitleWinners(awardsFrom([st({}), st({})]), 'golden_boot').winners).toEqual([]);
    expect(getSeasonTitleWinners(null, 'golden_boot').winners).toEqual([]);
  });

  it('the list keeps everyone level on the top count even past ten', () => {
    const tied = Array.from({ length: 12 }, () => st({ goals: 9 }));
    const aw = awardsFrom([...tied, st({ goals: 3 })]);
    expect(aw.topScorers.length).toBe(12);
    expect(getSeasonTitleWinners(aw, 'golden_boot').winners.length).toBe(12);
    expect(awardsFrom(Array.from({ length: 15 }, (_, i) => st({ goals: 15 - i }))).topScorers.length).toBe(
      SEASON_LEADERBOARD_SIZE,
    );
  });

  it('the Golden Glove is shared by every keeper on the most clean sheets', () => {
    const g1 = st({ position: 'GK', mainPositions: ['GK'], cleanSheets: 16, avgRating: 6.9 });
    const g2 = st({ position: 'GK', mainPositions: ['GK'], cleanSheets: 16, avgRating: 7.1 });
    const df = st({ position: 'DF', mainPositions: ['CB'], cleanSheets: 17 });
    const aw = awardsFrom([g1, g2, df, st({ position: 'GK', mainPositions: ['GK'], cleanSheets: 9 })]);
    const t = getSeasonTitleWinners(aw, 'golden_glove');
    expect(t.shared).toBe(true);
    expect(t.winners.map((w) => w.playerId).sort()).toEqual([g1.playerId, g2.playerId].sort());
    // an older save without goldenGloveWinners is rebuilt from the lists
    const legacy = { ...aw, goldenGloveWinners: undefined };
    expect(getSeasonTitleWinners(legacy, 'golden_glove').winners.map((w) => w.playerId).sort()).toEqual(
      [g1.playerId, g2.playerId].sort(),
    );
  });

  it('level counts share a rank on the leaderboard (1, 1, 3)', () => {
    expect(rankLeaderboardWithTies([9, 9, 7, 7, 7, 2], (x) => x)).toEqual([1, 1, 3, 3, 3, 6]);
    expect(seasonSummarySrc).toContain('rankLeaderboardWithTies');
    expect(seasonSummarySrc).toContain('title="동률 처리"');
  });
});

// ── 1-1 match record: every goal once, every goal credited ─────────────────────────────────────

const goalEv = (minute: number, teamId: string, scorerId: string, assistId?: string, extra?: Partial<MatchEvent>): MatchEvent =>
  ({
    minute,
    half: minute <= 45 ? 1 : 2,
    type: 'goal',
    teamId,
    teamShortName: teamId.toUpperCase(),
    teamColor: '#fff',
    isUserTeam: teamId === 'user-club',
    scorerId,
    scorerName: `N-${scorerId}`,
    ...(assistId ? { assistId, assistName: `N-${assistId}` } : {}),
    description: `goal ${minute}`,
    ...extra,
  }) as MatchEvent;

const row = (teamId: string, playerId: string, goals = 0, assists = 0, rating = 6.8): MatchPlayerRating => ({
  playerId,
  playerName: `N-${playerId}`,
  teamId,
  position: 'FW',
  subPosition: 'ST',
  rating,
  goals,
  assists,
  xg: 0.2,
  minutesPlayed: 90,
});

const baseResult = (events: MatchEvent[], ratings: MatchPlayerRating[], extraTime?: MatchResult['extraTime']): MatchResult =>
  ({
    homeTeamId: 'user-club',
    awayTeamId: 'opp',
    homeGoals: 0,
    awayGoals: 0,
    events,
    playerRatings: ratings,
    momPlayerId: ratings[0]?.playerId ?? '',
    momPlayerName: ratings[0]?.playerName ?? '',
    momRating: ratings[0]?.rating ?? 7,
    ...(extraTime ? { extraTime } : {}),
  }) as unknown as MatchResult;

describe('v12.59.0 match record: extra time is listed once', () => {
  it('extra time merged into events (the engine since v12.x) is not appended again', () => {
    const et = goalEv(104, 'user-club', 'u9', 'u7', { half: 2 });
    const rec = baseResult([goalEv(30, 'opp', 'o1'), goalEv(70, 'user-club', 'u9'), et], [], {
      homeEtGoals: 1,
      awayEtGoals: 0,
      etEvents: [et],
      winnerTeamId: 'user-club',
    });
    const goals = getAllMatchEvents(rec).filter((e) => e.type === 'goal');
    expect(goals).toHaveLength(3);
    expect(goals.filter((e) => e.minute === 104)).toHaveLength(1);
  });

  it('an old save with extra time in etEvents only still shows it', () => {
    const et = goalEv(112, 'opp', 'o2');
    const rec = baseResult([goalEv(30, 'opp', 'o1')], [], {
      homeEtGoals: 0,
      awayEtGoals: 1,
      etEvents: [et],
      winnerTeamId: 'opp',
    });
    expect(getAllMatchEvents(rec).filter((e) => e.type === 'goal').map((e) => e.minute)).toEqual([30, 112]);
  });

  it('two real events alike are both kept; no extra time returns the list as it is', () => {
    const a = goalEv(90, 'user-club', 'u9', undefined, { addedMinute: 2 });
    const rec = baseResult([a, { ...a }], []);
    expect(getAllMatchEvents(rec)).toBe(rec.events);
    expect(getAllMatchEvents(rec)).toHaveLength(2);
  });

  it('the readers that listed extra time twice now read it once', () => {
    for (const src of [matchDetailModalSrc, legacyEngineSrc, teamStoryEngineSrc]) {
      expect(src).toContain('getAllMatchEvents');
      expect(src).not.toMatch(/\.\.\.\s*\(?\s*[\w.]*extraTime\??\.etEvents/);
    }
  });
});

describe('v12.59.0 match record: every goal on the record is credited', () => {
  const roster = new Map<string, MatchCreditRosterEntry>([
    ['user-club:u11', { playerName: '교체 공격수', position: 'FW', subPosition: 'LW' }],
  ]);
  const rosterOf = (teamId: string, playerId: string) => roster.get(`${teamId}:${playerId}`);

  it('a live scorer the result engine had not rated gets his row, goal and rating', () => {
    const rec = baseResult(
      [goalEv(63, 'user-club', 'u11', 'u7')],
      [row('user-club', 'u7', 0, 0, 6.9), row('user-club', 'u9'), row('opp', 'o1')],
    );
    const out = reconcileMatchCreditRatings(rec, rosterOf);
    const scorer = out.playerRatings.find((r) => r.playerId === 'u11');
    expect(scorer).toMatchObject({ teamId: 'user-club', goals: 1, assists: 0, position: 'FW', subPosition: 'LW', isSub: true });
    expect(scorer!.minutesPlayed).toBe(45);
    expect(scorer!.rating).toBeGreaterThan(7);
    const assister = out.playerRatings.find((r) => r.playerId === 'u7')!;
    expect(assister.assists).toBe(1);
    expect(assister.rating).toBeCloseTo(7.6, 5);
  });

  it('an extra-time goal re-played after a touchline order moves the row to the record', () => {
    const rec = baseResult(
      [goalEv(20, 'user-club', 'u9'), goalEv(108, 'user-club', 'u7')],
      [row('user-club', 'u9', 2, 0, 8.6), row('user-club', 'u7', 0, 0, 6.6)],
    );
    const out = reconcileMatchCreditRatings(rec, rosterOf);
    expect(out.playerRatings.map((r) => [r.playerId, r.goals])).toEqual([
      ['u9', 1],
      ['u7', 1],
    ]);
    expect(out.playerRatings[0].rating).toBeCloseTo(7.5, 5);
  });

  it('a record that already agrees is left as it is; an unnamed goal never lowers a row', () => {
    const ok = baseResult([goalEv(20, 'user-club', 'u9')], [row('user-club', 'u9', 1, 0)]);
    expect(reconcileMatchCreditRatings(ok, rosterOf)).toBe(ok);
    const legacy = baseResult(
      [{ ...goalEv(20, 'user-club', 'u9'), scorerId: undefined }],
      [row('user-club', 'u9', 1, 0)],
    );
    expect(reconcileMatchCreditRatings(legacy, rosterOf).playerRatings[0].goals).toBe(1);
  });

  it('own goals credit nobody; a man nobody knows is not invented', () => {
    const rec = baseResult(
      [
        goalEv(40, 'user-club', '', undefined, { scorerId: undefined, isOwnGoal: true, ownGoalPlayerId: 'o1' }),
        goalEv(50, 'opp', 'ghost'),
      ],
      [row('user-club', 'u9'), row('opp', 'o1')],
    );
    const out = reconcileMatchCreditRatings(rec, rosterOf);
    expect(out).toBe(rec);
  });

  it('the live commit credits the record, half-time skips keep the pitch half, instant finish keeps the kickoff XI', () => {
    expect(gameContextSrc).toContain('reconcileMatchCreditRatings(\n    rawUserMatchResult,');
    expect(gameContextSrc).toContain('buildLiveMatchCreditRoster(state, season, halftime)');
    expect(gameContextSrc).toContain('firstHalfStarters: instantFirstHalfStarters, halftimeSubIds: instantHalftimeSubIds');
    expect(liveBroadcastSrc).toContain('onClick={handleSkipToHalftime}');
    const skip = liveBroadcastSrc.slice(liveBroadcastSrc.indexOf('const handleSkipToHalftime'));
    expect(skip.indexOf('applyLiveHalfOutcome(buildLiveHalfOutcome(watchedMinute')).toBeLessThan(skip.indexOf('enterHalftimeLocker()'));
  });
});
