import { act, createElement } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlotRef } from '../components/common/PitchBoard';
import { DreamMatchArena } from '../components/dream/DreamMatchArena';
import { parseDreamDraft, serializeDreamDraft } from '../components/dream/dreamDraftSave';
import type { DreamDraftProgress } from '../components/dream/dreamDraftSave';
import { dreamOpponentPlanNow, dreamOpponentRolePlan, readDreamOrders } from '../components/dream/dreamOrders';
import type { LiveMatchBroadcastOverride } from '../components/league/LiveMatchBroadcast';
import type { MatchDayTacticsRoom } from '../components/league/MatchDayTacticsRoom';
import { buildHistoricalClubForMatch, HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import * as aiPlan from '../engine/aiPlayerTacticsEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import * as matchEngine from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import { MAX_MATCH_SUBS } from '../engine/staminaEngine';
import { buildSquadSnapshotFromHofEntry } from '../services/globalRankingService';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { LiveHalftimeState, MatchEvent, MatchResult } from '../types/league';
import type { GlobalHofRankingEntry, HallOfFameEntry } from '../types/legacy';
import type { Player } from '../types/player';
import { createDefaultPlayerTacticsConfig, getRoleFamiliarityKey } from '../types/tactics';
import type { PlayerTacticsConfig } from '../types/tactics';
import { MiniNode, pressOf, stubPage } from './miniDom';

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
    'settleExtraTimeAfterPlay',
  ] as const;
  return { ...engine, ...Object.fromEntries(watched.map((name) => [name, vi.fn(engine[name] as () => unknown)])) };
});
vi.mock('../engine/aiPlayerTacticsEngine', async (original) => {
  const engine = await original<typeof aiPlan>();
  return { ...engine, buildAiPlayerTacticsConfig: vi.fn(engine.buildAiPlayerTacticsConfig) };
});

// the arena is real; the room, the pitch and the report hand over what they were given
const shown = vi.hoisted(() => ({
  game: null as unknown,
  room: null as unknown,
  pitch: null as unknown,
  report: null as unknown,
}));
vi.mock('../components/league/MatchDayTacticsRoom', () => ({
  MatchDayTacticsRoom: (props: { children?: ReactNode }) => {
    shown.room = props;
    return createElement('section', null, props.children);
  },
}));
vi.mock('../components/league/LiveMatchBroadcast', () => ({
  LiveMatchBroadcast: (props: { override: unknown }) => {
    shown.pitch = props.override;
    return null;
  },
}));
vi.mock('../components/league/MatchReportPanel', () => ({
  MatchReportPanel: (props: { match: unknown }) => {
    shown.report = props.match;
    return null;
  },
}));
vi.mock('../store/GameContext', () => ({
  useGame: () => shown.game,
  readCareerSaveSummary: () => null,
  loadSavedGameState: () => null,
}));

type RoomProps = ComponentProps<typeof MatchDayTacticsRoom>;
const room = () => shown.room as RoomProps & { teamStyleControl: NonNullable<RoomProps['teamStyleControl']> };
const pitch = () => shown.pitch as LiveMatchBroadcastOverride;
const halftimeNow = () => pitch().state.season!.liveHalftime as LiveHalftimeState;
const report = () => shown.report as MatchResult;

