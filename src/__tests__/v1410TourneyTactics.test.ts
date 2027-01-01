import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import type { LiveMatchBroadcastOverride } from '../components/league/LiveMatchBroadcast';
import { MatchDayTacticsRoom } from '../components/league/MatchDayTacticsRoom';
import {
  applyLiveSub,
  applyPitchPeriod,
  applyTouchlineOrder,
  buildKnockoutTie,
  buildUserSide,
  changeShape,
  enterEtHalftime,
  enterExtraTimeBreak,
  enterHalftime,
  finishLiveMatch,
  opponentPlanNow,
  opponentRolePlan,
  opponentRosterNow,
  pickBestLineup,
  playUserTieInstantly,
  startEtSecondHalf,
  startExtraTime,
  startLiveMatch,
  startSecondHalf,
} from '../components/tourney/knockoutMatch';
import roomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import { PlayerTacticsPanel } from '../components/tactics/PlayerTacticsPanel';
import { TourneyMatchRoom } from '../components/tourney/TourneyMatchRoom';
import { buildCareerSquad, buildHallOfFameSquad } from '../components/tourney/tourneySquad';
import { useKnockoutLiveMatch } from '../components/tourney/useKnockoutLiveMatch';
import * as aiPlan from '../engine/aiPlayerTacticsEngine';
import { LIVE_PERIOD_END_MINUTE } from '../engine/liveResolveMerge';
import * as matchEngine from '../engine/matchEngine';
import { createTourneyRun, createTourneySetup, resolveTourneyTeam } from '../engine/mixedTournamentEngine';
import { parseTourneyRun } from '../engine/mixedTournamentSave';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState } from '../types/game';
import type { MatchResult } from '../types/league';
import type { HallOfFameEntry } from '../types/legacy';
import type { TourneyLiveSave, TourneyRun, TourneySquad } from '../types/mixedTournament';
import type { Player } from '../types/player';
import { createDefaultPlayerTacticsConfig, getFocalFamiliarityKey, getRoleFamiliarityKey } from '../types/tactics';
import type { PlayerTacticsConfig } from '../types/tactics';

// the engine plays as it does; what a stage hands it can be read back
vi.mock('../engine/matchEngine', async (original) => {
  const engine = await original<typeof matchEngine>();
  const watched = [
    'simulateMatch',
    'simulateFirstHalf',
    'simulateSecondHalf',
    'resimulateRemainingFirstHalf',
    'resimulateRemainingSecondHalf',
    'resimulateRemainingExtraTime',
    'simulateExtraTimeFirstHalf',
    'simulateExtraTimeSecondHalfAndPenalties',
    'simulateExtraTimeAndPenalties',
    'settleExtraTimeAfterPlay',
  ] as const;
  return { ...engine, ...Object.fromEntries(watched.map((name) => [name, vi.fn(engine[name] as () => unknown)])) };
});
vi.mock('../engine/aiPlayerTacticsEngine', async (original) => {
  const engine = await original<typeof aiPlan>();
  return { ...engine, buildAiPlayerTacticsConfig: vi.fn(engine.buildAiPlayerTacticsConfig) };
});

