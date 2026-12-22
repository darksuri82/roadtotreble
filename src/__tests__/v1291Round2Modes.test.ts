import { createElement } from 'react';
import type { ComponentProps, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { MatchdayLockerTunnelView } from '../components/clubhouse/MatchdayLockerTunnelView';
import { DreamMatchArena } from '../components/dream/DreamMatchArena';
import { StandingsTable } from '../components/league/StandingsTable';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import { PhoneThreadList } from '../components/phone/PhoneMessagesTab';
import { TeamAnalyticsTab } from '../components/league/TeamAnalyticsTab';
import { PRESS_CONFERENCE_EVENTS } from '../data/managerEventsPress';
import { computeMatchesOnlyAnalytics } from '../engine/analyticsEngine';
import { collectRevengeTargetIds } from '../engine/bigMatchSpotlightEngine';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_MANAGER_EVENTS } from '../data/managerEvents';
import { cupNodeToFixture } from '../engine/cupEngine';
import {
  addInboxQuestion,
  buildPhoneMessages,
  buildPhoneThreads,
  createInboxState,
} from '../engine/managerPhoneEngine';
import {
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import {
  closeMpLeagueTransferWindow,
  createMpLeagueSeason,
  endMpLeagueCast,
  grantMpLeagueConsent,
  mpHumanClubId,
  resolveMpLeagueEvent,
  runMpLeague,
} from '../engine/mpLeagueEngine';
import { resolveMpReentryBreak } from '../engine/mpTacticsSync';
import { computeSeasonMatchdayRevenue } from '../engine/offseasonEngine';
import { getUserKnockoutFixtureInfo } from '../engine/uclEngine';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { ClubBusinessEvent } from '../types/clubBusiness';
import type { GameState } from '../types/game';
import type { Fixture, MatchResult } from '../types/league';
import type { MpLeagueHuman, MpSquadInput } from '../types/mpLeague';
import { normalizeMpLeagueSettings } from '../types/mpLeague';
import type { Player } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { clubNameBesideManager, withDistinctClubNames } from '../utils/distinctClubNames';
import {
  historyVenueLabel,
  isNeutralVenueMatch,
  matchVenueLabel,
  resolveMatchVenue,
} from '../utils/matchVenue';

type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);

let state: GameState;
let user: UserMatchContext & { bench: Player[] };

beforeAll(() => {
  state = run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
  const starters = players(state.starters);
  const chemistry = calculateChemistry(state.formation, state.starters);
  user = {
    userClubId: USER_CLUB_ID,
    starters,
    bench: players(state.bench),
    formation: state.formation,
    tactic: 'balanced',
    chemistry: chemistry.total,
    ratings: calculateTeamRatings(state.formation, starters, chemistry.total, null, chemistry.slotSynergies),
    managerTraitId: null,
  };
});

/** The same two clubs, the same seed: only the ground differs. */
function play(seed: string, opts: { neutral?: boolean; userHome?: boolean; live?: boolean } = {}) {
  const season = state.season!;
  const opp = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
  const me = season.clubs.find((c) => c.id === USER_CLUB_ID)!;
  const [home, away] = opts.userHome === false ? [opp, me] : [me, opp];
  const roster = (id: string) => (id === USER_CLUB_ID ? [...user.starters, ...user.bench] : season.aiRosters[id]);
  const fixture: Fixture = {
    id: 'v1291r2',
    round: 1,
    homeTeamId: home.id,
    awayTeamId: away.id,
    ...(opts.neutral ? { neutralVenue: true } : {}),
    played: false,
  };
  let calls = 0;
  const next = createMatchRng(seed);
  const rng = () => {
    calls += 1;
    return next();
  };
  if (!opts.live) {
    return { result: simulateMatch(fixture, home, away, roster(home.id), roster(away.id), user, rng), calls: () => calls };
  }
  const half = simulateFirstHalf({
    fixture,
    homeClub: home,
    awayClub: away,
    homeRoster: roster(home.id),
    awayRoster: roster(away.id),
    userContext: user,
    rng,
  });
  const result = simulateSecondHalf({
    halftime: half,
    homeClub: home,
    awayClub: away,
    homeRoster: roster(home.id),
    awayRoster: roster(away.id),
    userContext: user,
    rng,
  });
  return { result, half, calls: () => calls };
}

