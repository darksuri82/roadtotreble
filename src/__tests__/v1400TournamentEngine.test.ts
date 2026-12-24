import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { TOURNEY_THEME_BY_ID, TOURNEY_THEMES } from '../data/tournamentThemes';
import { buildKnockoutTie, enterHalftime, startLiveMatch, startSecondHalf } from '../components/tourney/knockoutMatch';
import {
  createTourneyRun,
  createTourneySetup,
  drawTourneyBracket,
  finishUserTie,
  getChampionId,
  getStagePairs,
  getUserRecords,
  getUserTie,
  getWeeklyTourney,
  pickTourneyOpponents,
  playOpponentTie,
  resolveTourneyTeam,
  toMasteryCupRun,
  tourneyFinishLabel,
  TOURNEY_STAGES,
} from '../engine/mixedTournamentEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { getPlayerById } from '../engine/dataLoader';
import { parseTourneyRun } from '../engine/mixedTournamentSave';
import { USER_CLUB_ID } from '../engine/matchEngine';
import type { MatchResult } from '../types/league';
import type { TourneyRun, TourneySquad } from '../types/mixedTournament';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import { buildCupLink, formatCupCode, parseCupCode, parseCupInput, readCupCodeFromSearch } from '../utils/cupLink';

const SEEDS = ['w20261221', 'a', 'zz9', '7k3m2p', '0000', 'final'];

function squad(): TourneySquad {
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
  } as TourneySquad;
}

/** a result of the user's tie without playing it */
function result(run: TourneyRun, home: number, away: number, pens?: [number, number]): MatchResult {
  const opp = getUserTie(run)!.opponent.club.id;
  return {
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opp,
    homeGoals: home,
    awayGoals: away,
    events: [],
    ...(pens
      ? {
          extraTime: {
            homeEtGoals: 0,
            awayEtGoals: 0,
            etEvents: [],
            penalties: { homePenGoals: pens[0], awayPenGoals: pens[1], kicks: [], winnerTeamId: pens[0] > pens[1] ? USER_CLUB_ID : opp },
            winnerTeamId: pens[0] > pens[1] ? USER_CLUB_ID : opp,
          },
        }
      : {}),
  } as unknown as MatchResult;
}

const start = (themeId: TourneyRun['setup']['themeId'], seed: string, shared = false) =>
  createTourneyRun({ setup: createTourneySetup({ themeId, seed }, '2026-12-21', shared), squad: squad(), runId: `r-${themeId}-${seed}` });

afterEach(() => vi.restoreAllMocks());

