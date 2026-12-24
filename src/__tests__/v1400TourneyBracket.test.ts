import { createElement } from 'react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TourneyBracket } from '../components/tourney/TourneyBracket';
import bracketSrc from '../components/tourney/TourneyBracket.tsx?raw';
import arenaSrc from '../components/tourney/MixedTournamentArena.tsx?raw';
import roomSrc from '../components/tourney/TourneyMatchRoom.tsx?raw';
import { TourneyFinishScreen } from '../components/tourney/TourneyFinishScreen';
import finishSrc from '../components/tourney/TourneyFinishScreen.tsx?raw';
import { TourneyMatchDetailModal } from '../components/tourney/TourneyMatchDetailModal';
import detailSrc from '../components/tourney/TourneyMatchDetailModal.tsx?raw';
import { TourneyResultScreen } from '../components/tourney/TourneyResultScreen';
import resultSrc from '../components/tourney/TourneyResultScreen.tsx?raw';
import { getTourneyTeamLabel, tourneyDecidedText } from '../components/tourney/tourneyTeamLabel';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { getPlayerFormerClubs } from '../data/formerClubs';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { MASTERY_BY_ID } from '../data/masteryCodex';
import { TOURNEY_THEMES } from '../data/tournamentThemes';
import { ACTIVE_PLAYERS, LEAGUES, LEGEND_PLAYERS } from '../engine/dataLoader';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import {
  createTourneyRun,
  createTourneySetup,
  drawTourneyBracket,
  finishUserTie,
  getChampionId,
  getStagePairs,
  getUserRecords,
  getUserTie,
  resolveTourneyTeam,
  TOURNEY_STAGES,
} from '../engine/mixedTournamentEngine';
import {
  getTourneyHookHistory,
  getTourneyRoundHook,
  renderAllHookLines,
  spokenPlayerName,
  TOURNEY_LEGEND_NOTES,
} from '../engine/tourneyRoundHooks';
import { GameProvider } from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { MatchEvent, MatchResult } from '../types/league';
import type { TourneyMatchRecord, TourneyRun, TourneySquad, TourneyStage, TourneyTeam } from '../types/mixedTournament';
import type { Player } from '../types/player';
import { josa } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';
import { CLICHE, wrongParticle } from './newsBankLint';

/** The server renderer never complains about two children with one key, so every element is read as it is made. */
const keyWatch = vi.hoisted(() => {
  const repeated: string[] = [];
  const read = (node: unknown): void => {
    if (!Array.isArray(node)) return;
    const seen = new Set<string>();
    for (const child of node) {
      read(child);
      const key = (child as { key?: string | null } | null)?.key;
      if (key == null) continue;
      if (seen.has(key)) repeated.push(key);
      seen.add(key);
    }
  };
  const wrap = <T extends Record<string, unknown>>(runtime: T): T => {
    const out: Record<string, unknown> = { ...runtime };
    for (const name of ['jsx', 'jsxs', 'jsxDEV']) {
      const make = runtime[name];
      if (typeof make !== 'function') continue;
      out[name] = (...args: unknown[]) => {
        read((args[1] as { children?: unknown } | null)?.children);
        return make(...args);
      };
    }
    return out as T;
  };
  return { repeated, wrap };
});
vi.mock('react/jsx-dev-runtime', async (original) => keyWatch.wrap(await original<Record<string, unknown>>()));
vi.mock('react/jsx-runtime', async (original) => keyWatch.wrap(await original<Record<string, unknown>>()));

const page = (node: ReactElement) => renderToStaticMarkup(createElement(GameProvider, null, node));
const nothing = () => {};

