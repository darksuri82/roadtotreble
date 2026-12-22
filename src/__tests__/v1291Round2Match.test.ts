import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { InjuryAlertModal } from '../components/common/InjuryAlertModal';
import { InjuryCoverLine } from '../components/common/InjuryCoverLine';
import { InjuryReturnToast } from '../components/common/InjuryReturnToast';
import { PitchBoard } from '../components/common/PitchBoard';
import pitchBoardSource from '../components/common/PitchBoard.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import matchDayRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import mpSquadEditorSrc from '../components/multiplayer/league/MpLeagueSquadEditor.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import squadManagerSrc from '../components/league/SquadManagerModal.tsx?raw';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { coverUnavailableStarters, listMatchFitPlayers } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createMatchdayRoomWorld } from '../engine/matchdayRoomEngine';
import { settleShootoutKickers } from '../engine/matchSubjects';
import { buildHumanMatchSetup, mpHumanClubId } from '../engine/mpLeagueEngine';
import { kickoffMpH2H, resolveMpH2HFullInstant, secondHalfMpH2H } from '../engine/mpLeagueH2H';
import type { MpH2HSideInput } from '../engine/mpLeagueH2H';
import { evaluateUnifiedTacticalMatchup } from '../engine/unifiedTacticsEngine';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import type { PlayerConditionState, PlayerInjury } from '../types/condition';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState } from '../types/game';
import type { MatchEvent, MatchResult, PenaltyKickLog, TacticId } from '../types/league';
import type { MpH2HSpec, MpLeagueHuman } from '../types/mpLeague';
import type { Player } from '../types/player';

type GameAction = Parameters<typeof gameReducer>[1];

function rngOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedRandom = (seed: number) => vi.spyOn(Math, 'random').mockImplementation(rngOf(seed));
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);

const injuryOf = (matchesRemaining: number, over: Partial<PlayerInjury> = {}): PlayerInjury => ({
  id: 'inj-test', severity: 'moderate', name: '햄스트링 부상', matchesRemaining, initialMatches: matchesRemaining,
  canPlayThrough: false, playThroughPenalty: 0, recoveryMatchesRemaining: 0, ...over,
});
const hurtCondition = (injury: PlayerInjury): PlayerConditionState => ({
  morale: 0, injury, consecutiveBenchMatches: 0, consecutiveMatchesPlayed: 0, recentGoalDrought: 0,
});
function hurt(s: GameState, injuries: Record<string, PlayerInjury>): GameState {
  const playerConditions = { ...s.season!.playerConditions };
  for (const [id, injury] of Object.entries(injuries)) playerConditions[id] = hurtCondition(injury);
  return { ...s, season: { ...s.season!, playerConditions } };
}
/** No window, talk or market stands between two matches; nobody else is out. */
function quiet(s: GameState, keepHurt: readonly string[] = []): GameState {
  const season = s.season!;
  const playerConditions = { ...season.playerConditions };
  for (const p of [...s.starters, ...s.bench]) {
    if (p && !keepHurt.includes(p.id) && playerConditions[p.id]?.injury) {
      playerConditions[p.id] = { ...playerConditions[p.id], injury: null };
    }
  }
  const next: GameState = {
    ...s,
    season: {
      ...season,
      playerConditions,
      pendingInjuryAlerts: [],
      managerEvents: { ...season.managerEvents!, activeEvent: null },
    },
  };
  return next.season!.transferMarket.isOpen ? run(next, { type: 'TRANSFER_CLOSE_WINDOW' }) : next;
}
const played = (r: MatchResult | null | undefined) =>
  new Set([
    ...(r?.playerRatings ?? []).map((x) => x.playerId),
    ...(r?.events ?? []).flatMap((e) => [e.scorerId, e.assistId]).filter((x): x is string => Boolean(x)),
  ]);
const subbedIn = (r: MatchResult | null | undefined) =>
  (r?.events ?? []).filter((e) => e.type === 'sub').map((e) => e.subInName);

let base: GameState;
let uclBase: GameState;