function squadOf(over: Partial<TourneySquad> = {}): TourneySquad {
  const team = resolveTourneyTeam('hist-1314-juventus')!;
  return {
    source: 'draft',
    sourceLabel: '새로 뽑은 팀',
    userClub: { name: '테스트 FC', shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' },
    manager: { name: '김감독', avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka', rerollsRemaining: 0, hasSpun: true },
    formation: team.club.formation,
    defaultTactic: 'possession',
    starters: team.starters,
    bench: team.bench.slice(0, 5),
    ...over,
  } as TourneySquad;
}

/** three roles, a core axis, three takers and a substitution plan */
function ordersFor(starters: readonly Player[]): PlayerTacticsConfig {
  const plan = aiPlan.buildAiPlayerTacticsConfig({
    starters: [...starters],
    formation: resolveTourneyTeam('hist-1314-juventus')!.club.formation,
    tactic: 'possession',
    managerOvr: 90,
    managerTraitId: 'tiki_taka',
  }).config;
  expect(plan.individualRoles).toHaveLength(3);
  expect(plan.focalPoint).toBeTruthy();
  return {
    ...plan,
    setPieceTakers: { penaltyPlayerId: starters[2].id, directFkPlayerId: starters[7].id, cornerFkPlayerId: starters[8].id },
    substitutionPolicy: { frequency: 'aggressive', priority: 'stamina', protectedPlayerIds: [starters[10].id] },
  };
}

const runWith = (seed: string, over: Partial<TourneySquad> = {}, attempt = 1): TourneyRun =>
  createTourneyRun({
    setup: createTourneySetup({ themeId: 'century_mix', seed }, '2026-12-21', false),
    squad: squadOf(over),
    runId: `r-${seed}`,
    attempt,
  });

function told(seed: string, attempt = 1) {
  const { starters } = squadOf();
  const playerTactics = ordersFor(starters);
  const teamStyle = { width: 1 };
  const roleFamiliarity = {
    [getRoleFamiliarityKey(playerTactics.individualRoles[0].playerId, playerTactics.individualRoles[0].roleId)]: 96,
  };
  return { run: runWith(seed, { playerTactics, teamStyle, roleFamiliarity }, attempt), playerTactics, teamStyle, roleFamiliarity };
}

const calls = (name: string) => vi.mocked((matchEngine as unknown as Record<string, () => unknown>)[name]).mock.calls as unknown[][];
/** the user's side as the stage handed it over last */
const lastContext = (name: string) => {
  const seen = calls(name).at(-1)!;
  const find = (v: unknown): Record<string, unknown> | null => {
    if (!v || typeof v !== 'object') return null;
    for (const [key, inner] of Object.entries(v as Record<string, unknown>)) {
      if (/userContext|userCtx/i.test(key) && inner) return inner as Record<string, unknown>;
    }
    return null;
  };
  return seen.map(find).find(Boolean) ?? (seen.find((v) => v && typeof v === 'object' && 'playerTactics' in v) as Record<string, unknown>);
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('v14.1 what a team brings to the tournament', () => {
  const season = (): GameState => {
    let s = gameReducer(createInitialState(), { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    return gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  };

  it("the season's team keeps its roles, takers, style and familiarity, as a copy", () => {
    const s = season();
    const men = s.starters as Player[];
    const playerTactics = ordersFor(men);
    const roleKey = getRoleFamiliarityKey(men[3].id, playerTactics.individualRoles[0].roleId);
    const focalKey = getFocalFamiliarityKey(playerTactics.focalPoint!.playerId, playerTactics.focalPoint!.mode);
    const career: GameState = {
      ...s,
      playerTactics,
      teamStyle: { width: 1 },
      season: { ...s.season!, roleFamiliarity: { [roleKey]: 91, [focalKey]: 88, 'role:sold-long-ago:line_breaker_st': 100 } },
    };
    const before = JSON.stringify(career);
    const squad = buildCareerSquad(career)!;
    expect(squad.playerTactics).toEqual(playerTactics);
    expect(squad.teamStyle).toEqual({ width: 1 });
    expect(squad.roleFamiliarity).toEqual({ [roleKey]: 91, [focalKey]: 88 });
    squad.playerTactics!.individualRoles.length = 0;
    squad.roleFamiliarity![roleKey] = 0;
    expect(JSON.stringify(career)).toBe(before);
  });

  it('a season with nothing set, and a team of the hall of fame, start empty', () => {
    const s = season();
    const record = {
      id: 'h1',
      kind: 'season',
      seasonLabel: '2025-26',
      completedAt: '2026-11-01T00:00:00.000Z',
      userClub: s.userClub,
      managerName: '한감독',
      managerTraitId: 'tiki_taka',
      formation: s.formation,
      tactic: 'possession',
      starters: s.starters,
      bench: s.bench,
      playerTactics: ordersFor(s.starters as Player[]),
    } as unknown as HallOfFameEntry;
    for (const squad of [buildCareerSquad(s)!, buildHallOfFameSquad(record)!]) {
      for (const key of ['playerTactics', 'teamStyle', 'roleFamiliarity']) expect(squad).not.toHaveProperty(key);
    }
  });
});

describe('v14.1 the save', () => {
  it('brings everything back, and reads a run from before as it was', () => {
    const { run, playerTactics, teamStyle, roleFamiliarity } = told('save1');
    const back = parseTourneyRun(JSON.stringify(run))!;
    expect(back.squad).toMatchObject({ playerTactics, teamStyle, roleFamiliarity });
    const old = parseTourneyRun(JSON.stringify(runWith('save1')))!;
    for (const key of ['playerTactics', 'teamStyle', 'roleFamiliarity']) expect(old.squad).not.toHaveProperty(key);
    const live = startLiveMatch(runWith('save1'))!;
    expect(parseTourneyRun(JSON.stringify({ ...runWith('save1'), live }))!.live).not.toHaveProperty('playerTactics');
  });

  it('drops only what is broken', () => {
    const { run, playerTactics } = told('save2');
    const read = (squad: Record<string, unknown>) =>
      parseTourneyRun(JSON.stringify({ ...run, squad: { ...run.squad, ...squad } }))!.squad;
    expect(read({ playerTactics: 7, teamStyle: 'x', roleFamiliarity: [1] })).toMatchObject({ starters: run.squad.starters });
    expect(read({ playerTactics: 7 })).not.toHaveProperty('playerTactics');
    expect(read({ teamStyle: { width: 'wide' } })).not.toHaveProperty('teamStyle');
    expect(read({ roleFamiliarity: { 'role:nobody:line_breaker_st': 90, x: 'y' } })).not.toHaveProperty('roleFamiliarity');
    const foreign = read({
      playerTactics: { ...playerTactics, individualRoles: [{ playerId: 'nobody', roleId: 'line_breaker_st' }, ...playerTactics.individualRoles.slice(0, 2)] },
    });
    expect(foreign.playerTactics!.individualRoles).toEqual(playerTactics.individualRoles.slice(0, 2));
  });

  it('a match in progress keeps the role of a man who was taken off', () => {
    const { run } = told('save3');
    const tie = buildKnockoutTie(run)!;
    let live = startSecondHalf(tie, enterHalftime(tie, startLiveMatch(run)!), 'possession');
    const off = live.playerTactics!.individualRoles[0].playerId;
    const on = live.bench.find((p) => p.position !== 'GK')!.id;
    live = applyLiveSub(tie, live, { minute: 60, subs: [{ outPlayerId: off, inPlayerId: on }] });
    expect(live.starters.map((p) => p.id)).not.toContain(off);
    expect(live.playerTactics!.individualRoles.map((r) => r.playerId)).toContain(off);
    const back = parseTourneyRun(JSON.stringify({ ...run, live }))!.live!;
    expect(back.playerTactics).toEqual(live.playerTactics);
  });
});

describe('v14.1 the match plays what was told', () => {
  const throughEverything = (run: TourneyRun) => {
    const tie = buildKnockoutTie(run)!;
    let live = startLiveMatch(run)!;
    live = applyTouchlineOrder(tie, live, { minute: 20, directives: { tempo: 'all_out', manMark: null } });
    live = startSecondHalf(tie, enterHalftime(tie, live), 'possession');
    live = applyTouchlineOrder(tie, live, { minute: 70, directives: { tempo: 'balanced', manMark: null } });
    const h = live.halftime;
    // level after 90 minutes, so that every later stage is played too
    const level = { ...h.fullMatchResult!, homeGoals: 1, awayGoals: 1 } as MatchResult;
    live = { ...live, halftime: { ...h, fullMatchResult: level } } as TourneyLiveSave;
    live = startExtraTime(tie, enterExtraTimeBreak(tie, live), 'possession');
    live = startEtSecondHalf(tie, enterEtHalftime(tie, live), 'possession');
    return { tie, live };
  };

  it('at every stage, with the style and the familiarity', () => {
    const { run, playerTactics, teamStyle, roleFamiliarity } = told('stages');
    playUserTieInstantly(run);
    expect(lastContext('simulateMatch')).toMatchObject({ playerTactics, teamStyle, roleFamiliarity });
    throughEverything(run);
    for (const stage of [
      'simulateFirstHalf',
      'resimulateRemainingFirstHalf',
      'simulateSecondHalf',
      'resimulateRemainingSecondHalf',
      'simulateExtraTimeFirstHalf',
      'simulateExtraTimeSecondHalfAndPenalties',
    ]) {
      expect(calls(stage).length, stage).toBeGreaterThan(0);
      expect(lastContext(stage), stage).toMatchObject({ playerTactics, teamStyle });
      expect((lastContext(stage).roleFamiliarity as object) ?? {}, stage).toMatchObject(roleFamiliarity);
    }
  });

  it('without a throw of the dice, the same twice, and other than with nothing told', () => {
    const { run } = told('dice');
    vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random during a tournament match');
    });
    expect(playUserTieInstantly(run)).toEqual(playUserTieInstantly(run));
    const { tie, live } = throughEverything(run);
    expect(finishLiveMatch(tie, live)).toEqual(finishLiveMatch(tie, live));
    const xg = (r: TourneyRun) => playUserTieInstantly(r).homeXg;
    const seeds = ['a1', 'a2', 'a3', 'a4'];
    expect(seeds.map((s) => xg(told(s).run))).not.toEqual(seeds.map((s) => xg(runWith(s))));
  });

  it('nothing told plays as an empty sheet does', () => {
    const empty = createDefaultPlayerTacticsConfig();
    for (const seed of ['e1', 'e2', 'e3']) {
      const bare = playUserTieInstantly(runWith(seed));
      expect(playUserTieInstantly(runWith(seed, { playerTactics: null, teamStyle: null, roleFamiliarity: null }))).toEqual(bare);
      expect(playUserTieInstantly(runWith(seed, { playerTactics: empty }))).toMatchObject({ homeGoals: bare.homeGoals, awayGoals: bare.awayGoals });
    }
  });

  it('the chosen man takes the first penalty of a shoot-out', () => {
    const { run, playerTactics } = told('pens');
    const { tie, live } = throughEverything(run);
    const goalless = {
      half: 4,
      upToMinute: LIVE_PERIOD_END_MINUTE[4],
      events: [],
      metrics: { homeShots: 1, awayShots: 1, homeShotsOnTarget: 0, awayShotsOnTarget: 0, homeXg: 0.1, awayXg: 0.1, homePossession: 50 },
    } as unknown as Parameters<typeof applyPitchPeriod>[2];
    applyPitchPeriod(tie, live, goalless);
    const settled = calls('settleExtraTimeAfterPlay').at(-1)![0] as { homePenaltyTakerId?: string };
    expect(settled.homePenaltyTakerId).toBe(playerTactics.setPieceTakers.penaltyPlayerId);
    let shootOuts = 0;
    for (let i = 0; i < 80 && shootOuts < 3; i += 1) {
      const pens = playUserTieInstantly(told(`po${i}`).run).extraTime?.penalties;
      if (!pens) continue;
      shootOuts += 1;
      const first = pens.kicks.find((k) => k.teamId === matchEngine.USER_CLUB_ID)!;
      expect(first.kickerName).toContain(run.squad.starters[2].name);
    }
    expect(shootOuts).toBeGreaterThan(0);
  });

  it('a role given on the touchline is logged and beds in from there', () => {
    const run = runWith('late');
    const tie = buildKnockoutTie(run)!;
    const man = run.squad.starters[9].id;
    const live = startSecondHalf(tie, enterHalftime(tie, startLiveMatch(run)!), 'possession');
    const after = applyTouchlineOrder(
      tie,
      { ...live, playerTactics: { ...createDefaultPlayerTacticsConfig(), individualRoles: [{ playerId: man, roleId: 'line_breaker_st' }] } },
      {
        minute: 60,
        directives: { tempo: 'balanced', manMark: null },
        roleChange: { playerId: man, roleId: 'line_breaker_st' },
        roleChangeNote: '역할 지시',
      },
    );
    expect(after.halftime.interventionLog?.at(-1)).toMatchObject({ kind: 'role', minute: 60, playerId: man, roleId: 'line_breaker_st' });
    const context = lastContext('resimulateRemainingSecondHalf');
    expect((context.playerTactics as PlayerTacticsConfig).individualRoles).toEqual([{ playerId: man, roleId: 'line_breaker_st' }]);
    expect(context.roleFamiliarity).toHaveProperty([getRoleFamiliarityKey(man, 'line_breaker_st')]);
    expect(parseTourneyRun(JSON.stringify({ ...run, live: after }))!.live!.halftime.interventionLog).toEqual(after.halftime.interventionLog);
  });

  it('a new shape and the best eleven are looked for with the roles in mind', () => {
    const { run, playerTactics } = told('shape');
    const tie = buildKnockoutTie(run)!;
    const squad = run.squad;
    for (const line of [changeShape(tie, squad, squad.formation === '4-4-2' ? '4-3-3' : '4-4-2'), pickBestLineup(tie, squad, 'possession')]) {
      const ids = line!.starters.map((p) => p.id);
      expect(new Set(ids).size).toBe(11);
      for (const r of playerTactics.individualRoles) expect(ids).toContain(r.playerId);
    }
  });
});

describe('v14.1 what the opponent told his men', () => {
  it('is what the engine plays against me, before and after his break', () => {
    let changed = 0;
    for (let i = 0; i < 12; i += 1) {
      const run = runWith(`opp${i}`);
      const tie = buildKnockoutTie(run)!;
      const plan = vi.mocked(aiPlan.buildAiPlayerTacticsConfig);
      plan.mockClear();
      const live = startLiveMatch(run)!;
      const played = plan.mock.results.map((r) => (r.value as { config: PlayerTacticsConfig }).config);
      expect(played).toContainEqual(opponentPlanNow(tie, live).playerTactics);
      const second = startSecondHalf(tie, enterHalftime(tie, live), 'possession');
      const now = opponentPlanNow(tie, second);
      const onPitch = new Set(opponentRosterNow(tie, second).slice(0, 11).map((p) => p.id));
      for (const r of now.playerTactics.individualRoles) expect(onPitch).toContain(r.playerId);
      if (JSON.stringify(now) !== JSON.stringify(opponentPlanNow(tie, live))) changed += 1;
    }
    expect(changed).toBeGreaterThan(0);
  });
});

// ── The screens ───────────────────────────────────────────────────────────────

type Match = ReturnType<typeof useKnockoutLiveMatch>;

/** Mounts the hook as the tournament does: what it writes comes back as its run. */
async function mountMatch(first: TourneyRun) {
  const noop = () => undefined;
  const doc: Record<string, unknown> = { nodeType: 9, nodeName: '#document', addEventListener: noop, removeEventListener: noop, activeElement: null };
  const win = { document: doc, addEventListener: noop, removeEventListener: noop, setTimeout, clearTimeout, HTMLIFrameElement: class {} };
  doc.defaultView = win;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: doc, addEventListener: noop, removeEventListener: noop, textContent: '', firstChild: null, lastChild: null };
  let run = first;
  let match!: Match;
  const Probe = ({ value }: { value: TourneyRun }) => {
    match = useKnockoutLiveMatch({
      run: value,
      onChange: (next) => void (run = next),
      onFinish: noop,
    });
    return null;
  };
  const root = createRoot(container as unknown as Element);
  const draw = () => act(async () => root.render(createElement(Probe, { value: run })));
  await draw();
  return {
    get match() {
      return match;
    },
    get run() {
      return run;
    },
    /** does something, then hands the written run back as the arena does */
    do: async (what: (m: Match) => void) => {
      await act(async () => what(match));
      await draw();
    },
    close: () => act(async () => root.unmount()),
  };
}
const boardOf = (m: Match): LiveMatchBroadcastOverride => m.override!;

describe('v14.1 the tactics room of the tournament', () => {
  it('keeps every order in the run', async () => {
    const m = await mountMatch(runWith('room'));
    const [, , , , a, b, c, d, , , e] = m.run.squad.starters.map((p) => p.id);
    await m.do((x) => x.editPlayerTactics({ kind: 'focal', focalPoint: { playerId: e, mode: 'finish' } }));
    for (const id of [a, b, c]) await m.do((x) => x.editPlayerTactics({ kind: 'role', playerId: id, roleId: 'box_to_box' }));
    await m.do((x) => x.editPlayerTactics({ kind: 'set_piece', setPiece: 'penalty', playerId: d }));
    await m.do((x) => x.editPlayerTactics({ kind: 'sub_policy', patch: { frequency: 'aggressive' } }));
    await m.do((x) => x.setStyleAxis('width', 2));
    const { squad } = m.run;
    expect(squad.playerTactics?.individualRoles.map((r) => r.playerId)).toEqual([a, b, c]);
    expect(squad.playerTactics?.focalPoint).toEqual({ playerId: e, mode: 'finish' });
    expect(squad.playerTactics?.substitutionPolicy.frequency).toBe('aggressive');
    expect(squad.playerTactics?.setPieceTakers.penaltyPlayerId).toBe(d);
    expect(squad.teamStyle && Object.keys(squad.teamStyle)).toEqual(['width']);
    expect(parseTourneyRun(JSON.stringify(m.run))!.squad).toEqual(squad);

    // a man who goes to the bench hands back his job; the others keep theirs
    const at = squad.starters.findIndex((p) => p.id === d);
    await m.do((x) => x.swapSquad({ area: 'starter', index: at }, { area: 'bench', index: 1 }));
    expect(m.run.squad.starters.map((p) => p.id)).not.toContain(d);
    expect(m.run.squad.playerTactics?.setPieceTakers.penaltyPlayerId).toBeNull();
    await m.do((x) => x.selectTactic('counter'));
    expect(m.run.squad.teamStyle).toEqual(squad.teamStyle);
    await m.do((x) => x.resetStyle());
    expect(m.run.squad.teamStyle).toBeNull();
    await m.do((x) => x.editPlayerTactics({ kind: 'reset' }));
    expect(m.run.squad.playerTactics).toBeNull();
    await m.close();
  });

  it('a role given during the match counts at once, survives a reload and stays for the next round', async () => {
    const m = await mountMatch(runWith('during'));
    await m.do((x) => x.start());
    const started = m.run.live!;
    const man = m.run.squad.starters[9].id;
    await m.do((x) => {
      boardOf(x).onEditPlayerTactics!({ kind: 'role', playerId: man, roleId: 'line_breaker_st' });
      boardOf(x).applyLiveTouchlineDirectives!({
        minute: 25,
        directives: { tempo: 'balanced', manMark: null },
        roleChange: { playerId: man, roleId: 'line_breaker_st' },
        roleChangeNote: '역할 지시',
      } as never);
    });
    const role = [{ playerId: man, roleId: 'line_breaker_st' }];
    expect(boardOf(m.match).myPlayerTactics?.individualRoles).toEqual(role);
    expect(boardOf(m.match).homePlayerTacticsOverride?.individualRoles).toEqual(role);
    expect((lastContext('resimulateRemainingFirstHalf').playerTactics as PlayerTacticsConfig).individualRoles).toEqual(role);
    expect(m.run.squad.playerTactics?.individualRoles).toEqual(role);
    // the half itself is kept at its kick-off, now with the role in it
    expect(m.run.live).toEqual({ ...started, playerTactics: m.run.squad.playerTactics });
    const back = parseTourneyRun(JSON.stringify(m.run))!;
    expect(back.live!.playerTactics?.individualRoles).toEqual(role);

    // at the break the orders are kept with the match as it stands
    await m.do((x) => boardOf(x).enterHalftimeLocker!());
    await m.do((x) => boardOf(x).onEditPlayerTactics!({ kind: 'set_piece', setPiece: 'cornerFk', playerId: man }));
    expect(m.run.live!.halftime.phase).toBe('halftime');
    expect(m.run.live!.playerTactics?.setPieceTakers.cornerFkPlayerId).toBe(man);
    await m.close();
  });

  it('a man from the bench keeps his role in this match only', async () => {
    const m = await mountMatch(runWith('bench'));
    await m.do((x) => x.start());
    await m.do((x) => boardOf(x).enterHalftimeLocker!());
    const sub = m.run.squad.bench.find((p) => p.position !== 'GK')!.id;
    await m.do((x) => boardOf(x).onEditPlayerTactics!({ kind: 'role', playerId: sub, roleId: 'line_breaker_st' }));
    expect(m.run.live!.playerTactics?.individualRoles.map((r) => r.playerId)).toEqual([sub]);
    expect(m.run.squad.playerTactics).toBeNull();
    await m.close();
  });

  it('the pitch gets both plans', async () => {
    const { run, playerTactics, teamStyle, roleFamiliarity } = told('pitch');
    const m = await mountMatch(run);
    await m.do((x) => x.start());
    const tie = buildKnockoutTie(run)!;
    const plan = opponentPlanNow(tie, m.run.live!);
    expect(boardOf(m.match)).toMatchObject({
      soloControls: true,
      homePlayerTacticsOverride: playerTactics,
      homeTeamStyleOverride: teamStyle,
      myRoleFamiliarity: roleFamiliarity,
      awayPlayerTacticsOverride: plan.playerTactics,
      awayTeamStyleOverride: plan.teamStyle,
    });
    await m.close();
  });

  it('shows the same menus as the season, and what the opponent plans', () => {
    const { run } = told('markup');
    const html = renderToStaticMarkup(
      createElement(GameProvider, null, createElement(TourneyMatchRoom, { run, onChange: () => {}, onFinish: () => {}, onBack: () => {} })),
    );
    expect(html).toContain('역할·키커·교체 설정');
    expect(html).toContain('팀 스타일');
    expect(html).toMatch(/상대[^<]{0,12}역할/);
  });

  it('leaves out the growth of the season: nobody grows in the tournament', () => {
    const { run, playerTactics } = told('growth');
    const panel = (extra: object) =>
      renderToStaticMarkup(
        createElement(PlayerTacticsPanel, {
          playerTactics,
          starters: run.squad.starters,
          bench: run.squad.bench,
          formation: run.squad.formation,
          activeTactic: 'possession',
          managerTraitId: 'tiki_taka',
          onSetPlayerIndividualRole: () => {},
          onSetFocalPoint: () => {},
          onSetSetPieceTaker: () => {},
          onSetSubstitutionPolicy: () => {},
          onResetPlayerTactics: () => {},
          ...extra,
        }),
      );
    for (const defaultSection of ['roles', 'focal_setpiece']) {
      expect(panel({ defaultSection })).toMatch(/시즌 (<!-- -->)?\d(<!-- -->)?\/3/);
      expect(panel({ defaultSection, hidesGrowth: true })).not.toMatch(/시즌 (<!-- -->)?\d|익히기/);
    }
    // v15.4 nor in multiplayer: only the season's own room shows it
    expect(roomSrc).toContain('hidesGrowth={isolateFromGameContext || Boolean(opponentRolePlan)}');
    expect(broadcastSrc).toContain('hidesGrowth={Boolean(override)}');
  });

  it('a room against another person still keeps his plan to itself', () => {
    const run = runWith('mp');
    const tie = buildKnockoutTie(run)!;
    const side = buildUserSide(tie, run.squad, 'possession');
    const room = (extra: object) =>
      renderToStaticMarkup(
        createElement(
          GameProvider,
          null,
          createElement(MatchDayTacticsRoom, {
            opponent: tie.opponent.club,
            opponentRoster: tie.opponent.starters,
            isHome: true,
            isolateFromGameContext: true,
            activeTactic: 'possession',
            defaultTactic: 'possession',
            formation: run.squad.formation,
            starters: run.squad.starters,
            bench: run.squad.bench,
            chemistry: side.chemistry,
            playerTactics: createDefaultPlayerTacticsConfig(),
            onSetPlayerIndividualRole: () => {},
            onSetFocalPoint: () => {},
            onSetSetPieceTaker: () => {},
            onSetSubstitutionPolicy: () => {},
            onResetPlayerTactics: () => {},
            onSelectTactic: () => {},
            ...extra,
          } as never),
        ),
      );
    expect(room({})).not.toMatch(/상대[^<]{0,12}역할/);
    expect(room({ opponentRolePlan: opponentRolePlan(tie) })).toMatch(/상대[^<]{0,12}역할/);
    expect(room({ opponentRolePlan: opponentRolePlan(tie), blindOpponentStatus: true })).not.toContain('match-preview-opp-roles-tab-btn');
    expect(room({})).not.toContain('match-preview-opp-roles-tab-btn');
  });

  it('the encouragement tab opens in the season and the tournament, not in a match against another person', () => {
    expect(broadcastSrc).toContain('const hasSoloControls = !override || Boolean(override.soloControls);');
    expect(broadcastSrc).toMatch(/const canEncourageUi = hasSoloControls &&/);
  });
});