describe('v14.0 tournament themes', () => {
  it('has ten themes whose ids can live in a link and whose teams all exist', () => {
    expect(TOURNEY_THEMES).toHaveLength(10);
    for (const t of TOURNEY_THEMES) {
      expect(t.id).toMatch(/^[a-z0-9_]{1,24}$/);
      expect(t.name).not.toContain('결승');
      const ids = [...t.core, ...t.draws.flatMap((d) => d.from)];
      expect(new Set(ids).size, t.id).toBe(ids.length);
      for (const id of ids) expect(resolveTourneyTeam(id), id).not.toBeNull();
      expect(t.core.length + t.draws.reduce((n, d) => n + d.count, 0), t.id).toBe(15);
      for (const d of t.draws) expect(d.from.length, t.id).toBeGreaterThan(d.count);
    }
  });

  it('says nothing in a blurb that the records do not hold', () => {
    const byId = new Map(HISTORICAL_BENCHMARK_TEAMS.map((t) => [t.id, t]));
    const hist = (id: keyof typeof TOURNEY_THEME_BY_ID) =>
      [...TOURNEY_THEME_BY_ID[id].core, ...TOURNEY_THEME_BY_ID[id].draws.flatMap((d) => d.from)].flatMap((x) => byId.get(x) ?? []);
    const ids = (list: { id: string }[]) => list.map((t) => t.id).sort();
    expect(ids(hist('treble_dynasty'))).toEqual(ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.isTreble)));
    expect(ids(hist('all_out_attack'))).toEqual(ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.goalsFor >= 100)));
    expect(Math.max(...hist('all_out_attack').map((t) => t.goalsFor))).toBe(byId.get('hist-1112-realmadrid')!.goalsFor);
    expect(byId.get('hist-1112-realmadrid')!.goalsFor).toBe(121);
    expect(ids(hist('iron_wall'))).toEqual(ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.goalsAgainst <= 24)));
    expect(Math.min(...hist('iron_wall').map((t) => t.goalsAgainst))).toBe(byId.get('hist-0405-chelsea')!.goalsAgainst);
    expect(byId.get('hist-0405-chelsea')!.goalsAgainst).toBe(15);
    expect(ids(hist('big_ear_reunion'))).toEqual(ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.uclWon)));
    expect(ids(hist('england_eras'))).toEqual(ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.leagueId === 'epl')));
    expect(ids(hist('spain_italy'))).toEqual(
      ids(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.leagueId === 'laliga' || t.leagueId === 'seriea')),
    );
    const managers = hist('tactician_war').map((t) => t.managerName);
    const n = (name: string) => managers.filter((m) => m === name).length;
    expect([n('펩 과르디올라'), n('조제 무리뉴'), n('알렉스 퍼거슨')]).toEqual([4, 3, 2]);
    expect(hist('underdog_cup')).toHaveLength(2);
    expect(TOURNEY_THEME_BY_ID.legends_xi.core).toHaveLength(6);
  });

  it('turns the ten themes once every ten Mondays', () => {
    const weeks = Array.from({ length: 11 }, (_, i) =>
      new Date(Date.UTC(2026, 11, 21) + i * 7 * 86_400_000).toISOString().slice(0, 10),
    );
    const themes = weeks.map((w) => getWeeklyTourney(w).themeId);
    expect(new Set(themes.slice(0, 10)).size).toBe(10);
    expect(themes[10]).toBe(themes[0]);
    expect(getWeeklyTourney('2026-12-21')).toEqual({ themeId: 'century_mix', seed: 'w20261221' });
    expect(getWeeklyTourney('2026-12-14').themeId).toBe('big_ear_reunion');
  });
});