function squad(clubName = '테스트 FC', managerName = '김감독', from = 'hist-1314-juventus'): TourneySquad {
  const team = resolveTourneyTeam(from)!;
  return {
    source: 'draft',
    sourceLabel: '새로 뽑은 팀',
    userClub: { name: clubName, shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' },
    manager: { name: managerName, avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka', rerollsRemaining: 0, hasSpun: true },
    formation: team.club.formation,
    defaultTactic: 'possession',
    starters: team.starters,
    bench: team.bench.slice(0, 5),
  } as TourneySquad;
}

const start = (themeId: TourneyRun['setup']['themeId'], seed: string, mine = squad(), attempt = 1) =>
  createTourneyRun({
    attempt,
    setup: createTourneySetup({ themeId, seed }, '2026-12-21', false),
    squad: mine,
    runId: `b-${themeId}-${seed}`,
  });

/** The user's match with a score of our choosing; the goals go to real men of both sides. */
function fakeResult(run: TourneyRun, mine: number, theirs: number, pens: [number, number] | null, rng: () => number): MatchResult {
  const { opponent } = getUserTie(run)!;
  const goals = (n: number, teamId: string, team: { starters: { name: string }[] }): MatchEvent[] =>
    Array.from({ length: n }, () => {
      const own = rng() < 0.05;
      // three regular scorers, so somebody leads the list now and then
      const name = team.starters[8 + Math.floor(rng() * 3)].name;
      return {
        minute: 1 + Math.floor(rng() * 90),
        half: 1,
        type: 'goal',
        teamId,
        description: '골',
        ...(own ? { isOwnGoal: true, ownGoalPlayerName: '상대 수비수' } : { scorerName: name }),
      } as MatchEvent;
    });
  const winnerTeamId = pens && pens[0] > pens[1] ? USER_CLUB_ID : opponent.club.id;
  return {
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opponent.club.id,
    homeGoals: mine,
    awayGoals: theirs,
    homeFormation: run.squad.formation,
    awayFormation: opponent.club.formation,
    homeTactic: 'possession',
    awayTactic: opponent.club.defaultTactic,
    momPlayerId: run.squad.starters[9].id,
    momPlayerName: run.squad.starters[9].name,
    momRating: 8.4,
    playerRatings: [
      { playerId: run.squad.starters[9].id, teamId: USER_CLUB_ID },
      { playerId: opponent.starters[9].id, teamId: opponent.club.id },
    ],
    events: [...goals(mine, USER_CLUB_ID, run.squad), ...goals(theirs, opponent.club.id, opponent)],
    ...(pens
      ? {
          extraTime: {
            homeEtGoals: 0,
            awayEtGoals: 0,
            etEvents: [],
            penalties: { homePenGoals: pens[0], awayPenGoals: pens[1], kicks: [], winnerTeamId },
            winnerTeamId,
          },
        }
      : {}),
  } as unknown as MatchResult;
}

/** Plays the user's next match: a win more often than not, a shoot-out now and then. */
function playNext(run: TourneyRun, rng: () => number): { run: TourneyRun; result: MatchResult } {
  const win = rng() < 0.9;
  const level = rng() < 0.25;
  const low = Math.floor(rng() * 3);
  const high = level ? low : low + 1 + Math.floor(rng() * 3);
  const pens: [number, number] | null = level ? (win ? [4, 3] : [3, 5]) : null;
  const result = fakeResult(run, win ? high : low, win ? low : high, pens, rng);
  return { run: finishUserTie(run, result), result };
}

/** A run that ends the way we want: every match won, or lost in the given stage. */
function playUntil(run: TourneyRun, lostIn: TourneyStage | null, pens: [number, number] | null = null) {
  const rng = createMatchRng(run.runId);
  let now = run;
  let result: MatchResult | null = null;
  let stage: TourneyStage = 'r16';
  while (now.status === 'playing') {
    stage = now.stage;
    const lose = stage === lostIn;
    const score: [number, number] = pens && (lose || lostIn === null) ? [1, 1] : lose ? [0, 2] : [3, 1];
    result = fakeResult(now, score[0], score[1], score[0] === score[1] ? pens : null, rng);
    now = finishUserTie(now, result);
  }
  return { run: now, result: result!, stage };
}

// ── The line before each match ──────────────────────────────────────────────

const has = (m: TourneyMatchRecord, id: string) => m.homeId === id || m.awayId === id;
const rival = (m: TourneyMatchRecord, id: string) => (m.homeId === id ? m.awayId : m.homeId);
const gf = (m: TourneyMatchRecord, id: string) => (m.homeId === id ? m.homeGoals : m.awayGoals);
const ga = (m: TourneyMatchRecord, id: string) => (m.homeId === id ? m.awayGoals : m.homeGoals);
const total = (list: TourneyMatchRecord[], read: (m: TourneyMatchRecord) => number) =>
  list.map(read).reduce((a, b) => a + b, 0);
const nameOf = (id: string) => resolveTourneyTeam(id)!.club.name;

interface Claim {
  text: string;
  run: TourneyRun;
  opp: TourneyTeam;
  mine: TourneyMatchRecord[];
  theirs: TourneyMatchRecord[];
}

/** Reads a line the way a player would and looks every number and name up in the run. */
const read = (c: Claim, re: RegExp): string[] => {
  const m = re.exec(c.text);
  expect(m, c.text).not.toBeNull();
  return m!.slice(1);
};
const team = (id: string) => resolveTourneyTeam(id)!;
const spoken = (p: { name: string }) => spokenPlayerName(p.name);
const clubOf = (t: TourneyTeam) => (t.kind === 'era' ? `era ${t.id}` : t.club.name.replace(/^\d\d-\d\d /, ''));
const drawn = (c: Claim) => c.run.slots.filter((id) => id !== USER_CLUB_ID).map(team);
const others = (c: Claim) => drawn(c).filter((t) => t.id !== c.opp.id);
const myMen = (c: Claim) => [...c.run.squad.starters, ...c.run.squad.bench];
const theirMen = (t: TourneyTeam) => [...t.starters, ...t.bench];
const stageOf = (label: string): TourneyStage => ({ '16강': 'r16', '8강': 'qf', '4강': 'sf', 결승: 'final' })[label] as TourneyStage;
const lastOf = (list: TourneyMatchRecord[], label: string) => {
  const m = list.at(-1)!;
  expect(m.stage).toBe(stageOf(label));
  return m;
};
/** '두 경기에서', '16강에서': everything the team has played so far */
const expectSpan = (list: TourneyMatchRecord[], span: string) =>
  expect(span).toBe(['', '16강에서', '두 경기에서', '세 경기에서'][list.length]);
const expectFavourite = (c: Claim, name: string) => {
  const best = Math.max(...drawn(c).map((t) => t.strength));
  expect(drawn(c).filter((t) => t.strength === best).map((t) => t.club.name)).toContain(name);
};
const expectSoleTop = (list: TourneyMatchRecord[], id: string, name: string, goals: number) => {
  const names = list.flatMap((m) => m.scorers).filter((s) => s.teamId === id && !s.ownGoal).map((s) => s.name);
  const counts = [...new Set(names)].map((n) => ({ n: spokenPlayerName(n), at: names.filter((x) => x === n).length }));
  expect(counts.filter((x) => x.at >= goals)).toEqual([{ n: name, at: goals }]);
};
/** '0-2' in the user's or the opponent's own order of reading, at some moment of the match */
const expectTrailed = (m: TourneyMatchRecord, id: string, us: number, them: number) => {
  expect(them - us).toBeGreaterThanOrEqual(2);
  const states = m.scorers.map((_, i) => {
    const soFar = m.scorers.slice(0, i + 1);
    return `${soFar.filter((s) => s.teamId === id).length}-${soFar.filter((s) => s.teamId !== id).length}`;
  });
  expect(states).toContain(`${us}-${them}`);
  expect(m.winnerId).toBe(id);
};
const expectComeback = (m: TourneyMatchRecord, id: string, us: string, them: string, how: string) => {
  expectTrailed(m, id, Number(us), Number(them));
  expect(how).toMatch(m.penalties ? /^승부차기까지 가서$/ : new RegExp(`^${gf(m, id)}-${ga(m, id)}(으로|로)$`));
};
const expectWay = (m: TourneyMatchRecord, how: string) =>
  expect(how).toMatch(
    m.penalties
      ? /^승부차기로$/
      : new RegExp(`^${Math.max(m.homeGoals, m.awayGoals)}-${Math.min(m.homeGoals, m.awayGoals)}(으로|로)$`),
  );

const CLAIMS: Record<string, (c: Claim) => void> = {
  again: (c) => {
    const [said] = read(c, /^같은 대진 (두 |세 |네 |다섯 |\d+)번째 도전입니다\.$/);
    expect({ '두 ': 2, '세 ': 3, '네 ': 4, '다섯 ': 5 }[said] ?? Number(said)).toBe(c.run.attempt);
    expect(c.run.attempt).toBeGreaterThan(1);
    expect(c.run.stage).toBe('r16');
  },
  club_in_draw: (c) => {
    const [who] = read(c, /^이 대진에는 (.+)도 나옵니다\.$/);
    const kin = others(c).filter((t) => clubOf(t) === clubOf(c.opp));
    expect(who).toContain(clubOf(c.opp));
    expect((who.match(/\d\d-\d\d/g) ?? []).sort()).toEqual(kin.flatMap((t) => t.seasonLabel ?? []).sort());
    expect(who.includes('지금의')).toBe(kin.some((t) => t.kind === 'current'));
  },
  manager_in_draw: (c) => {
    const [manager, teams] = read(c, /^(.+)(?:은|는) 이 대진에서 (.+) 이끕니다\.$/);
    expect(manager).toBe(formatManagerTitle(c.opp.managerName));
    const led = others(c).filter((t) => t.managerName === c.opp.managerName);
    expect(led.length).toBeGreaterThan(0);
    if (led.length > 2) expect(teams).toBe(`${led.length}팀을 더`);
    else for (const t of led) expect(teams).toContain(t.club.name);
  },
  star_twice: (c) => {
    const [name, at] = read(c, /^(.+)(?:은|는) 이 대진에서 (.+) 선수로도 나옵니다\.$/);
    const man = c.opp.starters.find((p) => spoken(p) === name)!;
    const other = others(c).find((t) => t.club.name === at)!;
    expect(clubOf(other)).not.toBe(clubOf(c.opp));
    expect(theirMen(other).some((p) => spoken(p) === name && p.nationality === man.nationality)).toBe(true);
  },
  only_league: (c) => {
    const [league, opp] = read(c, /^상대 팀 가운데 (.+) 팀은 (.+)뿐입니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    const { id } = LEAGUES.find((l) => l.koreanName === league)!;
    expect(drawn(c).filter((t) => t.leagueId === id)).toEqual([c.opp]);
  },
  across: (c) => {
    const [name] = read(c, /^대진 반대편에서 가장 강한 팀은 (.+)입니다\. 만난다면 결승입니다\.$/);
    const half = c.run.slots.indexOf(USER_CLUB_ID) < 8 ? c.run.slots.slice(8) : c.run.slots.slice(0, 8);
    const best = Math.max(...half.map((id) => team(id).strength));
    expect(half.map(team).find((t) => t.club.name === name)?.strength).toBe(best);
  },
  both_sides: (c) => {
    const pairs = myMen(c).filter((p) =>
      theirMen(c.opp).some((q) => spoken(q) === spoken(p) && q.nationality === p.nationality && q.position === p.position),
    );
    const names = [...new Set(pairs.filter((p) => p.ovr >= 85).map(spoken))];
    if (names.length > 2) {
      const [first, count] = read(c, /^(.+) 등 (\d+)명이 양 팀에 다 있습니다\.$/);
      expect(names).toContain(first);
      expect(names).toHaveLength(Number(count));
      return;
    }
    const [who] = read(c, /^(.+)(?:이|가) 양 팀에 다 있습니다\.$/);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(who).toContain(name);
  },
  old_club: (c) => {
    const [name, club] = read(c, /^(.+)(?:이|가) 옛 소속 팀 (.+)(?:을|를) 만납니다\.$/);
    expect(club).toBe(clubOf(c.opp));
    expect(getPlayerFormerClubs(myMen(c).find((p) => spoken(p) === name)!)).toContain(club);
    expect(theirMen(c.opp).map(spoken)).not.toContain(name);
  },
  own_past: (c) => {
    const [name, club, season] = read(c, /^(.+)(?:이|가) 소속 팀 (.+)의 (\d\d-\d\d) 시즌 선수들을 만납니다\.$/);
    expect(`${season} ${club}`).toBe(c.opp.club.name);
    const man = myMen(c).find((p) => spoken(p) === name)!;
    expect([man.club, Boolean(man.isLegend || man.classicEra)]).toEqual([club, false]);
  },
  legend: (c) => expect(c.text).toBe(TOURNEY_LEGEND_NOTES[c.opp.id]),
  next: (c) => {
    const pairs = getStagePairs(c.run, c.run.stage);
    const at = pairs.findIndex((p) => p.includes(USER_CLUB_ID));
    const names = pairs[at % 2 === 0 ? at + 1 : at - 1].map((id) => nameOf(id!));
    expect(c.run.matches.some((m) => m.stage === c.run.stage)).toBe(false);
    const [label, rest] = read(c, /^이기면 (8강|4강|결승)에서 (.+)$/);
    expect(TOURNEY_STAGES.indexOf(stageOf(label))).toBe(TOURNEY_STAGES.indexOf(c.run.stage) + 1);
    const favourite = /^우승 후보 (.+)(?:을|를) 만날 수 있습니다\.$/.exec(rest);
    if (favourite) {
      expect(names).toContain(favourite[1]);
      expectFavourite(c, favourite[1]);
    } else {
      expect(/^(.+) 또는 (.+)(?:을|를) 만납니다\.$/.exec(rest)!.slice(1)).toEqual(names);
    }
  },
  same_club: (c) => {
    const [label, before, now] = read(c, /^(.+)에서 이긴 (.+)에 이어 (.+)(?:을|를) 만납니다\.$/);
    const beaten = team(rival(c.mine.find((m) => m.stage === stageOf(label))!, USER_CLUB_ID));
    const named = (t: TourneyTeam) => (t.kind === 'current' ? `지금의 ${t.club.name}` : t.club.name);
    expect([before, now]).toEqual([named(beaten), named(c.opp)]);
    expect(clubOf(beaten)).toBe(clubOf(c.opp));
  },
  same_manager: (c) => {
    const [label, manager] = read(c, /^(.+)에 이어 또 (.+)의 팀입니다\.$/);
    expect(manager).toBe(formatManagerTitle(c.opp.managerName));
    const beaten = team(rival(c.mine.find((m) => m.stage === stageOf(label))!, USER_CLUB_ID));
    expect(beaten.managerName).toBe(c.opp.managerName);
  },
  my_comeback: (c) => {
    const [label, us, them, how] = read(c, /^(.+)에서 (\d)-(\d)(?:으로|로) 뒤지다가 (.+) 이겼습니다\.$/);
    expectComeback(lastOf(c.mine, label), USER_CLUB_ID, us, them, how);
  },
  their_comeback: (c) => {
    const [opp, label, us, them, how] = read(c, /^(.+)(?:은|는) (\S+)에서 (\d)-(\d)(?:으로|로) 뒤지다가 (.+) 이겼습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expectComeback(lastOf(c.theirs, label), c.opp.id, us, them, how);
  },
  both_shootouts: (c) => {
    expect(c.text).toBe('승부차기를 한 번씩 이기고 온 두 팀입니다.');
    for (const list of [c.mine, c.theirs]) expect(list.filter((m) => m.penalties)).toHaveLength(1);
  },
  my_shootout: (c) => {
    const [label, us, them] = read(c, /^(.+)은 승부차기에서 (\d+)-(\d+)(?:으로|로) 이겼습니다\.$/);
    expect(lastOf(c.mine, label).penalties).toEqual({ home: Number(us), away: Number(them) });
  },
  club_derby: (c) => {
    const [club, label, winner] = read(c, /^(.+)끼리 만난 (.+)에서는 (.+)(?:이|가) 이겼습니다\.$/);
    const m = c.run.matches.find(
      (x) => x.stage === stageOf(label) && !has(x, USER_CLUB_ID) && [x.homeId, x.awayId].every((id) => clubOf(team(id)) === club),
    )!;
    const won = team(m.winnerId);
    expect(winner).toBe(won.kind === 'current' ? '지금 팀' : `${won.seasonLabel} 시즌 팀`);
  },
  giant_beaten: (c) => {
    const [label, name] = read(c, /^(.+)에서 우승 후보 (.+)(?:을|를) 이겼습니다\.$/);
    expect(nameOf(rival(lastOf(c.mine, label), USER_CLUB_ID))).toBe(name);
    expectFavourite(c, name);
  },
  giant_killer: (c) => {
    const [opp, label, name] = read(c, /^(.+)(?:은|는) (\S+)에서 우승 후보 (.+)(?:을|를) 이겼습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expect(nameOf(rival(lastOf(c.theirs, label), c.opp.id))).toBe(name);
    expectFavourite(c, name);
  },
  giant_out: (c) => {
    const [name, label, by, pens] = read(c, /^우승 후보 (.+)(?:이|가) (\S+)에서 (.+)에 (승부차기로 )?졌습니다\.$/);
    expectFavourite(c, name);
    const m = c.run.matches.find((x) => x.stage === stageOf(label) && !has(x, USER_CLUB_ID) && nameOf(x.winnerId) === by)!;
    expect(nameOf(rival(m, m.winnerId))).toBe(name);
    expect(Boolean(m.penalties)).toBe(Boolean(pens));
    expect(by).not.toBe(c.opp.club.name);
  },
  giant_here: (c) => {
    const [name, label] = read(c, /^우승 후보 (.+)(?:을|를) (\S+)에서 만납니다\.$/);
    expect(stageOf(label)).toBe(c.run.stage);
    expect(name).toBe(c.opp.club.name);
    expectFavourite(c, name);
  },
  both_clean: (c) => {
    expect(c.text).toBe(
      c.run.stage === 'qf' ? '16강에서 한 골도 내주지 않은 두 팀이 만납니다.' : '두 팀 모두 여기까지 한 골도 내주지 않았습니다.',
    );
    expect([total(c.mine, (m) => ga(m, USER_CLUB_ID)), total(c.theirs, (m) => ga(m, c.opp.id))]).toEqual([0, 0]);
  },
  my_clean: (c) => {
    expectSpan(c.mine, read(c, /^내 팀은 (.+) 한 골도 내주지 않았습니다\.$/)[0]);
    expect(total(c.mine, (m) => ga(m, USER_CLUB_ID))).toBe(0);
  },
  their_defence: (c) => {
    const [opp, span, goals] = read(c, /^(.+)(?:은|는) (\S+ 경기에서) (한 골도|한 골밖에|두 골밖에) 내주지 않았습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expectSpan(c.theirs, span);
    expect(total(c.theirs, (m) => ga(m, c.opp.id))).toBe(['한 골도', '한 골밖에', '두 골밖에'].indexOf(goals));
  },
  their_shootout: (c) => {
    const [opp, label] = read(c, /^(.+)(?:은|는) (\S+)을 승부차기로 넘겼습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expect(lastOf(c.theirs, label).penalties).not.toBeNull();
  },
  their_attack: (c) => {
    const [opp, span, goals] = read(c, /^(.+)(?:은|는) (16강에서|\S+ 경기에서) (\d+)골을 넣었습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expectSpan(c.theirs, span);
    expect(total(c.theirs, (m) => gf(m, c.opp.id))).toBe(Number(goals));
    expect(Number(goals)).toBeGreaterThanOrEqual(3);
  },
  their_scorer: (c) => {
    const [name, goals] = read(c, /의 (.+)(?:이|가) 여기까지 (\d+)골을 넣었습니다\.$/);
    expect(c.text.startsWith(`${c.opp.club.name}의 ${name}`), c.text).toBe(true);
    expectSoleTop(c.theirs, c.opp.id, name, Number(goals));
  },
  my_scorer: (c) => {
    const [all, name, goals] = read(c, /^여기까지 (\d+)골\. 그중 (.+)(?:이|가) (\d+)골을 넣었습니다\.$/);
    expect(total(c.mine, (m) => gf(m, USER_CLUB_ID))).toBe(Number(all));
    expectSoleTop(c.mine, USER_CLUB_ID, name, Number(goals));
  },
  their_first: (c) => {
    const [opp, beaten, late, how] = read(c, /^(.+)(?:은|는) 16강에서 (.+)(?:을|를) (연장 끝에 )?(\S+) 이겼습니다\.$/);
    expect([opp, beaten]).toEqual([c.opp.club.name, nameOf(rival(c.theirs[0], c.opp.id))]);
    expect(Boolean(late)).toBe(c.theirs[0].extraTime && !c.theirs[0].penalties);
    expectWay(c.theirs[0], how);
  },
  their_road: (c) => {
    const [opp, a, howA, b, howB] = read(c, /^(.+?)(?:은|는) (.+)(?:을|를) (\S+), (.+)(?:을|를) (\S+) 이기고 4강에 왔습니다\.$/);
    expect(opp).toBe(c.opp.club.name);
    expect([a, b]).toEqual(c.theirs.map((m) => nameOf(rival(m, c.opp.id))));
    expectWay(c.theirs[0], howA);
    expectWay(c.theirs[1], howB);
  },
  my_road: (c) => {
    const beaten = read(c, /^(.+), (.+), (.+)(?:을|를) 차례로 이기고 결승에 왔습니다\.$/);
    expect(beaten).toEqual(c.mine.map((m) => nameOf(rival(m, USER_CLUB_ID))));
  },
};

const BANNED = /열여섯|한 번 지면|중립 구장|(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터|[—–]|준결승|베스트 XI|평균 OVR|명전|안방|원정|(^|\s)홈|undefined|NaN|null|\[object|감독 감독| {2}|\.(ts|tsx)\b/;

/** A name and the particle right after it. Hangul only; digits are wrongParticle's. */
function misfit(text: string, names: Iterable<string>): string | undefined {
  for (const name of names) {
    const last = name.charCodeAt(name.length - 1);
    if (last < 0xac00 || last > 0xd7a3) continue;
    const closed = (last - 0xac00) % 28 !== 0;
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const tail = /^(은|는|이|가|을|를)(?=[\s,.]|$)/.exec(text.slice(at + name.length));
      if (tail && '은이을'.includes(tail[1]) !== closed) return name + tail[1];
    }
  }
  return undefined;
}

describe('v14.0 the line before a match', () => {
  /** every state in which the user has a match to play, over all themes */
  const states: TourneyRun[] = [];
  beforeAll(() => {
    // an old team, two current ones and an era XI: each knows the opponents in another way
    const squads = ['hist-1314-juventus', 'lal-bar', 'epl-mci', 'era-00s-xi'].map((id) => squad('테스트 FC', '김감독', id));
    for (const theme of TOURNEY_THEMES) {
      for (let i = 0; i < 28; i += 1) {
        let run = start(theme.id, `h${i}`, squads[i % 4], i % 7 === 0 ? 2 : 1);
        const rng = createMatchRng(`hooks|${theme.id}|${i}`);
        while (run.status === 'playing') {
          states.push(run);
          run = playNext(run, rng).run;
        }
        expect(getTourneyRoundHook(run)).toBe('');
        expect(renderAllHookLines(run)).toEqual([]);
      }
    }
  }, 120_000);

  it('claims only what the run holds, for each of the lines', () => {
    const seen = new Map<string, number>();
    for (const run of states) {
      const opp = getUserTie(run)!.opponent;
      const mine = run.matches.filter((m) => has(m, USER_CLUB_ID));
      const theirs = run.matches.filter((m) => has(m, opp.id));
      for (const { id, text } of renderAllHookLines(run)) {
        CLAIMS[id]({ text, run, opp, mine, theirs });
        seen.set(id, (seen.get(id) ?? 0) + 1);
      }
    }
    // a line nobody ever sees would mean its condition is wrong
    expect([...seen.keys()].sort()).toEqual(Object.keys(CLAIMS).sort());
  }, 60_000);

  it('is plain Korean: no cliche, no banned word, no wrong particle', () => {
    for (const run of states) {
      const teams = run.slots.flatMap((id) => resolveTourneyTeam(id) ?? []);
      const opp = getUserTie(run)!.opponent;
      const names = [
        ...teams.map((t) => t.club.name),
        ...teams.map((t) => formatManagerTitle(t.managerName)),
        ...opp.starters.map((p) => p.name),
        ...[...run.squad.starters, ...run.squad.bench].map((p) => spokenPlayerName(p.name)),
      ];
      for (const { text } of renderAllHookLines(run)) {
        expect(misfit(text, names), text).toBeUndefined();
        expect(wrongParticle(text), text).toBeUndefined();
        const plain = names.reduce((out, n) => out.split(n).join('@'), text);
        expect(CLICHE.exec(plain)?.[0], text).toBeUndefined();
        expect(BANNED.exec(plain)?.[0], text).toBeUndefined();
        expect(text, text).not.toMatch(/\(\d0s\)/);
        expect(text.endsWith('.'), text).toBe(true);
        expect(text.length, text).toBeLessThanOrEqual(95);
      }
    }
  }, 60_000);

  it('is always there, and stays the same while the match is the same', () => {
    let changed = 0;
    for (const run of states) {
      const line = getTourneyRoundHook(run);
      expect(line).not.toBe('');
      expect(renderAllHookLines(run).map((l) => l.text)).toContain(line);
      // a new order of the same sixteen men is not a new match
      const { starters, bench } = run.squad;
      const swapped = { starters: [bench[0], ...starters.slice(1)], bench: [starters[0], ...bench.slice(1)] };
      expect(getTourneyRoundHook({ ...run, live: null, squad: { ...run.squad, ...swapped } })).toBe(line);
      if (getTourneyRoundHook({ ...run, attempt: run.attempt + 1 }) !== line) changed += 1;
    }
    expect(changed).toBeGreaterThan(0);
  }, 60_000);

  it('never uses one pattern twice in a cup, and reads the same after a reload', () => {
    const shown = new Map<string, string[]>();
    for (const run of states) {
      const lines = getTourneyHookHistory(run);
      expect(lines).toHaveLength(TOURNEY_STAGES.indexOf(run.stage) + 1);
      expect(new Set(lines.map((l) => l.id)).size, lines.map((l) => l.text).join(' | ')).toBe(lines.length);
      const key = `${run.runId}|${run.attempt}`;
      const before = shown.get(key) ?? [];
      expect(lines.slice(0, -1).map((l) => l.text)).toEqual(before);
      shown.set(key, [...before, getTourneyRoundHook(run)]);
    }
  }, 60_000);

  it('takes a rare fact before a common one', () => {
    let rare = 0;
    for (const run of states) {
      const used = new Set(getTourneyHookHistory(run).slice(0, -1).map((l) => l.id));
      const open = renderAllHookLines(run).filter((l) => !used.has(l.id));
      const shown = getTourneyHookHistory(run).at(-1)!;
      expect(shown.rank).toBe(Math.min(...open.map((l) => l.rank)));
      if (shown.rank === 1) rare += 1;
    }
    expect(rare).toBeGreaterThan(0);
  }, 60_000);

  it('does not call a club the old one of a man who plays there today', () => {
    let seen = 0;
    for (let i = 0; i < 200; i++) {
      const run = start(TOURNEY_THEMES[i % TOURNEY_THEMES.length].id, `today-${i}`);
      const { opponent } = getUserTie(run)!;
      const sixteen = [...opponent.starters, ...opponent.bench];
      const card = LEGEND_PLAYERS.find(
        (p) =>
          !sixteen.some((q) => q.name === p.name) &&
          getPlayerFormerClubs(p).includes(opponent.club.name) &&
          ACTIVE_PLAYERS.some((q) => q.name === p.name && q.club === opponent.club.name),
      );
      if (!card) continue;
      seen++;
      const alone = { ...run, squad: { ...run.squad, starters: [card], bench: [] } };
      expect(renderAllHookLines(alone).map((l) => l.id), card.name).not.toContain('old_club');
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('knows every past team, and only by what the game stores about it', () => {
    const entries = [...HISTORICAL_BENCHMARK_TEAMS, ...ERA_BEST_XI_DREAM_TEAMS];
    expect(Object.keys(TOURNEY_LEGEND_NOTES).sort()).toEqual(
      TOURNEY_THEMES.flatMap((t) => [...t.core, ...t.draws.flatMap((d) => d.from)])
        .filter((id, i, all) => /^(hist|era)-/.test(id) && all.indexOf(id) === i)
        .sort(),
    );
    for (const [id, note] of Object.entries(TOURNEY_LEGEND_NOTES)) {
      const { club } = team(id);
      expect(note.startsWith(club.name), note).toBe(true);
      const stored = JSON.stringify(entries.find((t) => t.id === id));
      for (const number of note.slice(club.name.length).match(/\d+(?:-\d+)?/g) ?? []) {
        expect(stored, `${id}: ${number}`).toContain(number);
      }
    }
    // the era XIs are described by their line-ups
    const starts = (id: string, name: string) => team(id).starters.some((p) => p.name.includes(name));
    const sits = (id: string, name: string) => team(id).bench.some((p) => p.name.includes(name));
    expect(sits('era-60s-xi', '에우제비우')).toBe(true);
    expect(['마리오 켐페스', '케빈 키건'].every((n) => sits('era-70s-xi', n))).toBe(true);
    expect(['마라도나', '플라티니'].every((n) => starts('era-80s-xi', n)) && sits('era-80s-xi', '지쿠')).toBe(true);
    expect(['바조', '피구', '호나우두'].every((n) => starts('era-90s-xi', n))).toBe(true);
    expect(['지단', '사비', '피를로'].every((n) => starts('era-00s-xi', n))).toBe(true);
    expect(['메시', '호날두'].every((n) => starts('era-10s-xi', n))).toBe(true);
  });

  it('stands in the tactics room only', () => {
    expect(roomSrc).toContain('getTourneyRoundHook(run)');
    expect(roomSrc).toContain('id="tourney-round-line"');
    expect(arenaSrc).not.toMatch(/tourneyRoundHooks|getTourneyRoundHook/);
  });
});

// ── Screens ─────────────────────────────────────────────────────────────────

const bracket = (run: TourneyRun, stage: TourneyStage | null = run.status === 'playing' ? run.stage : null) =>
  page(createElement(TourneyBracket, { slots: run.slots, matches: run.matches, userClub: run.squad.userClub, currentStage: stage }));
/** the bracket is drawn twice, for phones and for desktops; only the second one holds every stage */
const desktopTree = (html: string) => html.slice(html.indexOf('hidden lg:block'));
const buttonsOf = (html: string) => [...html.matchAll(/<button[^>]*aria-label="([^"]*경기 기록)"[^>]*>/g)].map((m) => m[1]);
/** no button inside another one */
const nestedButtons = (html: string) => {
  let depth = 0;
  let worst = 0;
  for (const m of html.matchAll(/<(\/?)button\b/g)) {
    depth += m[1] ? -1 : 1;
    worst = Math.max(worst, depth);
  }
  return worst > 1;
};

describe('v14.0 bracket', () => {
  beforeEach(() => {
    keyWatch.repeated.length = 0;
  });

  it('notices a repeated key at all', async () => {
    const { jsxDEV } = (await import('react/jsx-dev-runtime')) as unknown as {
      jsxDEV: (type: string, props: object, key?: string) => ReactElement;
    };
    jsxDEV('ul', { children: [jsxDEV('li', {}, 'a'), jsxDEV('li', {}, 'a')] });
    expect(keyWatch.repeated).toEqual(['a']);
  });

  it('draws the preview of every theme with sixteen named places and no repeated key', () => {
    for (const theme of TOURNEY_THEMES) {
      const slots = drawTourneyBracket(theme.id, 'w20261221');
      const html = page(createElement(TourneyBracket, { slots, matches: [], userClub: null, currentStage: null }));
      const tree = desktopTree(html);
      for (const id of slots) {
        const label = getTourneyTeamLabel(id, null)!;
        expect(tree, id).toContain(label.name);
        if (label.season) expect(tree, id).toContain(`>${label.season}</span>`);
      }
      expect(tree).toContain('내 팀');
      expect(html).not.toContain('<button');
      // seven ties after the first stage are still empty: two quiet places each
      expect(tree.match(/aria-label="미정"/g), theme.id).toHaveLength(14);
      expect(keyWatch.repeated, theme.id).toEqual([]);
    }
  });

  it('tells a current club from its own past at a glance', () => {
    for (const theme of TOURNEY_THEMES) {
      const labels = drawTourneyBracket(theme.id, 'a').map((id) => getTourneyTeamLabel(id, null)!);
      expect(new Set(labels.map((l) => `${l.season ?? ''}|${l.chip}|${l.name}`)).size, theme.id).toBe(16);
      for (const l of labels) {
        expect(l.chip).toBe({ user: '내 팀', current: '현역', historical: '역대', era: '베스트 11' }[l.kind]);
        expect(Boolean(l.season), l.id).toBe(l.kind === 'historical' || l.kind === 'era');
        expect(l.name, l.id).not.toMatch(/^\d/);
      }
    }
  });

  it('makes each finished tie a button and leaves the others alone', () => {
    let run = start('england_eras', 'a');
    const rng = createMatchRng('buttons');
    const done = { r16: 8, qf: 12, sf: 14, final: 15 } as const;
    expect(buttonsOf(desktopTree(bracket(run)))).toHaveLength(0);
    for (const stage of TOURNEY_STAGES) {
      expect(run.stage).toBe(stage);
      run = finishUserTie(run, fakeResult(run, 2, 1, null, rng));
      const html = bracket(run);
      const names = buttonsOf(desktopTree(html));
      expect(names).toHaveLength(done[stage]);
      expect(new Set(names).size).toBe(names.length);
      expect(nestedButtons(html)).toBe(false);
      expect(html.includes('진행 중')).toBe(run.status === 'playing');
    }
    expect(run.status).toBe('champion');
    expect(keyWatch.repeated).toEqual([]);
  });

  it('writes a shoot-out behind the winner, the winner’s kicks first', () => {
    const run = start('century_mix', 'a');
    const lost = finishUserTie(run, fakeResult(run, 1, 1, [3, 5], createMatchRng('p')));
    const html = bracket(lost);
    const record = getUserRecords(lost)[0];
    expect(tourneyDecidedText(record)).toBe('승부차기 3-5');
    expect(html).toContain('(5-3)');
    expect(html).not.toContain('(3-5)');
    const mine = buttonsOf(desktopTree(html)).find((l) => l.startsWith('16강') && l.includes('테스트 FC'))!;
    expect(mine).toContain('1 대 1');
  });

  it('reads the shoot-out out in the order of the two names, whichever side I am on', () => {
    const mine = { upper: 0, lower: 0 };
    for (let i = 0; mine.upper === 0 || mine.lower === 0; i += 1) {
      const run = start('century_mix', `order${i}`);
      const lost = finishUserTie(run, fakeResult(run, 1, 1, [3, 5], createMatchRng('p')));
      const label = buttonsOf(desktopTree(bracket(lost))).find((l) => l.startsWith('16강') && l.includes('테스트 FC'))!;
      const first = label.startsWith('16강 테스트 FC');
      mine[first ? 'upper' : 'lower'] += 1;
      expect(label).toContain(first ? '(승부차기 3-5)' : '(승부차기 5-3)');
    }
  });

  it('opens a record with both managers, minutes, penalties and own goals', () => {
    const run = start('tactician_war', 'a');
    const record: TourneyMatchRecord = {
      ...finishUserTie(run, fakeResult(run, 2, 1, null, createMatchRng('d'))).matches.find((m) => m.homeId === USER_CLUB_ID)!,
      scorers: [
        { teamId: USER_CLUB_ID, name: '가나다', minute: '45+2', penalty: true },
        { teamId: USER_CLUB_ID, name: '라마바', minute: '67', ownGoal: true },
        { teamId: getUserTie(run)!.opponent.id, name: '사아자', minute: '90+4' },
      ],
    };
    const html = page(
      createElement(TourneyMatchDetailModal, {
        record,
        userClub: run.squad.userClub,
        userManagerName: '홍길동',
        onClose: nothing,
      }),
    );
    for (const word of ['홍길동 감독', formatManagerTitle(getUserTie(run)!.opponent.managerName), '페널티킥', '자책골']) {
      expect(html).toContain(word);
    }
    for (const minute of ['45+2', '67', '90+4']) expect(html).toContain(minute);
    expect(html).toContain('aria-label="닫기"');
    expect(html).toContain('modal-close');
  });
});

const finish = (run: TourneyRun) =>
  page(createElement(TourneyFinishScreen, { run, onRetry: nothing, onNewDraw: nothing, onExit: nothing }));

describe('v14.0 after a match', () => {
  beforeEach(() => {
    keyWatch.repeated.length = 0;
  });

  it('shows the result with the way on, in every stage and for both outcomes', () => {
    for (const lostIn of ['r16', 'qf', 'sf', 'final', null] as const) {
      const { run, result, stage } = playUntil(start('spain_italy', 'zz9'), lostIn);
      const html = page(createElement(TourneyResultScreen, { run, stage, result, onContinue: nothing }));
      const opponent = getTourneyTeamLabel(getUserRecords(run).at(-1)!.awayId, null)!.fullName;
      expect(html).toContain(lostIn ? `${opponent}에 졌습니다` : `${josa(opponent, '을/를')} 꺾고 우승했습니다`);
      expect(html).toContain('최우수 선수');
      expect(html.includes('우승 화면')).toBe(lostIn === null);
      expect(html.includes('결과 보기')).toBe(lostIn !== null);
      expect(html.includes('다른 경기')).toBe(stage !== 'final');
      expect(nestedButtons(html)).toBe(false);
      expect(keyWatch.repeated).toEqual([]);
    }
    const first = start('spain_italy', 'zz9');
    const result = fakeResult(first, 1, 1, [4, 2], createMatchRng('r'));
    const run = finishUserTie(first, result);
    const html = page(createElement(TourneyResultScreen, { run, stage: 'r16', result, onContinue: nothing }));
    expect(html).toContain('승부차기 끝에');
    expect(html).toContain('이겼습니다');
    expect(html).toContain('승부차기 4-2');
    expect(html).toContain('8강 상대는');
    expect(html).toContain('대진표');
    expect(html).not.toContain('결과 보기');
  });

  it('writes the club of the best player before his name', () => {
    const first = start('spain_italy', 'zz9');
    const { opponent } = getUserTie(first)!;
    const result = fakeResult(first, 2, 1, null, createMatchRng('mom'));
    const screen = (mom: Player) => {
      const played = { ...result, momPlayerId: mom.id, momPlayerName: mom.name };
      const run = finishUserTie(first, played);
      const html = page(createElement(TourneyResultScreen, { run, stage: 'r16', result: played, onContinue: nothing }));
      return html.slice(html.indexOf('최우수 선수'), html.indexOf('경기 기록</button>'));
    };
    const mine = screen(first.squad.starters[9]);
    expect(mine.indexOf('TST</span>')).toBeGreaterThan(0);
    expect(mine.indexOf('TST</span>')).toBeLessThan(mine.indexOf('평점'));
    const theirs = screen(opponent.starters[9]);
    expect(theirs).toContain(`${opponent.club.shortName}</span>`);
    expect(theirs).not.toContain('TST</span>');
    // a man nobody has a rating for gets no club
    expect(screen({ ...first.squad.starters[9], id: 'nobody' })).not.toContain('TST</span>');
  });

  it('renders the champion with the cup, the road and the new masteries', () => {
    const played = playUntil(start('century_mix', 'a'), null).run;
    expect(getChampionId(played)).toBe(USER_CLUB_ID);
    const run: TourneyRun = { ...played, unlocked: ['cup_first_title'] };
    const html = finish(run);
    expect(html).toContain('테스트 FC 우승');
    expect(html.match(/새로 달성/g)).toHaveLength(1);
    const lastOpponent = getTourneyTeamLabel(getUserRecords(run).at(-1)!.awayId, null)!.fullName;
    expect(html).toContain(`결승에서 ${josa(lastOpponent, '을/를')} 3-1로 이겼습니다.`);
    for (const m of getUserRecords(run)) expect(html).toContain(getTourneyTeamLabel(m.awayId, null)!.name);
    for (const word of ['새 대진', '다시 도전', '결과 복사', '대진 링크 복사', '나가기', '마스터리 도감', '최다 득점']) {
      expect(html).toContain(word);
    }
    expect(html).toMatch(/>\d+\/24</);
    expect(nestedButtons(html)).toBe(false);
    expect(keyWatch.repeated).toEqual([]);
  });

  it('tells how the final was won', () => {
    const { run } = playUntil(start('century_mix', 'a'), null, [5, 4]);
    expect(finish(run)).toContain('승부차기 5-4로 이겼습니다.');
    const matches = run.matches.map((m) => (m.stage === 'final' ? { ...m, homeGoals: 2, penalties: null } : m));
    expect(finish({ ...run, matches })).toContain('연장 끝에 2-1로 이겼습니다.');
  });

  it('writes a top scorer without the tag of his card, unless two cards of one man are level', () => {
    const { run } = playUntil(start('century_mix', 'a'), 'r16');
    const goals = (...names: string[]) => {
      const matches = run.matches.map((m) =>
        m.homeId === USER_CLUB_ID ? { ...m, scorers: names.map((name) => ({ teamId: USER_CLUB_ID, name, minute: '9' })) } : m,
      );
      const html = finish({ ...run, matches });
      return html.slice(html.indexOf('최다 득점'), html.indexOf('</p>', html.indexOf('최다 득점')));
    };
    expect(goals('가레스 베일 (10s)', '가레스 베일 (10s)', '카카 (00s)')).toContain('>가레스 베일 2골<');
    expect(goals('가레스 베일 (10s)', '카카 (00s)')).toContain('>가레스 베일 · 카카 각\u00a01골<');
    expect(goals('호나우두 (R9) (90s)', '호나우두 (R9) (90s)')).toContain('>호나우두 2골<');
    expect(goals('라울 (00s)', '라울 (90s)')).toContain('>라울 (00s) · 라울 (90s) 각\u00a01골<');
  });

  it('takes no tap in its first moments, so a double tap on the result card cannot drop the run', () => {
    const { run } = playUntil(start('century_mix', 'a'), 'r16');
    expect(finish(run)).toContain('<div class="space-y-4 pointer-events-none"><section');
    expect(finishSrc).toContain('window.setTimeout(() => setReady(true), 600)');
  });

  it('names each mastery it hands over with its reward', () => {
    const { run } = playUntil(start('century_mix', 'a'), null);
    const ids = Object.values(MASTERY_BY_ID).map((m) => m.id);
    const html = finish({ ...run, unlocked: ids });
    expect(html.match(/새로 달성/g)).toHaveLength(ids.length);
    for (const { title, reward } of Object.values(MASTERY_BY_ID)) {
      expect(html).toContain(title);
      if (reward) expect(html).toContain(reward.label);
    }
  });

  it('is quieter after a defeat: how far it went and who took the cup', () => {
    const cases = [
      ['r16', '16강 탈락'],
      ['qf', '8강 탈락'],
      ['sf', '4강 탈락'],
      ['final', '준우승'],
    ] as const;
    for (const [stage, label] of cases) {
      const { run } = playUntil(start('underdog_cup', 'final'), stage, stage === 'qf' ? [2, 4] : null);
      const html = finish(run);
      expect(html).toContain(`테스트 FC ${label}`);
      expect(html).toContain(getTourneyTeamLabel(getChampionId(run)!, null)!.name);
      expect(html).not.toContain('ucl-confetti-piece');
      expect(html).not.toContain('새로 달성');
      expect(html).toContain(stage === 'qf' ? '승부차기 2-4로 졌습니다.' : '0-2로 졌습니다.');
      expect(buttonsOf(desktopTree(html))).toHaveLength(15);
      expect(keyWatch.repeated).toEqual([]);
    }
  });

  it('says so when the team that won the tie went on to win the cup', () => {
    let beatenByChampion = 0;
    for (let i = 0; i < 40; i += 1) {
      const { run } = playUntil(start('century_mix', `loss${i}`), 'r16');
      const last = getUserRecords(run).at(-1)!;
      const opponent = getTourneyTeamLabel(last.awayId, null)!.fullName;
      const wasChampion = getChampionId(run) === last.awayId;
      if (wasChampion) beatenByChampion += 1;
      expect(finish(run)).toContain(`>${wasChampion ? '우승한 ' : ''}${opponent}에 0-2로 졌습니다.<`);
    }
    expect(beatenByChampion).toBeGreaterThan(0);
    expect(beatenByChampion).toBeLessThan(40);
    const { run } = playUntil(start('century_mix', 'a'), 'final');
    expect(finish(run)).toContain('>결승에서 ');
  });

  it('draws every figure on whole pixels and leaves a beaten team its colours', () => {
    const { run } = playUntil(start('century_mix', 'a'), 'r16');
    expect(desktopTree(bracket(run))).not.toMatch(/<svg[^>]*opacity-/);
    expect(finish(playUntil(start('century_mix', 'a'), null).run)).toContain('w-24 sm:w-[120px]');
    // the relic sheet allows whole multiples of its grid only; the manager stands at his own size in the shirt's box
    expect(bracketSrc).toContain('id="mixed_cup_trophy" size={72}');
    expect(finishSrc).toMatch(/w-\[76px\][^>]*>\s*<PixelManagerAvatar[\s\S]*?size=\{48\}/);
  });

  it('keeps to the house rules in the source', () => {
    for (const [name, src] of Object.entries({ bracketSrc, finishSrc, detailSrc, resultSrc })) {
      expect(src, name).not.toMatch(/transition-all|backdrop-blur|zoom:|shadow-\[0_0_|outline-none|100vh|Math\.random/);
      const copy = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(copy, name).not.toMatch(/[—–]|준결승|베스트 XI|안방|원정|평균 OVR|명전|도전과제|트로피 룸|레거시 도감/);
    }
    expect(detailSrc).toContain('useBodyScrollLock');
    // the tournament never writes a save from its result screens
    for (const src of [bracketSrc, finishSrc, detailSrc, resultSrc]) expect(src).not.toMatch(/localStorage|dispatch\(/);
  });
});