beforeAll(() => {
  const spy = seedRandom(4401);
  base = quiet(
    run(
      createInitialState(),
      { type: 'START_DRAFT' },
      { type: 'AUTO_COMPLETE_DRAFT' },
      { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
    ),
  );
  let end = run(base, { type: 'SKIP_TO_SEASON_END' });
  const standings = [...end.season!.standings].sort((a, b) =>
    a.teamId === USER_CLUB_ID ? -1 : b.teamId === USER_CLUB_ID ? 1 : b.points - a.points,
  );
  end = { ...end, season: { ...end.season!, standings, ucl: null, injuryReturnToasts: [] } };
  uclBase = quiet(run(end, { type: 'ENTER_UCL_MODE' }));
  spy.mockRestore();
}, 120_000);

beforeEach(() => {
  seedRandom(7);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const starOf = (s: GameState) => s.starters.findIndex((p) => p?.position === 'FW');

describe('2-newbie-1: a man who is out neither starts nor comes on', () => {
  it('nor does he talk in the locker room before kick-off: his cover sits there', () => {
    const slot = starOf(base) < 8 ? starOf(base) : 1;
    const star = base.starters[slot]!;
    const state = hurt(base, { [star.id]: injuryOf(5) });
    const world = createMatchdayRoomWorld({
      state,
      opponentClub: base.season!.clubs.find((c) => !c.isUser)!,
      opponentRoster: [],
      isHome: true,
      competitionLabel: '프리미어리그',
      roundLabel: '5라운드',
    });
    const names = world.npcs.filter((n) => n.role === 'user_starter').map((n) => n.name);
    const { covers } = coverUnavailableStarters({
      starters: state.starters, bench: state.bench, conditionMap: state.season!.playerConditions,
      formation: state.formation, managerTraitId: state.manager.traitId,
    });
    expect(names).toHaveLength(8);
    expect(names).not.toContain(star.name);
    expect(names).toContain(covers[0]!.inPlayer!.name);
  });

  it('one-match skips: a bench man starts for him, the hurt bench man stays off, my own eleven is kept', () => {
    const slot = starOf(base);
    const star = base.starters[slot]!;
    const benchOut = base.bench.find((p) => p && p.position === 'FW') ?? base.bench.find((p) => p && p.position !== 'GK')!;
    let subs = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      seedRandom(seed * 31);
      const s = hurt(base, { [star.id]: injuryOf(5), [benchOut!.id]: injuryOf(4) });
      const next = run(s, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
      const last = next.season!.lastUserMatch!;
      const men = played(last);
      expect(men.size).toBeGreaterThanOrEqual(11);
      expect(men.has(star.id)).toBe(false);
      expect(men.has(benchOut!.id)).toBe(false);
      expect(subbedIn(last)).not.toContain(star.name);
      expect(subbedIn(last)).not.toContain(benchOut!.name);
      subs += subbedIn(last).length;
      expect(next.starters[slot]?.id).toBe(star.id);
      const note = next.season!.injuryReturnToasts!.find((t) => t.playerId === star.id)!;
      expect(note.kind).toBe('cover');
      expect(base.bench.some((p) => p?.name === note.coverName)).toBe(true);
      expect(men.has(base.bench.find((p) => p?.name === note.coverName)!.id)).toBe(true);
      // the match served one of his five
      expect(next.season!.playerConditions![star.id].injury!.matchesRemaining).toBe(4);
    }
    expect(subs).toBeGreaterThan(0);
  }, 60_000);

  it('a man fit to play through a small knock still starts', () => {
    const star = base.starters[starOf(base)]!;
    const s = hurt(base, { [star.id]: injuryOf(2, { severity: 'minor', canPlayThrough: true, playThroughPenalty: -3 }) });
    const next = run(s, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    expect(played(next.season!.lastUserMatch).has(star.id)).toBe(true);
    expect((next.season!.injuryReturnToasts ?? []).some((t) => t.kind === 'cover')).toBe(false);
  });

  it('no keeper on the bench: the hurt keeper plays and the notice says so (never a blocked match)', () => {
    const gk = base.starters[0]!;
    const noKeeper: GameState = { ...base, bench: base.bench.map((p) => (p?.position === 'GK' ? null : p)) };
    const next = run(hurt(noKeeper, { [gk.id]: injuryOf(3) }), { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    expect(next.season!.currentRound).toBe(base.season!.currentRound + 1);
    expect(played(next.season!.lastUserMatch).has(gk.id)).toBe(true);
    expect(next.season!.injuryReturnToasts!.find((t) => t.playerId === gk.id)!.coverName).toBeNull();
    // the whole bench hurt as well
    const all = Object.fromEntries(base.bench.flatMap((p) => (p ? [[p.id, injuryOf(9)]] : [])));
    const star = base.starters[starOf(base)]!;
    const worst = run(hurt(base, { ...all, [star.id]: injuryOf(9) }), { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    expect(worst.season!.currentRound).toBe(base.season!.currentRound + 1);
    expect(subbedIn(worst.season!.lastUserMatch).filter((n) => base.bench.some((p) => p?.name === n))).toEqual([]);
  });

  it('every fast road of a season (rounds, cup, next window, season end) leaves him out', () => {
    const star = base.starters[starOf(base)]!;
    const benchOut = base.bench.find((p) => p && p.position !== 'GK')!;
    const out = { [star.id]: injuryOf(90, { severity: 'severe' }), [benchOut.id]: injuryOf(90, { severity: 'severe' }) };
    const keep = Object.keys(out);
    let s = hurt(base, out);
    for (let i = 0; i < 8; i += 1) {
      s = quiet(run(s, { type: 'SIMULATE_ONE_FAST_ROUND', payload: { stopAtTransfer: false } }), keep);
      s = quiet(run(s, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' }), keep);
    }
    s = quiet(run(s, { type: 'SIMULATE_TO_NEXT_TRANSFER' }), keep);
    s = run(s, { type: 'SKIP_TO_SEASON_END' });
    expect(s.phase).toBe('season_end');
    for (const id of keep) {
      expect(s.season!.allPlayerStats[id]?.appearances ?? 0).toBe(0);
      expect(s.season!.cupPlayerStats?.[id]?.appearances ?? 0).toBe(0);
    }
  }, 60_000);

  it('2D match: the cover kicks off, nobody who is out can be sent on, the saved eleven comes back', () => {
    const slot = starOf(base);
    const star = base.starters[slot]!;
    const benchOutIdx = base.bench.findIndex((p) => p && p.position === 'MF');
    const benchOut = base.bench[benchOutIdx]!;
    const s = hurt(base, { [star.id]: injuryOf(5), [benchOut.id]: injuryOf(5) });
    const live = run(s, { type: 'START_LIVE_MATCH' });
    expect(live.starters.some((p) => p?.id === star.id)).toBe(false);
    expect(live.starters.filter(Boolean)).toHaveLength(11);
    expect(live.season!.injuryReturnToasts!.some((t) => t.kind === 'cover' && t.playerId === star.id)).toBe(true);
    const half = run(live, { type: 'ENTER_HALFTIME_LOCKER' });
    const outBench = half.bench.findIndex((p) => p?.id === benchOut.id);
    const swapped = run(half, {
      type: 'SWAP_SQUAD_POSITIONS',
      payload: { from: { area: 'bench', index: outBench }, to: { area: 'starter', index: 6 } },
    });
    expect(swapped.starters.some((p) => p?.id === benchOut.id)).toBe(false);
    const done = run(live, { type: 'COMMIT_LIVE_MATCH' });
    expect(done.season!.liveHalftime ?? null).toBeNull();
    expect(done.starters.map((p) => p?.id)).toEqual(base.starters.map((p) => p?.id));
    const men = played(done.season!.lastUserMatch);
    expect(men.has(star.id)).toBe(false);
    expect(men.has(benchOut.id)).toBe(false);
  });

  it('UCL: the one-match skip and every multi-match skip leave him out, and he is back once fit', () => {
    const star = uclBase.starters[starOf(uclBase)]!;
    const benchOut = uclBase.bench.find((p) => p && p.position !== 'GK' && p.id !== star.id)!;
    const s = hurt(uclBase, { [star.id]: injuryOf(90), [benchOut.id]: injuryOf(90) });
    const before = uclBase.season!.userUclMatchHistory.length;
    const roads: [string, GameAction[]][] = [
      ['one', [{ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }]],
      ['league phase', [{ type: 'SIMULATE_UCL_LEAGUE_PHASE_TO_END' }, { type: 'SIMULATE_UCL_TO_END' }]],
      ['skip', [{ type: 'SKIP_UCL_TO_FINAL_SUMMARY' }]],
      ['finish', [{ type: 'FINISH_UCL_TO_SUMMARY' }]],
    ];
    for (const [name, actions] of roads) {
      const end = actions.reduce((acc, a) => {
        const next = run(acc, a);
        return { ...next, season: { ...next.season!, pendingInjuryAlerts: [] } };
      }, s);
      const matches = end.season!.userUclMatchHistory.slice(before);
      expect(matches.length, name).toBeGreaterThanOrEqual(name === 'one' ? 1 : 8);
      for (const m of matches) {
        expect(played(m).has(star.id), name).toBe(false);
        expect(played(m).has(benchOut.id), name).toBe(false);
      }
      expect(new Set(matches.map((m) => `${m.competitionLabel}|${m.homeTeamId}|${m.awayTeamId}`)).size, name).toBe(matches.length);
    }
    const short = run(hurt(uclBase, { [star.id]: injuryOf(2) }), { type: 'SIMULATE_UCL_LEAGUE_PHASE_TO_END' });
    const eight = short.season!.userUclMatchHistory.slice(before);
    expect(eight).toHaveLength(8);
    expect(short.season!.ucl!.leaguePhaseRound).toBe(8);
    expect(eight.slice(0, 2).some((m) => played(m).has(star.id))).toBe(false);
    expect(played(eight[2]).has(star.id)).toBe(true);
    const table = short.season!.ucl!.standings.find((r) => r.teamId === USER_CLUB_ID)!;
    expect(table.played).toBe(8);
  }, 60_000);

  it('with everybody fit the lineup, the bench and the tactics are handed on untouched', () => {
    const params = {
      starters: base.starters, bench: base.bench, conditionMap: {}, formation: base.formation, managerTraitId: base.manager.traitId,
    };
    const lineup = coverUnavailableStarters(params);
    expect(lineup.starters).toBe(base.starters);
    expect(lineup.bench).toBe(base.bench);
    expect(lineup.covers).toEqual([]);
    expect(listMatchFitPlayers(base.bench, {})).toEqual(base.bench.filter(Boolean));
  });
});

describe('2-newbie-1: multiplayer', () => {
  const byPos = (pos: string) => ACTIVE_PLAYERS.filter((p) => p.position === pos);
  const [GK, DF, MF, FW] = ['GK', 'DF', 'MF', 'FW'].map(byPos);
  const xiOf = (o: number): Player[] => [GK[o * 2], ...DF.slice(o * 6, o * 6 + 4), ...MF.slice(o * 6, o * 6 + 3), ...FW.slice(o * 6, o * 6 + 3)];
  const benchOf = (o: number): Player[] => [GK[o * 2 + 1], DF[o * 6 + 4], MF[o * 6 + 3], FW[o * 6 + 3], FW[o * 6 + 4]];
  const human = (i: number): MpLeagueHuman => ({
    playerId: `p${i + 1}`, clubId: mpHumanClubId(i), nickname: `감독${i + 1}`, avatar: DEFAULT_MANAGER_AVATAR,
    profile: { name: `FC 친구${i + 1}`, shortName: `F${i + 1}`, primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' },
    managerTraitId: 'big_game_hunter',
  });
  const side = (i: number): MpH2HSideInput => ({
    human: human(i), formation: '4-3-3', tactic: 'balanced', starters: xiOf(i), bench: benchOf(i), teamMorale: 0,
  });
  const spec: MpH2HSpec = {
    key: 'r1', ctx: 'league', label: '리그 1R 맞대결', homeClubId: mpHumanClubId(0), awayClubId: mpHumanClubId(1),
    round: 1, knockout: false, speed: 2,
  } as MpH2HSpec;
  const star = xiOf(0)[10];
  const guestStar = xiOf(1)[9];
  const benchOut = benchOf(0)[2];
  const conditions = {
    [star.id]: hurtCondition(injuryOf(3)),
    [guestStar.id]: hurtCondition(injuryOf(3)),
    [benchOut.id]: hurtCondition(injuryOf(3)),
  };
  const out = [star, guestStar, benchOut];

  it('against another club the hurt bench man is not on the match bench', () => {
    const setup = buildHumanMatchSetup({
      human: human(0),
      squad: { managerTraitId: 'big_game_hunter', formation: '4-3-3', tactic: 'balanced', starters: xiOf(0), bench: benchOf(0) },
      conditions, teamMorale: 0, competition: 'league',
    });
    const ids = [...setup.ctx.starters, ...(setup.ctx.bench ?? [])].map((p) => p.id);
    for (const p of [star, benchOut]) expect(ids).not.toContain(p.id);
    expect(setup.rawBench.map((p) => p.id)).toContain(star.id);
  });

  it('friend against friend: both sides kick off without the men who are out and both screens read that lineup', () => {
    const match = kickoffMpH2H({ spec, seasonKey: 's', home: side(0), away: side(1), conditions, rng: rngOf(5) });
    expect(match.hostStarters).toHaveLength(11);
    expect(match.hostStarters.map((p) => p.id)).not.toContain(star.id);
    expect(match.guestStarters.map((p) => p.id)).not.toContain(guestStar.id);
    expect(match.hostFirstHalfStarters).toEqual(match.hostStarters);
    // the same step played again (host reload) is the same match
    const again = kickoffMpH2H({ spec, seasonKey: 's', home: side(0), away: side(1), conditions, rng: rngOf(5) });
    expect(again.hostStarters).toEqual(match.hostStarters);
    expect(again.liveHalftime.firstHalfEvents).toEqual(match.liveHalftime.firstHalfEvents);

    // an old screen that still sends the hurt man on at the break: the man he replaced stays
    const starters = [...match.hostStarters];
    const bench = [...match.hostBench];
    const idx = bench.findIndex((p) => p.id === benchOut.id);
    const leaving = starters[6];
    starters[6] = bench[idx];
    bench[idx] = leaving;
    const second = secondHalfMpH2H({
      spec, match, conditions, rng: rngOf(6),
      home: { ...side(0), starters, bench },
      away: { ...side(1), starters: match.guestStarters, bench: match.guestBench },
    });
    expect(second.hostStarters.map((p) => p.id)).toContain(leaving.id);
    expect(second.hostHalftimeSubIds).toEqual([]);
  });

  it('an agreed skip of the whole match never uses them, whatever the seed', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const done = resolveMpH2HFullInstant({ spec, seasonKey: 's', home: side(0), away: side(1), conditions, rng: rngOf(seed) });
      const men = played(done.finalResult);
      for (const p of out) {
        expect(men.has(p.id), `seed ${seed} ${p.name}`).toBe(false);
        expect(subbedIn(done.finalResult)).not.toContain(p.name);
      }
      expect(done.hostHalftimeSubIds).toEqual([]);
    }
  });
});

describe('2-code-3: the shoot-out', () => {
  const byPos = (pos: string) => ACTIVE_PLAYERS.filter((p) => p.position === pos);
  const xi = [byPos('GK')[0], ...byPos('DF').slice(0, 4), ...byPos('MF').slice(0, 3), ...byPos('FW').slice(0, 3)];
  const bench = [byPos('DF')[4], byPos('MF')[3], byPos('FW')[3]];
  const sub = (minute: number, out: Player, inn: Player): MatchEvent => ({
    minute, half: minute > 45 ? 2 : 1, type: 'sub', teamId: 'mine', description: '교체',
    subOutName: out.name, subInName: inn.name,
  });
  const kick = (man: Player, round: number): PenaltyKickLog => ({
    round, teamId: 'mine', teamShortName: 'MIN', kickerName: man.name, scored: true, homeScoreAfter: round, awayScoreAfter: round,
  });
  const names = (told: MatchEvent[], order: Player[]) =>
    settleShootoutKickers(
      order.map((m, i) => kick(m, i + 1)), told, [{ teamId: 'mine', lineup: xi, squad: bench }],
    ).map((k) => k.kickerName);

  it('nobody kicks twice before every man left on the pitch has kicked once', () => {
    const order = [...xi.slice(1).reverse(), xi[0]];
    const sentOff: MatchEvent = {
      minute: 70, half: 2, type: 'red', teamId: 'mine', description: '퇴장', scorerId: xi[8].id, scorerName: xi[8].name,
    };
    const cases: MatchEvent[][] = [
      [],
      [sub(60, xi[10], bench[2])],
      // the man who came on was taken off again: nobody holds the first kicker's place by name
      [sub(60, xi[10], bench[2]), sub(75, bench[2], bench[1]), sub(80, xi[5], bench[0])],
      [sentOff],
      [sentOff, sub(75, xi[10], bench[2])],
    ];
    for (const told of cases) {
      const left = 11 - told.filter((e) => e.type === 'red').length;
      const got = names(told, order);
      expect(new Set(got.slice(0, left)).size).toBe(left);
      for (const e of told) if (e.subOutName) expect(got).not.toContain(e.subOutName);
      if (left < 11) expect(got).not.toContain(xi[8].name);
    }
    expect(names([], order)).toEqual(order.map((p) => p.name));
    // a second turn starts over with the same men
    expect(names([], [...order, ...order.slice(0, 3)])).toEqual([...order, ...order.slice(0, 3)].map((p) => p.name));
  });
});

describe('screens', () => {
  it('2-newbie-7: a zone lists every rating its verdict is made of', () => {
    const inputOf = (tactic: TacticId, o: number) => {
      const starters = [
        ACTIVE_PLAYERS.filter((p) => p.position === 'GK')[o],
        ...ACTIVE_PLAYERS.filter((p) => p.position === 'DF').slice(o * 5, o * 5 + 4),
        ...ACTIVE_PLAYERS.filter((p) => p.position === 'MF').slice(o * 5, o * 5 + 3),
        ...ACTIVE_PLAYERS.filter((p) => p.position === 'FW').slice(o * 5, o * 5 + 3),
      ];
      return { starters, formation: '4-3-3' as const, tactic, managerTraitId: null };
    };
    for (const [a, b] of [['wingplay', 'possession'], ['gegenpressing', 'counter'], ['balanced', 'balanced']] as [TacticId, TacticId][]) {
      const m = evaluateUnifiedTacticalMatchup(inputOf(a, 0), inputOf(b, 3));
      const flanks = m.zones.find((z) => z.id === 'flanks')!;
      for (const v of [m.myProfile.flankAttack, m.oppProfile.flankDefense, m.oppProfile.flankAttack, m.myProfile.flankDefense]) {
        expect(flanks.detail).toContain(String(v));
      }
      for (const z of m.zones) {
        const [mine, theirs, theirAttack, myCover] = (z.detail.split('전술 상성')[0].match(/\d+/g) ?? []).map(Number);
        const clash = Number(/전술 상성 ([+-]?[\d.]+)/.exec(z.detail)?.[1] ?? 0);
        if (z.id === 'flanks') {
          expect(Math.abs((mine - theirs - (theirAttack - myCover)) * 0.72 + clash - z.delta)).toBeLessThan(0.21);
        }
        if (z.id !== 'midfield') expect(myCover).toBeDefined();
      }
    }
  });

  const render = (node: Parameters<typeof createElement>[2]) =>
    renderToStaticMarkup(createElement(GameProvider, null, node));

  function modalFor(playerId: string, isStarter: boolean, slot: number | null) {
    const player = [...base.starters, ...base.bench].find((p) => p?.id === playerId)!;
    const injury = injuryOf(5);
    const chemistry = calculateChemistry(base.formation, base.starters, 'balanced', base.manager.traitId);
    const xi = base.starters.filter((p): p is Player => p !== null);
    return render(
      createElement(InjuryAlertModal, {
        alerts: [{
          playerId, playerName: player.name, position: player.position, mainPosition: player.mainPositions[0], ovr: player.ovr,
          injury, isStarter, starterSlotIndex: slot, nationality: player.nationality, nationalityCode: player.nationalityCode,
        }],
        formation: base.formation, starters: base.starters, bench: base.bench, chemistry,
        ratings: calculateTeamRatings(base.formation, xi, chemistry.total, base.manager.traitId, chemistry.slotSynergies),
        managerTraitId: base.manager.traitId, conditionMap: { [playerId]: hurtCondition(injury) },
        onSwapSlots: () => {}, onConfirmClose: () => {},
      }),
    );
  }

  it('2-newbie-1: both pre-match rooms and the multiplayer squad editor say who starts for the man who is out', () => {
    const star = base.starters[starOf(base)]!;
    const line = (conditionMap: Record<string, PlayerConditionState>) =>
      renderToStaticMarkup(
        createElement(InjuryCoverLine, {
          formation: base.formation, starters: base.starters, bench: base.bench, managerTraitId: base.manager.traitId, conditionMap,
        }),
      ).replace(/<[^>]+>/g, '');
    expect(line({})).toBe('');
    expect(line({ [star.id]: hurtCondition(injuryOf(2)) })).toMatch(new RegExp(`^${star.name} 결장 · \\S+ .+ 선발$`));
    for (const src of [matchDayRoomSrc, mpSquadEditorSrc]) expect(src).toContain('<InjuryCoverLine');
    for (const src of [seasonDashboardSrc, uclDashboardSrc]) expect(src).toContain('conditionByPlayerId={season.playerConditions}');
  });

  it('2-newbie-12: a hurt bench man is told as a bench man, a hurt starter with who starts for him', () => {
    const benchHtml = modalFor(base.bench.find((p) => p && p.position !== 'GK')!.id, false, null);
    expect(benchHtml).toContain('벤치 선수');
    expect(benchHtml).toContain('5경기 뒤 회복합니다. 바꿀 선발은 없습니다.');
    expect(benchHtml).not.toContain('벤치로 뺌');
    expect(benchHtml).not.toContain('원래 자리로');
    const slot = starOf(base);
    const starterHtml = modalFor(base.starters[slot]!.id, true, slot);
    expect(starterHtml).toContain('벤치로 빼 두면 5경기 뒤 원래 자리로 돌아옵니다');
    expect(starterHtml).toMatch(/그대로 닫으면 [^<]+ 대신 [^<]+ 선발로 뜁니다/);
  });

  it('the notice after a match names the man who is out and the man who started', () => {
    const html = renderToStaticMarkup(
      createElement(InjuryReturnToast, {
        toasts: [
          { id: 'a', kind: 'cover', playerId: 'x', playerName: '흐라벤베르흐', slotLabel: 'CM', coverName: '케시에' },
          { id: 'b', kind: 'cover', playerId: 'y', playerName: '쿠르투아', slotLabel: 'GK', coverName: null },
          { id: 'c', playerId: 'z', playerName: '음바페', slotLabel: 'LW' },
        ],
        onDismiss: () => {},
      }),
    ).replace(/<[^>]+>/g, '');
    expect(html).toContain('흐라벤베르흐 결장 · CM 케시에 선발');
    expect(html).toContain('쿠르투아 부상 출전 · 대신 뛸 벤치 선수 없음');
    expect(html).toContain('음바페 부상 회복 · LW 선발로 돌아왔습니다');
  });

  it('2-newbie-11: the rating breakdown of a man who is out adds up on screen', () => {
    const slot = starOf(base);
    const star = base.starters[slot]!;
    const chemistry = calculateChemistry(base.formation, base.starters, 'balanced', base.manager.traitId);
    const html = render(
      createElement(PitchBoard, {
        formation: base.formation, starters: base.starters, bench: base.bench, chemistry, managerTraitId: base.manager.traitId,
        selectedSlot: { area: 'starter', index: slot }, conditionByPlayerId: { [star.id]: hurtCondition(injuryOf(5)) },
        isolateFromGameContext: true,
      }),
    );
    expect(html).toContain('내역');
    // the penalty itself (-10) is printed, not a word in the number column
    expect(pitchBoardSource).toContain("{selectedOvrBr.isUnavailableInjured ? '부상 · 출전 불가' : '부상 · 회복'}");
    expect(pitchBoardSource).not.toContain("? '출전 불가'");
    expect(pitchBoardSource.match(/>\{selectedOvrBr\.injuryPenalty\}</g)).toHaveLength(2);
  });

  it('2-newbie-3 · 4 · 18: recommended buttons keep their text, the menu stays in view, the card labels its numbers', () => {
    for (const src of [liveBroadcastSrc, matchDayRoomSrc, squadManagerSrc]) {
      expect(src).toMatch(/absolute right-0 top-0 text-\[10px\] leading-none text-amber-300">★<\/span>/);
      expect(src).not.toMatch(/mr-0\.5 text-amber-300">추천</);
    }
    expect(liveBroadcastSrc).toMatch(/ref=\{headerMoreRef\} className="relative ml-auto sm:hidden"/);
    expect(liveBroadcastSrc).toMatch(/체력\{' '\}\s*\{rec\.outStaminaPct\}% · OVR \{rec\.outPlayer\.ovr\}/);
    expect(liveBroadcastSrc).toContain('{rec.inPlayer.name} OVR {rec.inPlayer.ovr}');
  });
});