const final = (over: Partial<MatchResult> = {}): MatchResult =>
  ({ ...play('v1291-final').result, competition: 'cup', competitionLabel: 'FA 컵 결승', ...over }) as MatchResult;

describe('v12.91 the revenge gambit only names players who left the manager\'s own club', () => {
  it('keeps players other clubs let go, and free agents he never owned, off the list', () => {
    const season = state.season!;
    const currentSquadIds = new Set([...user.starters, ...user.bench].map((p) => p.id));
    const strangers = Object.values(season.aiRosters)
      .flat()
      .filter((p) => !currentSquadIds.has(p.id))
      .slice(0, 5)
      .map((p) => p.id);
    const targets = collectRevengeTargetIds({
      season: {
        ...season,
        departedPlayerIds: strangers.slice(0, 3),
        userReleasedFaIds: [strangers[3]],
        userDepartedSeasonById: { [strangers[4]]: 1 },
      },
      dynasty: null,
      currentSquadIds,
    });
    expect([...targets.keys()]).toEqual([strangers[4]]);
    expect(targets.get(strangers[4])).toBe('sold');
  });
});

describe('v12.91 a one-off final is played on neutral ground', () => {
  it('takes the home edge out of the numbers and leaves every other match as it was', () => {
    const N = 24;
    let homeSum = 0;
    let awaySum = 0;
    for (let i = 0; i < N; i += 1) {
      const plain = play(`v1291-venue-${i}`).result;
      const neutral = play(`v1291-venue-${i}`, { neutral: true }).result;
      expect(plain.neutralVenue).toBeUndefined();
      expect(neutral.neutralVenue).toBe(true);
      homeSum += neutral.homeXg - plain.homeXg;
      awaySum += neutral.awayXg - plain.awayXg;
      // the flag switched off is not a third kind of match
      expect(play(`v1291-venue-${i}`).result.homeXg).toBe(plain.homeXg);
    }
    expect(homeSum / N).toBeLessThan(-0.05);
    expect(awaySum / N).toBeGreaterThan(0.05);
  });

  it('carries the ground through the 2D halves too', () => {
    const neutral = play('v1291-live', { neutral: true, live: true });
    expect(neutral.half!.neutralVenue).toBe(true);
    expect(neutral.result.neutralVenue).toBe(true);
    const plain = play('v1291-live', { live: true });
    expect(plain.half!.neutralVenue).toBeUndefined();
    expect(plain.result.neutralVenue).toBeUndefined();
  });

  it('marks only the last cup and UCL tie', () => {
    const node = { id: 'cup-x', homeTeamId: 'a', awayTeamId: 'b', played: false, result: null, winnerId: null };
    const at = (stage: string) => cupNodeToFixture({ ...node, stage } as never, 1).neutralVenue;
    expect(at('final')).toBe(true);
    for (const stage of ['r16', 'qf', 'sf']) expect(at(stage)).toBeUndefined();

    const tie = (stage: string) => ({ id: `t-${stage}`, stage, teamAId: USER_CLUB_ID, teamBId: 'b', winnerId: null, aggTeamA: 0, aggTeamB: 0 });
    const ucl = (stage: string, leg: 1 | 2) =>
      ({ stage, knockoutLeg: leg, ties: { playoff: [], r16: [], qf: [], sf: [], final: [], [stage]: [tie(stage)] } }) as unknown as UclTournamentState;
    expect(getUserKnockoutFixtureInfo(ucl('final', 1))?.fixture.neutralVenue).toBe(true);
    expect(getUserKnockoutFixtureInfo(ucl('sf', 1))?.fixture.neutralVenue).toBeUndefined();
    expect(getUserKnockoutFixtureInfo(ucl('sf', 2))?.fixture.neutralVenue).toBeUndefined();
  });

  it('reads the finals of an older save by their label, and nothing else', () => {
    const old = (competition: MatchResult['competition'], competitionLabel: string) =>
      isNeutralVenueMatch({ competition, competitionLabel });
    expect(old('cup', 'DFB-포칼 결승')).toBe(true);
    expect(old('ucl', 'UCL 결승')).toBe(true);
    for (const label of ['DFB-포칼 4강', 'DFB-포칼 준결승', 'UCL 4강 2차전', 'UCL 준결승 1차전']) {
      expect(old('cup', label), label).toBe(false);
      expect(old('ucl', label), label).toBe(false);
    }
    expect(old('league', '리그 결승')).toBe(false);
    expect(isNeutralVenueMatch(null)).toBe(false);
    expect(matchVenueLabel(resolveMatchVenue(final(), USER_CLUB_ID))).toBe('중립');
    expect(historyVenueLabel({ competition: 'cup', label: 'FA 컵 결승', isHome: true })).toBe('중립');
    expect(historyVenueLabel({ competition: 'cup', label: 'FA 컵 4강', isHome: false })).toBe('원정');
    expect(historyVenueLabel({ competition: 'league', label: '3R', isHome: true })).toBe('홈');
  });

  it('keeps the final out of the home and away records but inside the season total', () => {
    const season = state.season!;
    const matches = [play('v1291-a').result, play('v1291-b', { userHome: false }).result, final()];
    const a = computeMatchesOnlyAnalytics({ matches, clubs: season.clubs, competitionScope: 'combined' });
    expect([a.homeRecord.played, a.awayRecord.played, a.neutralRecord?.played]).toEqual([1, 1, 1]);
    expect(a.played).toBe(3);
    expect(a.goalsFor).toBe(a.homeRecord.gf + a.awayRecord.gf + a.neutralRecord!.gf);
    const html = renderToStaticMarkup(
      createElement(GameProvider, null, createElement(TeamAnalyticsTab, { teamAnalytics: a, squadRows: [] } as never)),
    );
    expect(html).toContain('중립 (1경기)');

    const league = computeMatchesOnlyAnalytics({ matches: matches.slice(0, 2), clubs: season.clubs });
    expect(league.neutralRecord).toBeUndefined();
  });

  it('does not sell home tickets for a final', () => {
    const season = state.season!;
    const revenue = (cupMatches: MatchResult[]) =>
      computeSeasonMatchdayRevenue({
        leagueMatches: [play('v1291-a').result],
        cupMatches,
        clubs: season.clubs,
        standings: season.standings,
        squad: user.starters,
      });
    const none = revenue([]);
    expect(revenue([final()]).homeMatchesPlayed).toBe(none.homeMatchesPlayed);
    expect(revenue([final({ competitionLabel: 'FA 컵 4강' })]).homeMatchesPlayed).toBe(none.homeMatchesPlayed + 1);
  });
});