describe('v14.0 tournament draw', () => {
  it('gives the same sixteen places for the same theme and seed, without a repeated team', () => {
    for (const t of TOURNEY_THEMES) {
      for (const seed of SEEDS) {
        const slots = drawTourneyBracket(t.id, seed);
        expect(drawTourneyBracket(t.id, seed)).toEqual(slots);
        expect(slots).toHaveLength(16);
        expect(new Set(slots).size).toBe(16);
        expect(slots.filter((s) => s === USER_CLUB_ID)).toHaveLength(1);
        expect([...slots].filter((s) => s !== USER_CLUB_ID).sort()).toEqual([...pickTourneyOpponents(t.id, seed)].sort());
        for (const id of t.core) expect(slots).toContain(id);
      }
    }
    expect(drawTourneyBracket('century_mix', 'a')).not.toEqual(drawTourneyBracket('century_mix', 'b'));
  });

  it('keeps the four strongest teams apart until the semi-finals and starts the user against a weak one', () => {
    for (const t of TOURNEY_THEMES) {
      for (const seed of SEEDS) {
        const slots = drawTourneyBracket(t.id, seed);
        const ranked = slots
          .filter((s) => s !== USER_CLUB_ID)
          .map((id) => resolveTourneyTeam(id)!)
          .sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))
          .map((x) => x.id);
        const quarterOf = (id: string) => Math.floor(slots.indexOf(id) / 4);
        expect(new Set(ranked.slice(0, 4).map(quarterOf)).size, `${t.id} ${seed}`).toBe(4);
        const me = slots.indexOf(USER_CLUB_ID);
        expect(ranked.slice(11)).toContain(slots[me % 2 === 0 ? me + 1 : me - 1]);
      }
    }
  });

  it('seeds a current club at the level the match engine plays it at', () => {
    // read from the engine itself (attack, midfield and defence with its manager and cohesion)
    const played = {
      'lal-rma': 91.41,
      'lig-psg': 90.74,
      'bun-bay': 90.17,
      'epl-ars': 90.17,
      'epl-che': 87.99,
      'ser-rom': 85.76,
      'epl-mun': 85.04,
      'lig-bre': 73.77,
    };
    for (const [id, level] of Object.entries(played)) {
      expect(Math.abs(resolveTourneyTeam(id)!.strength - level), id).toBeLessThan(0.5);
    }
    // historical and era ratings already hold all of it
    for (const id of ['hist-1415-barca', 'era-70s-xi']) {
      const { club, strength } = resolveTourneyTeam(id)!;
      expect(strength).toBe((club.att + club.mid + club.def) / 3);
      expect(strength).toBe(91);
    }
    // so the strongest club of today is seeded above them
    expect(resolveTourneyTeam('lal-rma')!.strength).toBeGreaterThan(resolveTourneyTeam('hist-1415-barca')!.strength);
  });

  it('writes a man who can appear in two teams of a draw the same way in both', () => {
    const nameIn = (teamId: string, slug: string) => {
      const { starters, bench } = resolveTourneyTeam(teamId)!;
      return [...starters, ...bench].find((p) => p.id.endsWith(slug))?.name;
    };
    const eraMan = (id: string) => ERA_BEST_XI_DREAM_TEAMS.flatMap((t) => [...t.starters, ...t.bench]).find((p) => p.id === id)?.name;
    expect([
      nameIn('hist-9899-manutd', 'schmeichel'),
      nameIn('hist-7172-ajax', 'krol'),
      nameIn('hist-7172-ajax', 'neeskens'),
      nameIn('hist-8889-milan', 'gullit'),
      nameIn('hist-2324-leverkusen', 'stanisic'),
      nameIn('hist-2425-psg', 'zaire_emery'),
    ]).toEqual([
      eraMan('era90-gk-1'),
      eraMan('era70-lb-1'),
      eraMan('era70-cdm-1'),
      eraMan('era80-b-4'),
      getPlayerById('act-0800')?.name,
      getPlayerById('act-1128')?.name,
    ]);
    // his line on the team's page is found by the name
    const lineOf = (teamId: string, name: string) =>
      HISTORICAL_BENCHMARK_TEAMS.find((t) => t.id === teamId)!.bestXi.find((p) => p.name === name)?.note;
    expect([
      lineOf('hist-7172-ajax', eraMan('era70-lb-1')!),
      lineOf('hist-7172-ajax', eraMan('era70-cdm-1')!),
      lineOf('hist-8889-milan', eraMan('era80-b-4')!),
    ]).toEqual(['공격에 가담하는 레프트백', '앞으로 나가 압박하는 미드필더', '결승 2골']);
    // the way a name is written moves no number
    const numbers = (['hist-9899-manutd', 'hist-2324-leverkusen', 'hist-7172-ajax', 'hist-2425-psg', 'hist-8889-milan'] as const).map((id) => {
      const { club, starters } = resolveTourneyTeam(id)!;
      const { total, slotSynergies } = calculateChemistry(club.formation, starters, club.defaultTactic, null);
      const synergy = Object.values(slotSynergies).reduce((sum, x) => sum + x.totalBonus, 0);
      return [club.att, club.mid, club.def, total, Math.round(synergy)];
    });
    expect(numbers).toEqual([
      [89, 89, 85, 100, 27],
      [86, 87, 83, 100, 26],
      [91, 91, 88, 100, 28],
      [91, 91, 88, 100, 28],
      [95, 90, 89, 100, 30],
    ]);
  });

  it('puts exactly eleven on the pitch and leaves the data it reads untouched', () => {
    const before = JSON.stringify(HISTORICAL_BENCHMARK_TEAMS[0].starters);
    for (const t of TOURNEY_THEMES) {
      for (const id of [...t.core, ...t.draws.flatMap((d) => d.from)]) {
        const team = resolveTourneyTeam(id)!;
        expect(team.starters, id).toHaveLength(11);
        expect(team.managerName, id).not.toBe('');
        if (team.kind !== 'current') expect(team.club.id.startsWith('hist-')).toBe(true);
      }
    }
    expect(JSON.stringify(HISTORICAL_BENCHMARK_TEAMS[0].starters)).toBe(before);
  });
});