const [BARCA, OTHER] = HISTORICAL_BENCHMARK_TEAMS;
const eleven = (skip = 0): Player[] => {
  const line = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW'];
  const used = new Set<string>();
  return line.map((position) => {
    const p = ACTIVE_PLAYERS.slice(skip).find((x) => x.position === position && !used.has(x.id))!;
    used.add(p.id);
    return p;
  });
};
const XI = eleven();
const BENCH = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK' && !XI.includes(p)).slice(0, 7);
const MAN = XI[8];
const TOLD: PlayerTacticsConfig = {
  ...createDefaultPlayerTacticsConfig(),
  individualRoles: [{ playerId: MAN.id, roleId: 'line_breaker_st' }],
  focalPoint: { playerId: XI[6].id, mode: 'playmaking' },
  setPieceTakers: { penaltyPlayerId: XI[2].id, directFkPlayerId: XI[7].id, cornerFkPlayerId: XI[5].id },
};
const STYLE = { width: 1 };
const FAMILIAR = { [getRoleFamiliarityKey(MAN.id, 'line_breaker_st')]: 90 };
const CLUB = { name: '테스트 FC', shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' };

const hallOfFame = {
  id: 'h1',
  kind: 'season',
  seasonLabel: '2025-26',
  completedAt: '2026-11-01T00:00:00.000Z',
  userClub: { ...CLUB, name: '명예 FC' },
  managerName: '한감독',
  managerTraitId: 'tiki_taka',
  managerRating: 90,
  formation: '4-3-3',
  defaultTactic: 'possession',
  teamAvgOvr: 88,
  chemistry: 90,
  trophies: [],
  seasonScore: { totalScore: 9000, grade: 'S' },
  starters: XI,
  bench: BENCH.slice(0, 5),
  playerTactics: TOLD,
} as unknown as HallOfFameEntry;

const ranked = {
  ...hallOfFame,
  id: 'rank-1',
  runId: 'run-1',
  boardSource: 'daily',
  rank: 1,
  seasonScore: 9000,
  grade: 'S',
  clubName: '랭킹 FC',
  leagueId: 'epl',
  leagueKoreanName: '프리미어리그',
  clubProfile: { ...CLUB, name: '랭킹 FC' },
  managerAvatar: DEFAULT_MANAGER_AVATAR,
  squadSnapshot: buildSquadSnapshotFromHofEntry(hallOfFame),
} as unknown as GlobalHofRankingEntry;

let root: Root | null = null;
let page: ReturnType<typeof stubPage>;

/** Opens the Dream Match from the season, in front of the choice of my team. */
async function openArena(told: object = {}, opponent: { id?: string; ranked?: GlobalHofRankingEntry } = {}) {
  const { roleFamiliarity, ...orders } = told as { roleFamiliarity?: object };
  shown.game = {
    state: {
      userClub: CLUB,
      manager: { name: '김감독', avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka' },
      formation: '4-3-3',
      defaultTactic: 'possession',
      starters: XI,
      bench: BENCH,
      season: roleFamiliarity ? { defaultTactic: 'possession', roleFamiliarity } : null,
      storyMode: false,
      ...orders,
    },
    legacyState: { hallOfFame: [hallOfFame], dynastyArchive: [], dreamMatchRecords: {} },
    dreamMatchInitialOpponentId: opponent.id ?? BARCA.id,
    dreamMatchGlobalOpponent: opponent.ranked ?? null,
    openLegacyModal: () => undefined,
    closeDreamMatch: () => undefined,
    resumeCareerSave: () => undefined,
    recordDreamMatchOutcome: () => undefined,
  };
  root = createRoot(page.box as unknown as Element);
  await act(async () => root!.render(createElement(DreamMatchArena)));
}
const press = (text: string, nth = 0) => act(async () => pressOf(page.box, text, nth)());
const onPitch = (what: (o: LiveMatchBroadcastOverride) => void) => act(async () => what(pitch()));
const inRoom = (what: (r: ReturnType<typeof room>) => void) => act(async () => what(room()));

const calls = (name: string) =>
  vi.mocked((matchEngine as unknown as Record<string, () => unknown>)[name]).mock.calls as unknown[][];
/** my side as the stage handed it over last */
const lastContext = (name: string) => {
  const seen = calls(name).at(-1)!;
  const holder = seen.find((v) => v && typeof v === 'object' && 'userContext' in v) as { userContext: object } | undefined;
  return (holder?.userContext ?? seen.find((v) => v && typeof v === 'object' && 'opponentRank' in v)) as Record<string, unknown>;
};

const order = (minute: number, over: object = {}) =>
  onPitch((o) =>
    o.applyLiveTouchlineDirectives!({
      minute,
      directives: { tempo: 'all_out', manMark: null, focus: null },
      firstHalfStarters: XI,
      halftimeSubIds: [],
      liveMoraleAverage: 81,
      ...over,
    } as Parameters<NonNullable<LiveMatchBroadcastOverride['applyLiveTouchlineDirectives']>>[0]),
  );
const played = (half: LiveHalfOutcome['half'], events: MatchEvent[] = []) =>
  onPitch((o) =>
    o.applyLiveHalfOutcome!({
      half,
      upToMinute: { 1: 45, 2: 90, 3: 105, 4: 120 }[half],
      events,
      metrics: { homeShots: 9, awayShots: 9, homeShotsOnTarget: 3, awayShotsOnTarget: 3, homeXg: 1, awayXg: 1, homePossession: 50 },
    } as LiveHalfOutcome),
  );
const secondHalf = () =>
  onPitch((o) => o.startSecondHalfBroadcast({ secondHalfTactic: 'counter', subPlayerIds: [], firstHalfStarters: XI }));

/** Kick-off to the break of extra time, goalless on the pitch. */
const levelAfter90 = async () => {
  await press('2D 중계');
  await played(1);
  await onPitch((o) => o.enterHalftimeLocker());
  await secondHalf();
  await played(2);
  await onPitch((o) => o.enterExtraTimeBreak!());
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(shown, { room: null, pitch: null, report: null });
  page = stubPage();
  vi.spyOn(Math, 'random').mockImplementation(createMatchRng('dream-orders'));
  // the name of a match holds the moment it was made, and small things are drawn from the name
  vi.spyOn(Date, 'now').mockReturnValue(1_797_000_000_000);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('v14.2 what a team brings to the Dream Match', () => {
  it("the season's team brings its orders, as a copy", async () => {
    const brought = { playerTactics: TOLD, teamStyle: STYLE, roleFamiliarity: FAMILIAR };
    const before = JSON.stringify(brought);
    await openArena(brought);
    await press('출전');
    expect(room().playerTactics).toEqual(TOLD);
    expect(room().roleFamiliarity).toEqual(FAMILIAR);
    expect(room().teamStyleControl.tweaks).toEqual(STYLE);
    await inRoom((r) => r.onResetPlayerTactics!());
    await inRoom((r) => r.teamStyleControl.onReset());
    expect(room().playerTactics).toEqual(createDefaultPlayerTacticsConfig());
    expect(room().teamStyleControl.tweaks).toBeNull();
    expect(JSON.stringify(brought)).toBe(before);
  });

  it('every order can be given in the tactics room', async () => {
    await openArena();
    await press('출전');
    await inRoom((r) => r.onSetPlayerIndividualRole!(MAN.id, 'line_breaker_st'));
    await inRoom((r) => r.onSetFocalPoint!(TOLD.focalPoint));
    await inRoom((r) => r.onSetSetPieceTaker!('penalty', XI[2].id));
    await inRoom((r) => r.onSetSubstitutionPolicy!({ frequency: 'aggressive' }));
    await inRoom((r) => r.teamStyleControl.onSetAxis('width', 1));
    expect(room().playerTactics).toMatchObject({
      individualRoles: TOLD.individualRoles,
      focalPoint: TOLD.focalPoint,
      setPieceTakers: { penaltyPlayerId: XI[2].id },
      substitutionPolicy: { frequency: 'aggressive' },
    });
    expect(room().teamStyleControl.tweaks).toMatchObject({ width: 1 });
  });

  it('they stay for a rematch and for another opponent, and go with another team', async () => {
    await openArena();
    await press('출전');
    await inRoom((r) => r.onSetPlayerIndividualRole!(MAN.id, 'line_breaker_st'));
    await press('스킵');
    await press('다시 붙기');
    expect(room().playerTactics!.individualRoles).toEqual(TOLD.individualRoles);
    await press('스킵');
    await press('다른 상대 고르기');
    await press('도전', 1);
    await press('출전');
    expect(room().opponent.name).toBe(OTHER.displayName);
    expect(room().playerTactics!.individualRoles).toEqual(TOLD.individualRoles);

    await press('내 팀 바꾸기');
    await press('출전', 1);
    expect(room().playerTactics).toEqual(createDefaultPlayerTacticsConfig());
    await press('내 팀 바꾸기');
    await press('출전');
    expect(room().playerTactics).toEqual(createDefaultPlayerTacticsConfig());
  });

  it('a man who leaves the line-up before the match hands back what he was told', async () => {
    await openArena({ playerTactics: TOLD });
    await press('출전');
    await inRoom((r) => r.onSwapSquad({ area: 'starter', index: 8 }, { area: 'bench', index: 0 }));
    expect(room().playerTactics!.individualRoles).toEqual([]);
    expect(room().playerTactics!.focalPoint).toEqual(TOLD.focalPoint);
  });
});

describe('v14.2 the match plays what was told', () => {
  it('skipped, and at every stage on the pitch', async () => {
    const all = { playerTactics: TOLD, teamStyle: STYLE, roleFamiliarity: FAMILIAR };
    await openArena(all);
    await press('출전');
    await press('스킵');
    expect(lastContext('simulateMatch')).toMatchObject(all);

    await press('다시 붙기');
    await press('2D 중계');
    await order(20);
    await onPitch((o) => o.enterHalftimeLocker());
    await secondHalf();
    await order(70);
    // level after 90 minutes, whatever was planned
    const goals = halftimeNow().fullMatchResult!.events.filter((e) => e.type === 'goal' && e.minute <= 45);
    const mine = goals.filter((e) => e.teamId === matchEngine.USER_CLUB_ID).length;
    const behind = mine * 2 > goals.length ? halftimeNow().awayTeamId : matchEngine.USER_CLUB_ID;
    await played(
      2,
      Array.from({ length: Math.abs(goals.length - 2 * mine) }, (_, i) => ({
        minute: 80 + i, half: 2, type: 'goal', teamId: behind, scorerId: `x${i}`, scorerName: '상대', description: '골',
      }) as MatchEvent),
    );
    await onPitch((o) => o.enterExtraTimeBreak!());
    await onPitch((o) => o.startExtraTimeBroadcast!({ etTactic: 'balanced', firstHalfStarters: XI, halftimeSubIds: [] }));
    await order(97);
    await onPitch((o) => o.enterEtHalftimeLocker!());
    await onPitch((o) => o.startEtSecondHalfBroadcast!({ etTactic: 'balanced', firstHalfStarters: XI, halftimeSubIds: [] }));
    await played(4);
    for (const stage of [
      'simulateFirstHalf',
      'resimulateRemainingFirstHalf',
      'simulateSecondHalf',
      'resimulateRemainingSecondHalf',
      'simulateExtraTimeFirstHalf',
      'resimulateRemainingExtraTime',
      'simulateExtraTimeSecondHalfAndPenalties',
    ]) {
      expect(calls(stage).length, stage).toBeGreaterThan(0);
      expect(lastContext(stage), stage).toMatchObject(all);
      // the men's spirits stay out of it until one of them is encouraged
      expect(lastContext(stage).liveMoraleAverage, stage).toBeUndefined();
    }
    const settled = calls('settleExtraTimeAfterPlay').at(-1)![0] as { homePenaltyTakerId?: string };
    expect(settled.homePenaltyTakerId).toBe(XI[2].id);
  });

  it('nothing told plays as an empty sheet does', async () => {
    const play = async (told: object) => {
      vi.spyOn(Math, 'random').mockImplementation(createMatchRng('same'));
      await openArena(told);
      await press('출전');
      await press('스킵');
      const result = report();
      await act(async () => root!.unmount());
      page = stubPage();
      return result;
    };
    const bare = await play({});
    expect(await play({ playerTactics: createDefaultPlayerTacticsConfig(), teamStyle: {} })).toEqual(bare);
    expect((await play({ playerTactics: TOLD, teamStyle: STYLE })).homeXg).not.toBe(bare.homeXg);
  });

  it('the pitch has the menus and both plans', async () => {
    await openArena({ playerTactics: TOLD, teamStyle: STYLE });
    await press('출전');
    await press('2D 중계');
    expect(pitch()).toMatchObject({
      soloControls: true,
      myPlayerTactics: TOLD,
      homePlayerTacticsOverride: TOLD,
      homeTeamStyleOverride: STYLE,
    });
    expect(pitch().awayPlayerTacticsOverride!.individualRoles.length).toBeGreaterThan(0);
    expect(pitch().awayTeamStyleOverride).toBeTruthy();
  });

  it('a role given on the touchline counts in the same click, is logged and beds in from there', async () => {
    await openArena();
    await press('출전');
    await press('2D 중계');
    await onPitch((o) => o.enterHalftimeLocker());
    await secondHalf();
    const role = { playerId: MAN.id, roleId: 'line_breaker_st' as const };
    await act(async () => {
      pitch().onEditPlayerTactics!({ kind: 'role', ...role });
      pitch().applyLiveTouchlineDirectives!({
        minute: 60,
        directives: { tempo: 'balanced', manMark: null, focus: null },
        firstHalfStarters: XI,
        halftimeSubIds: [],
        roleChange: role,
        roleChangeNote: '역할 지시',
      });
    });
    const context = lastContext('resimulateRemainingSecondHalf');
    expect((context.playerTactics as PlayerTacticsConfig).individualRoles).toEqual([role]);
    expect(context.roleFamiliarity).toHaveProperty([getRoleFamiliarityKey(MAN.id, 'line_breaker_st')]);
    expect(halftimeNow().interventionLog?.at(-1)).toMatchObject({ kind: 'role', minute: 60, ...role });
    expect(pitch().myPlayerTactics!.individualRoles).toEqual([role]);
  });

  it('an encouragement carries the spirits of the men to the engine', async () => {
    await openArena();
    await press('출전');
    await press('2D 중계');
    await order(30, {
      directives: { tempo: 'balanced', manMark: null, focus: null, encouragements: [{ kind: 'lift', minute: 30 }] },
    });
    expect(lastContext('resimulateRemainingFirstHalf')).toMatchObject({ liveMoraleAverage: 81, liveFromMinute: 30 });
  });

  it('a role given to a man from the bench is for that match only', async () => {
    await openArena({ playerTactics: TOLD });
    await press('출전');
    await press('2D 중계');
    await onPitch((o) => o.enterHalftimeLocker());
    await onPitch((o) => o.swapSquadPositions({ area: 'bench', index: 0 }, { area: 'starter', index: 9 }));
    await onPitch((o) => o.onEditPlayerTactics!({ kind: 'role', playerId: BENCH[0].id, roleId: BENCH[0].position === 'FW' ? 'target_man' : 'line_breaker_st' }));
    const during = pitch().myPlayerTactics!.individualRoles.map((r) => r.playerId);
    expect(during).toEqual([MAN.id, BENCH[0].id]);
    await secondHalf();
    await onPitch((o) => o.commitLiveMatch());
    await press('다시 붙기');
    expect(room().starters.map((p) => p!.id)).toEqual(XI.map((p) => p.id));
    expect(room().playerTactics!.individualRoles).toEqual(TOLD.individualRoles);
  });
});

describe('v14.2 the substitutions of the Dream Match', () => {
  const change = (n: number) => {
    const [bench, starter]: SlotRef[] = [{ area: 'bench', index: n }, { area: 'starter', index: n + 1 }];
    return onPitch((o) => o.swapSquadPositions(bench, starter));
  };
  const onNow = () => pitch().state.starters.filter((p) => BENCH.includes(p!)).length;

  it('five at half-time, one more in extra time', async () => {
    await openArena();
    await press('출전');
    await press('2D 중계');
    await played(1);
    await onPitch((o) => o.enterHalftimeLocker());
    for (let n = 0; n < 6; n += 1) await change(n);
    expect(onNow()).toBe(MAX_MATCH_SUBS);
    expect(halftimeNow().halftimeSubsMade).toBe(MAX_MATCH_SUBS);
    await secondHalf();
    await played(2);
    await onPitch((o) => o.enterExtraTimeBreak!());
    for (const n of [5, 6]) await change(n);
    expect(onNow()).toBe(MAX_MATCH_SUBS + 1);
    await onPitch((o) => o.startExtraTimeBroadcast!({ etTactic: 'balanced', firstHalfStarters: XI, halftimeSubIds: [] }));
    const { extraTimeSubIds } = calls('simulateExtraTimeFirstHalf').at(-1)![0] as { extraTimeSubIds: string[] };
    expect(extraTimeSubIds).toEqual([BENCH[5].id]);
  });
});

describe('v14.2 the result of a watched extra time', () => {
  const extraTimeWith = async (first: MatchEvent[], skipTheRest = false) => {
    await openArena();
    await press('출전');
    await levelAfter90();
    const at90 = halftimeNow().fullMatchResult!;
    await onPitch((o) => o.startExtraTimeBroadcast!({ etTactic: 'balanced', firstHalfStarters: XI, halftimeSubIds: [] }));
    await played(3, first);
    if (!skipTheRest) {
      await onPitch((o) => o.enterEtHalftimeLocker!());
      await onPitch((o) => o.startEtSecondHalfBroadcast!({ etTactic: 'balanced', firstHalfStarters: XI, halftimeSubIds: [] }));
      await played(4);
    }
    await onPitch((o) => o.commitLiveMatch());
    const row = (r: MatchResult, id: string) => r.playerRatings!.find((x) => x.playerId === id)!;
    return { at90, row };
  };

  it('goalless leaves the ratings where they were', async () => {
    const { at90, row } = await extraTimeWith([]);
    expect(report().extraTime).toBeTruthy();
    for (const p of at90.playerRatings!) expect(row(report(), p.playerId).rating, p.playerName).toBeCloseTo(p.rating, 5);
  });

  const goal = { minute: 98, half: 2, type: 'goal', teamId: matchEngine.USER_CLUB_ID, scorerId: MAN.id, scorerName: MAN.name, description: '골' };

  it('every goal of the match is in the table once, also when the rest is skipped', async () => {
    for (let i = 0; i < 6; i += 1) {
      vi.spyOn(Math, 'random').mockImplementation(createMatchRng(`skip-${i}`));
      page = stubPage();
      await extraTimeWith([goal as MatchEvent], true);
      expect(report().events.filter((e) => e.type === 'goal' && e.scorerId === MAN.id).length).toBeGreaterThan(0);
      for (const r of report().playerRatings!) {
        expect(r.goals, r.playerName).toBe(report().events.filter((e) => e.type === 'goal' && e.scorerId === r.playerId).length);
      }
      await act(async () => root!.unmount());
    }
  });

  it('a goal in it counts once', async () => {
    const { at90, row } = await extraTimeWith([goal as MatchEvent]);
    const after = row(report(), MAN.id);
    expect(after.goals).toBe(row(at90, MAN.id).goals + 1);
    expect(after.rating - row(at90, MAN.id).rating).toBeGreaterThan(1);
    expect(after.rating - row(at90, MAN.id).rating).toBeLessThan(1.3);
  });
});

describe('v14.2 what the opponent told his men', () => {
  it('is what the engine plays against me: great sides of history and sides from the records', async () => {
    const sides: { id?: string; ranked?: GlobalHofRankingEntry }[] = [
      ...HISTORICAL_BENCHMARK_TEAMS.slice(0, 8).map((t) => ({ id: t.id })),
      { ranked },
    ];
    for (const side of sides) {
      page = stubPage();
      await openArena({}, side);
      await press('출전');
      const plan = vi.mocked(aiPlan.buildAiPlayerTacticsConfig);
      plan.mockClear();
      await press('스킵');
      const inEngine = plan.mock.results.map((r) => (r.value as { config: PlayerTacticsConfig }).config);
      expect(inEngine, JSON.stringify(side.id)).toContainEqual(room().opponentRolePlan!.config);
      await act(async () => root!.unmount());
    }
  });

  it('follows the men he sends on after the break', () => {
    let changed = 0;
    for (const team of HISTORICAL_BENCHMARK_TEAMS.slice(0, 6)) {
      const { club, starters, bench } = buildHistoricalClubForMatch(team);
      const fresh = [...starters.slice(0, 10), bench.find((p) => p.position === 'FW') ?? bench.at(-1)!];
      const halftime = { phase: 'first_half', awayFormation: club.formation, awayTactic: club.defaultTactic } as LiveHalftimeState;
      const adjusted = { ...halftime, aiHalftimeAdjustment: { updatedStarters: fresh } } as unknown as LiveHalftimeState;
      const before = dreamOpponentPlanNow(club, starters, halftime);
      expect(before.playerTactics).toEqual(dreamOpponentRolePlan(club, starters).config);
      expect(dreamOpponentPlanNow(club, starters, adjusted)).toEqual(before);
      const after = dreamOpponentPlanNow(club, starters, { ...adjusted, phase: 'second_half' });
      for (const r of after.playerTactics.individualRoles) expect(fresh.map((p) => p.id)).toContain(r.playerId);
      if (JSON.stringify(after) !== JSON.stringify(before)) changed += 1;
    }
    expect(changed).toBeGreaterThan(0);
  });
});

describe('v14.2 the drafted team on this device', () => {
  const drafted: DreamDraftProgress = {
    opponentId: BARCA.id,
    clubName: '드림 챌린저스',
    managerTraitId: 'tiki_taka',
    formation: '4-3-3',
    tactic: 'possession',
    leaguePool: ['epl', 'laliga'],
    starters: XI,
    bench: BENCH.slice(0, 5),
    draft: { currentSlotType: 'bench', currentSlotIndex: 4, hasSpun: false, reels: [], completed: true },
  };
  const KEY = 'rtt_dream_draft_v1';

  it('keeps its orders, and reads a team from before as it was', () => {
    const back = parseDreamDraft(serializeDreamDraft({ ...drafted, playerTactics: TOLD, teamStyle: STYLE }))!;
    expect(back.playerTactics).toEqual(TOLD);
    expect(back.teamStyle).toEqual(STYLE);
    const old = serializeDreamDraft({ ...drafted, playerTactics: null, teamStyle: null });
    expect(old).toBe(serializeDreamDraft(drafted));
    expect(Object.keys(JSON.parse(old))).not.toContain('playerTactics');
    expect(parseDreamDraft(old)).not.toHaveProperty('playerTactics');
    expect(parseDreamDraft(old)!.starters.map((p) => p!.id)).toEqual(XI.map((p) => p.id));
  });

  it('drops only what is broken', () => {
    const stored = JSON.parse(serializeDreamDraft({ ...drafted, playerTactics: TOLD }));
    stored.playerTactics.individualRoles.push({ playerId: 'nobody', roleId: 'line_breaker_st' }, { playerId: XI[9].id, roleId: '?' });
    stored.teamStyle = 'wide';
    const back = parseDreamDraft(JSON.stringify(stored))!;
    expect(back.playerTactics).toEqual(TOLD);
    expect(back.teamStyle ?? null).toBeNull();
    expect(readDreamOrders({ playerTactics: 7, teamStyle: null }, XI, BENCH)).toEqual({ playerTactics: null, teamStyle: null, roleFamiliarity: null });
  });

  it('comes back with them in the arena, also after a match', async () => {
    page.kept.set(KEY, serializeDreamDraft({ ...drafted, playerTactics: TOLD }));
    await openArena();
    await press('출전', 2);
    expect(room().playerTactics).toEqual(TOLD);
    await inRoom((r) => r.onSetPlayerIndividualRole!(XI[9].id, 'target_man'));
    const stored = () => parseDreamDraft(page.kept.get(KEY)!)!.playerTactics!.individualRoles.map((r) => r.playerId);
    expect(stored()).toEqual([MAN.id, XI[9].id]);
    await press('2D 중계');
    await onPitch((o) => o.onEditPlayerTactics!({ kind: 'role', playerId: XI[9].id, roleId: null }));
    await onPitch((o) => o.enterHalftimeLocker());
    await secondHalf();
    await onPitch((o) => o.commitLiveMatch());
    expect(stored()).toEqual([MAN.id]);
  });
});

it('the page of the tests can be drawn on', () => {
  expect(page.box).toBeInstanceOf(MiniNode);
});