describe('v12.91 the phone and the multi league name the match, not a step number', () => {
  it('shows the UCL knockout leg a message came after', () => {
    const template = PRESS_CONFERENCE_EVENTS[0];
    const ask = (round: number, roundLabel?: string) =>
      addInboxQuestion(createInboxState(), {
        template,
        streak: 0,
        opponentName: 'FC 바이에른 뮌헨',
        rank: 1,
        captainName: null,
        seasonNumber: 1,
        round,
        competition: 'ucl',
        ...(roundLabel ? { roundLabel } : {}),
        matchIndex: 40,
      });
    const shown = (round: number, roundLabel?: string) =>
      renderToStaticMarkup(
        createElement(
          GameProvider,
          null,
          createElement(PhoneThreadList, {
            threads: buildPhoneThreads(buildPhoneMessages([], ask(round, roundLabel))),
            seasonNumber: 1,
            onOpen: () => {},
          }),
        ),
      );
    expect(shown(14, 'UCL 4강 2차전')).toContain('UCL 4강 2차전');
    expect(shown(16)).toContain('UCL 토너먼트');
    expect(shown(16)).not.toContain('UCL 16R');
    expect(shown(3)).toContain('UCL 3R');
  });

  it('keeps a text of the UCL weeks above one of the last league weeks', () => {
    const inbox = addInboxQuestion(createInboxState(), {
      template: ALL_MANAGER_EVENTS.find((e) => e.category === 'locker_room')!,
      target: undefined,
      streak: 0,
      opponentName: 'FC 바이에른 뮌헨',
      rank: 1,
      captainName: null,
      seasonNumber: 1,
      round: 2,
      competition: 'ucl',
      matchIndex: 41,
    });
    const desk: ClubBusinessEvent[] = [
      { id: 'desk-38', kind: 'sponsor_goal_met', seasonNumber: 1, round: 38, sender: '스폰서', title: '정산', body: '정산', cashDeltaM: 1, tone: 'positive' },
    ];
    const days = buildPhoneMessages(desk, inbox).map((m) => `${m.competition} ${m.round}`);
    expect(days).toEqual(['ucl 2', 'league 38']);
  });

  it('hands the press the cup and its round in a multi league', () => {
    const humans: MpLeagueHuman[] = [0, 1].map((i) => ({
      playerId: `p${i + 1}`,
      clubId: mpHumanClubId(i),
      nickname: `감독${i + 1}`,
      avatar: DEFAULT_MANAGER_AVATAR,
      profile: { name: `FC 친구${i + 1}`, shortName: `F${i + 1}`, primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' },
      managerTraitId: 'big_game_hunter',
    }));
    const other = run(createInitialState(), { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' });
    const used = new Set(user.starters.concat(user.bench).map((p) => p.id));
    const second = {
      starters: players(other.starters).map((p) => (used.has(p.id) ? { ...p, id: `${p.id}-b` } : p)),
      bench: players(other.bench).map((p) => (used.has(p.id) ? { ...p, id: `${p.id}-b` } : p)),
      formation: other.formation,
    };
    const squads: Record<string, MpSquadInput> = {
      [humans[0].clubId]: { managerTraitId: 'big_game_hunter', formation: state.formation, tactic: 'balanced', starters: user.starters, bench: user.bench },
      [humans[1].clubId]: { managerTraitId: 'big_game_hunter', tactic: 'balanced', ...second },
    };
    let s = createMpLeagueSeason({
      roomId: 'v1291r2',
      seasonKey: 'v1291r2',
      settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: false }),
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      humans,
      squads,
      rng: createMatchRng('v1291r2'),
    });
    const seen = new Map<string, string>();
    for (let i = 0; i < 400 && s.round < 9; i += 1) {
      const kind = s.flow.kind;
      const before = s;
      if (kind === 'consent') s = grantMpLeagueConsent(s);
      else if (kind === 'cast') s = endMpLeagueCast(s);
      else if (kind === 'transfer') s = closeMpLeagueTransferWindow(s);
      else if (kind === 'event') {
        for (const h of s.humans) {
          const ev = s.perHuman[h.clubId]?.events.activeEvent;
          if (ev) s = resolveMpLeagueEvent(s, { squads }, h.clubId, ev.choices[0].id);
        }
      } else if (kind === 'auto') s = runMpLeague(s, { squads });
      for (const h of humans) {
        const last = s.perHuman[h.clubId]?.lastMatch;
        if (last) seen.set(last.competitionLabel ?? '(없음)', last.competition ?? '(없음)');
      }
      if (s === before) break;
    }
    expect(seen.has('(없음)')).toBe(false);
    const cup = [...seen].filter(([, c]) => c === 'cup').map(([label]) => label);
    expect(cup.length).toBeGreaterThan(0);
    for (const label of cup) {
      expect(label).toMatch(/16강/);
      expect(label).not.toMatch(/^리그/);
    }
  }, 60_000);

  it('writes the club name once beside the manager', () => {
    const club_profile = { name: 'FC 유나이티드', shortName: 'FCU', primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' as const };
    const rows = withDistinctClubNames([
      { nickname: '김철수', club_profile },
      { nickname: '박영희', club_profile },
    ]);
    expect(rows.map((r) => r.club_profile.name)).toEqual(['김철수 · FC 유나이티드', '박영희 · FC 유나이티드']);
    expect(rows.map((r) => clubNameBesideManager(r.club_profile.name, r.nickname))).toEqual(['FC 유나이티드', 'FC 유나이티드']);
    // a club that only begins with the same letters keeps its whole name
    expect(clubNameBesideManager('서울 유나이티드', '서울')).toBe('서울 유나이티드');
    expect(clubNameBesideManager('FC 유나이티드', '')).toBe('FC 유나이티드');
  });

  it('opens a returning 1v1 screen on the break the match has reached', () => {
    const key = (k: string) => [null, `${k}:m1`];
    expect(resolveMpReentryBreak('m1', 'second_half', key('extra_time_break'))).toBe('extra_time_break');
    expect(resolveMpReentryBreak('m1', 'first_half', key('halftime'))).toBe('halftime');
    expect(resolveMpReentryBreak('m1', 'extra_time', key('extra_time_ht'))).toBe('extra_time_ht');
    // a key left over from the break before, another match, or a closed report changes nothing
    expect(resolveMpReentryBreak('m1', 'second_half', key('halftime'))).toBeNull();
    expect(resolveMpReentryBreak('m2', 'second_half', key('extra_time_break'))).toBeNull();
    expect(resolveMpReentryBreak('m1', 'extra_time_2', key('extra_time_ht'))).toBeNull();
    expect(resolveMpReentryBreak('m1', 'first_half', [undefined, 'ack:m1'])).toBeNull();
  });
});

describe('v12.91 a label is written once and a long club name is not cut', () => {
  const page = (node: ReactElement) => renderToStaticMarkup(createElement(GameProvider, null, node));
  const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('names the round once at the head of the waiting room', () => {
    const season = state.season!;
    const opponent = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const room = (isFinal: boolean, roundLabel: string) =>
      textOf(
        page(
          createElement(MatchdayLockerTunnelView, {
            opponent,
            opponentRoster: season.aiRosters[opponent.id],
            isHome: true,
            isFinal,
            competitionLabel: 'UCL',
            roundLabel,
            headerAccent: 'ucl',
            walkinMode: 'always',
            onWalkinModeChange: () => {},
            onEnterLive2D: () => {},
            onClose: () => {},
            activeTactic: 'balanced',
            defaultTactic: 'balanced',
            formation: state.formation,
            starters: state.starters,
            bench: state.bench,
            chemistry: 50,
            managerTraitId: null,
          } as unknown as ComponentProps<typeof MatchdayLockerTunnelView>),
        ),
      );
    const finalRoom = room(true, '결승');
    expect(finalRoom).toContain('UCL · 결승');
    expect(finalRoom).toContain('중립 구장');
    expect(finalRoom).not.toContain('결승 · 중립 구장');
    expect(room(false, '4강 2차전')).toContain('홈 대기실');
    // the UCL screen hands over the bare competition: its own label already ends with the round
    const handed = [...uclDashboardSrc.matchAll(/competitionLabel=\{\s*([\s\S]*?)\}\s*\n\s*roundLabel=/g)].map((m) => m[1]);
    expect(handed.length).toBeGreaterThan(0);
    for (const code of handed) expect(code).not.toContain('nextKnockoutInfo.competitionLabel');
  });

  it('introduces a dream-match manager without doubling the word', () => {
    const list = textOf(page(createElement(DreamMatchArena)));
    expect(list).toMatch(/루이스 엔리케 · 감독 OVR 95/);
    expect(list).not.toMatch(/감독 \(감독 OVR/);
  });

  it('wraps a long club name so the points column stays on a phone screen', () => {
    const season = state.season!;
    const long = '김철수 · FC 유나이티드 드림';
    const clubsById = Object.fromEntries(season.clubs.map((c) => [c.id, c]));
    const standings = season.standings.map((r) => (r.isUser ? { ...r, teamName: long } : r));
    const html = page(createElement(StandingsTable, { standings, clubsById }));
    const at = html.indexOf(`>${long}`);
    expect(at).toBeGreaterThan(0);
    const cell = html.slice(html.lastIndexOf('class="', at), at);
    expect(cell).toContain('break-keep');
    expect(cell).not.toContain('truncate');
  });
});