describe('v14.0 tournament run', () => {
  it('plays the other ties the same way every time and never asks Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    const play = () => {
      let run = start('century_mix', 'w20261221');
      for (let i = 0; i < 4; i += 1) run = finishUserTie(run, result(run, 2, 1));
      return run;
    };
    const a = play();
    expect(play()).toEqual(a);
    expect(random).not.toHaveBeenCalled();
    expect(a.status).toBe('champion');
    expect(a.matches).toHaveLength(15);
    expect(getChampionId(a)).toBe(USER_CLUB_ID);
    expect(getUserRecords(a).map((m) => m.stage)).toEqual([...TOURNEY_STAGES]);
    for (const m of a.matches) {
      const goals = (id: string) => m.scorers.filter((s) => s.teamId === id).length;
      if (m.homeId === USER_CLUB_ID) continue;
      expect([goals(m.homeId), goals(m.awayId)], `${m.homeId} ${m.awayId}`).toEqual([m.homeGoals, m.awayGoals]);
      if (m.homeGoals === m.awayGoals) expect(m.penalties).not.toBeNull();
      else expect(m.winnerId).toBe(m.homeGoals > m.awayGoals ? m.homeId : m.awayId);
    }
  });

  it('gives the same tie the same result whatever else has been played', () => {
    const setup = { themeId: 'treble_dynasty', seed: 'zz9' } as const;
    const at = { stage: 'qf', index: 1, homeId: 'hist-1415-barca', awayId: 'epl-ars' } as const;
    const first = playOpponentTie(setup, at);
    playOpponentTie(setup, { ...at, homeId: 'lal-rma' });
    expect(playOpponentTie(setup, at)).toEqual(first);
  });

  it('plays the bracket out when the user loses, and reads the finish in words', () => {
    let run = start('iron_wall', '7k3m2p');
    run = finishUserTie(run, result(run, 1, 1, [4, 3]));
    expect(run.stage).toBe('qf');
    expect(tourneyFinishLabel(run)).toBe('8강 진행 중');
    run = finishUserTie(run, result(run, 0, 1));
    expect(run.status).toBe('eliminated');
    expect(run.matches).toHaveLength(15);
    expect(getChampionId(run)).not.toBe(USER_CLUB_ID);
    expect(tourneyFinishLabel(run)).toBe('8강 탈락');
    expect(getUserTie(run)).toBeNull();
    expect(finishUserTie(run, {} as MatchResult)).toBe(run);
    expect(getStagePairs(run, 'final')[0].every(Boolean)).toBe(true);
  });

  it('hands the codex what the run proved', () => {
    let run = start('legends_xi', 'a', true);
    expect(toMasteryCupRun(run)).toBeNull();
    const met: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      met.push(getUserTie(run)!.opponent.id);
      run = finishUserTie(run, i === 3 ? result(run, 1, 0) : result(run, 3, 2));
    }
    expect(toMasteryCupRun(run)).toEqual({
      runId: 'r-legends_xi-a',
      themeId: 'legends_xi',
      weekKey: null,
      shared: true,
      champion: true,
      finalDrama: true,
      legendsBeaten: met.filter((id) => id.startsWith('hist-') || id.startsWith('era-')),
    });
    // nothing changes for a run that was finished, whoever asks
    expect(toMasteryCupRun(run, true)).toEqual(toMasteryCupRun(run));
    expect(createTourneySetup({ themeId: 'century_mix', seed: 'w20261221' }, '2026-12-21', false).weekKey).toBe('2026-12-21');
    expect(createTourneySetup({ themeId: 'iron_wall', seed: 'w20261221' }, '2026-12-21', false).weekKey).toBeNull();
  });
});

describe('v14.0 a run that a new draw replaces', () => {
  it('keeps the legends it beat, and is no title and no finished shared draw', () => {
    let run = start('legends_xi', 'a', true);
    const met: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      met.push(getUserTie(run)!.opponent.id);
      run = finishUserTie(run, result(run, 2, 0));
    }
    expect(run.status).toBe('playing');
    expect(toMasteryCupRun(run)).toBeNull();
    const beaten = met.filter((id) => resolveTourneyTeam(id)!.kind !== 'current');
    expect(beaten.length).toBeGreaterThan(0);
    expect(toMasteryCupRun(run, true)).toEqual({
      runId: 'r-legends_xi-a',
      themeId: 'legends_xi',
      weekKey: null,
      shared: false,
      champion: false,
      finalDrama: false,
      legendsBeaten: beaten,
    });
  });
});

describe('v14.0 tournament link', () => {
  it('survives a round trip for every theme', () => {
    for (const t of TOURNEY_THEMES) {
      const code = { themeId: t.id, seed: 'w20261221' };
      const link = buildCupLink(code, 'https://example.test/game/?room=ABC123&x=1#top');
      expect(link).toBe(`https://example.test/game/?cup=${t.id}-w20261221`);
      expect(readCupCodeFromSearch(new URL(link).search)).toEqual(code);
      expect(parseCupInput(` ${link} `, 'century_mix')).toEqual(code);
      expect(parseCupInput(formatCupCode(code).toUpperCase(), 'century_mix')).toEqual(code);
    }
    expect(parseCupInput('AB12', 'iron_wall')).toEqual({ themeId: 'iron_wall', seed: 'ab12' });
  });

  it('refuses damaged codes and lets a room invite win', () => {
    for (const bad of ['', '-', 'century_mix', 'century_mix-', 'nope-abc', 'century_mix-a b', 'century_mix-<b>', `century_mix-${'a'.repeat(17)}`, '__proto__-abc', 'constructor-abc', 'century_mix-가나다', null, undefined]) {
      expect(parseCupCode(bad), String(bad)).toBeNull();
    }
    for (const bad of ['', '   ', '가나다', 'https://example.test/', 'https://example.test/?cup=nope-1', '?cup=%%%', 'a-b-c']) {
      expect(parseCupInput(bad, 'century_mix'), bad).toBeNull();
    }
    expect(readCupCodeFromSearch('?room=ABC123&cup=century_mix-abc')).toBeNull();
    expect(readCupCodeFromSearch('?cup=century_mix-abc')).toEqual({ themeId: 'century_mix', seed: 'abc' });
    expect(readCupCodeFromSearch('')).toBeNull();
  });
});

describe('v14.0 tournament save', () => {
  it('reads back what it wrote and drops anything damaged', () => {
    let run = start('england_eras', 'w1');
    run = finishUserTie(run, result(run, 2, 0));
    const text = JSON.stringify(run);
    expect(parseTourneyRun(text)).toEqual(run);
    const broken = (edit: (r: Record<string, unknown>) => void) => {
      const copy = JSON.parse(text) as Record<string, unknown>;
      edit(copy);
      return parseTourneyRun(JSON.stringify(copy));
    };
    expect(parseTourneyRun(null)).toBeNull();
    expect(parseTourneyRun('{')).toBeNull();
    expect(broken((r) => (r.version = 2))).toBeNull();
    expect(broken((r) => (r.slots = (r.slots as string[]).slice(1)))).toBeNull();
    expect(broken((r) => ((r.slots as string[])[0] = 'gone-club'))).toBeNull();
    expect(broken((r) => (r.matches = []))).toBeNull();
    expect(broken((r) => ((r.squad as TourneySquad).starters.pop()))).toBeNull();
    expect(broken((r) => ((r.setup as { themeId: string }).themeId = 'nope'))).toBeNull();
    expect(broken((r) => (r.status = 'champion'))).toBeNull();
    expect(broken((r) => (r.live = { stage: 'qf' }))).toEqual(run);
  });

  it('keeps the goals still to be shown, and only those the codex knows', () => {
    const run: TourneyRun = { ...start('england_eras', 'w1'), unlocked: ['cup_first_title', 'cup_final_drama'] };
    expect(parseTourneyRun(JSON.stringify(run))).toEqual(run);
    const read = (unlocked: unknown) => parseTourneyRun(JSON.stringify({ ...run, unlocked }));
    expect(read(['cup_first_title', 'gone_goal', 'constructor', 7, null])!.unlocked).toEqual(['cup_first_title']);
    for (const bad of ['cup_first_title', null, { 0: 'cup_first_title' }]) expect(read(bad)).not.toHaveProperty('unlocked');
  });

  it('starts a match again when the list of its events is lost', () => {
    const run = start('england_eras', 'w1');
    const first = startLiveMatch(run)!;
    const tie = buildKnockoutTie(run)!;
    const second = startSecondHalf(tie, enterHalftime(tie, first), first.tactic);
    const read = (events: unknown) =>
      parseTourneyRun(
        JSON.stringify({
          ...run,
          live: { ...second, halftime: { ...second.halftime, fullMatchResult: { ...second.halftime.fullMatchResult, events } } },
        }),
      );
    expect(read(second.halftime.fullMatchResult!.events)!.live).not.toBeNull();
    for (const events of [null, undefined, 'x', {}]) expect(read(events)).toEqual(run);
    // a first half has no full result yet
    expect(parseTourneyRun(JSON.stringify({ ...run, live: first }))!.live).not.toBeNull();
  });
});
