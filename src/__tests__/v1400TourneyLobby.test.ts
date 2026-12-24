import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import dreamSrc from '../components/dream/DreamMatchArena.tsx?raw';
import { countDreamDraftPlayers } from '../components/dream/dreamDraftSave';
import type { DreamDraftProgress } from '../components/dream/dreamDraftSave';
import titleSrc from '../components/setup/TitleScreen.tsx?raw';
import { DreamModeTabs } from '../components/tourney/DreamModeTabs';
import { MixedTournamentArena } from '../components/tourney/MixedTournamentArena';
import arenaSrc from '../components/tourney/MixedTournamentArena.tsx?raw';
import { describeWeekLeft } from '../components/tourney/TourneyLobby';
import lobbySrc from '../components/tourney/TourneyLobby.tsx?raw';
import {
  buildCareerSquad,
  buildDraftSquad,
  buildDreamDraftSquad,
  buildDynastySquad,
  buildHallOfFameSquad,
  createTourneySeed,
  findTourneyCareerSquad,
  listRecordSquads,
} from '../components/tourney/tourneySquad';
import { TOURNEY_THEMES } from '../data/tournamentThemes';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  createTourneyRun,
  createTourneySetup,
  finishUserTie,
  getUserTie,
  toMasteryCupRun,
} from '../engine/mixedTournamentEngine';
import { loadTourneyRun, MIXED_TOURNEY_SAVE_KEY, parseTourneyRun, storeTourneyRun } from '../engine/mixedTournamentSave';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import { GAME_STORAGE_KEY } from '../store/saveRecovery';
import type { DynastyHallOfFameEntry } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { MatchEvent, MatchResult } from '../types/league';
import type { HallOfFameEntry } from '../types/legacy';
import type { TourneyRun, TourneySquad } from '../types/mixedTournament';
import type { Player } from '../types/player';
import { parseCupInput } from '../utils/cupLink';
import { buildCupShareLine, buildCupShareText } from '../utils/cupShare';

const tourneySources = import.meta.glob('../components/tourney/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** A browser storage that remembers every key whose value changed (removing an absent key changes nothing). */
function stubStorage(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  const written: string[] = [];
  const localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (data.get(k) !== v) written.push(k);
      data.set(k, v);
    },
    removeItem: (k: string) => {
      if (data.delete(k)) written.push(k);
    },
  };
  vi.stubGlobal('window', { localStorage });
  return { data, written };
}

/** A finished match of the user's tie. The user is always the home side. */
function fakeResult(opponentId: string, mine: number, theirs: number, penalties?: [number, number]): MatchResult {
  const goals = (n: number, teamId: string) =>
    Array.from({ length: n }, (_, i) => ({ minute: 10 + i * 7, half: 1, type: 'goal', teamId, description: '골' }) as MatchEvent);
  return {
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opponentId,
    homeGoals: mine,
    awayGoals: theirs,
    events: [...goals(mine, USER_CLUB_ID), ...goals(theirs, opponentId)],
    ...(penalties
      ? {
          extraTime: {
            penalties: {
              homePenGoals: penalties[0],
              awayPenGoals: penalties[1],
              winnerTeamId: penalties[0] > penalties[1] ? USER_CLUB_ID : opponentId,
            },
          },
        }
      : {}),
  } as unknown as MatchResult;
}

const setup = (seed = '7k3m2p') => createTourneySetup({ themeId: 'iron_wall', seed }, '2026-12-21', true);
const opponentClubId = (run: TourneyRun) => getUserTie(run)!.opponent.club.id;

let career: GameState;
let hof: HallOfFameEntry;
let dynasty: DynastyHallOfFameEntry;
let draft: DreamDraftProgress;

beforeAll(() => {
  let s = gameReducer(createInitialState(), { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  career = s;
  const starters = s.starters.filter((p): p is Player => p !== null);
  const bench = s.bench.filter((p): p is Player => p !== null);
  const shared = {
    completedAt: '2026-11-01T00:00:00.000Z',
    userClub: { ...s.userClub, name: '기록 FC' },
    managerName: '',
    managerAvatar: s.manager.avatar,
    managerTraitId: 'tiki_taka' as const,
    formation: s.formation,
    defaultTactic: 'possession' as const,
  };
  hof = {
    ...shared,
    id: 'h1',
    leagueId: 'epl',
    seasonScore: { grade: 'S', totalScore: 3120 },
    fullStarters: starters,
    fullBench: bench,
    starters: [],
    bench: [],
  } as unknown as HallOfFameEntry;
  dynasty = {
    ...shared,
    id: 'd1',
    dynastyScore: { grade: 'A', totalScore: 9000 },
    finalStarters: starters,
    finalBench: bench,
  } as unknown as DynastyHallOfFameEntry;
  draft = {
    opponentId: '',
    clubName: '   ',
    managerTraitId: 'gegenpress_guru',
    formation: s.formation,
    tactic: 'gegenpressing',
    leaguePool: ['epl'],
    starters,
    bench: bench.slice(0, 5),
    draft: { currentSlotType: 'bench', currentSlotIndex: 4, hasSpun: false, reels: [], completed: true },
  };
});

afterEach(() => vi.unstubAllGlobals());

/** Eleven different starters, a bench of others, and a run that survives its own save. */
function expectPlayable(squad: TourneySquad | null): TourneySquad {
  expect(squad).not.toBeNull();
  const s = squad!;
  const ids = [...s.starters, ...s.bench].map((p) => p.id);
  expect(s.starters).toHaveLength(11);
  expect(new Set(ids).size).toBe(ids.length);
  const run = createTourneyRun({ setup: setup(), squad: s, runId: 'r1' });
  expect(parseTourneyRun(JSON.stringify(run))?.squad).toEqual(JSON.parse(JSON.stringify(s)));
  return s;
}

describe('v14.0 the squad of a tournament', () => {
  it('copies the career, a record or a drafted team without touching it', () => {
    const profile = { userClub: career.userClub, manager: career.manager };
    const cases: [string, unknown, () => TourneySquad | null][] = [
      ['career', career, () => buildCareerSquad(career)],
      ['record', hof, () => buildHallOfFameSquad(hof)],
      ['record', dynasty, () => buildDynastySquad(dynasty)],
      ['draft', draft, () => buildDraftSquad(profile, draft)],
      ['draft', draft, () => buildDreamDraftSquad(profile, draft)],
    ];
    for (const [source, original, build] of cases) {
      const before = JSON.stringify(original);
      const squad = expectPlayable(build());
      expect(squad.source).toBe(source);
      squad.starters[0].ovr = 1;
      squad.starters[0].mainPositions.push('GK');
      squad.bench.length = 0;
      squad.userClub.name = '바뀐 이름';
      squad.manager.name = '바뀐 감독';
      expect(JSON.stringify(original)).toBe(before);
    }
  });

  it('keeps the club, manager trait, formation and tactic of its source', () => {
    const record = buildHallOfFameSquad(hof)!;
    expect(record).toMatchObject({ formation: career.formation, defaultTactic: 'possession' });
    expect(record.userClub.name).toBe('기록 FC');
    expect(record.manager.traitId).toBe('tiki_taka');
    const drafted = buildDraftSquad({ userClub: career.userClub, manager: career.manager }, draft)!;
    expect(drafted.userClub.name).toBe('드림 챌린저스');
    expect(drafted.manager.traitId).toBe('gegenpress_guru');
    expect(drafted.bench).toHaveLength(5);
  });

  it('refuses a team that cannot take the field', () => {
    const starters = [...career.starters];
    expect(buildCareerSquad({ ...career, starters: [...starters.slice(0, 10), null] })).toBeNull();
    expect(buildCareerSquad({ ...career, starters: [...starters.slice(0, 10), starters[0]] })).toBeNull();
    expect(buildCareerSquad(createInitialState())).toBeNull();
    const unfinished = { ...draft, draft: { ...draft.draft, completed: false } };
    expect(buildDreamDraftSquad({ userClub: career.userClub, manager: career.manager }, unfinished)).toBeNull();
    expect(countDreamDraftPlayers(unfinished)).toBe(16);
    // a starter who is also on the bench plays once
    const doubled = buildCareerSquad({ ...career, bench: [starters[3], ...career.bench] })!;
    expect(doubled.bench.some((p) => p.id === starters[3]!.id)).toBe(false);
  });

  it('lists dynasties before single seasons and skips broken rows', () => {
    const broken = { ...dynasty, id: 'd2', finalStarters: [] };
    const rows = listRecordSquads({ hallOfFame: [hof], dynastyArchive: [broken, dynasty] });
    expect(rows.map((r) => r.key)).toEqual(['dynasty-d1', 'hof-h1']);
  });

  it('reads the saved career from the title screen without writing, also in the middle of a match', () => {
    const live = gameReducer(career, { type: 'START_LIVE_MATCH' });
    expect(live.season?.liveHalftime).toBeTruthy();
    for (const saved of [career, live]) {
      const raw = JSON.stringify(saved);
      const { data, written } = stubStorage({ [GAME_STORAGE_KEY]: raw });
      const squad = expectPlayable(findTourneyCareerSquad(createInitialState()));
      expect(squad.starters.map((p) => p.id)).toEqual(career.starters.map((p) => p!.id));
      expect(written).toEqual([]);
      expect(data.get(GAME_STORAGE_KEY)).toBe(raw);
    }
  });
});

describe('v14.0 the draw and its share line', () => {
  it('builds the result line with the game first and the code last', () => {
    const squad = { ...buildCareerSquad(career)!, userClub: { ...career.userClub, name: '내 팀 이름' } };
    const run = createTourneyRun({
      setup: createTourneySetup({ themeId: 'century_mix', seed: 'w20261221' }, '2026-12-21', false),
      squad,
      runId: 'r1',
    });
    expect(buildCupShareLine({ ...run, status: 'champion', stage: 'final' })).toBe(
      'Road To Treble 16강 토너먼트 · 세기의 혼합전 · 내 팀 이름 · 우승 · century_mix-w20261221',
    );
    expect(buildCupShareLine({ ...run, status: 'eliminated', stage: 'sf' })).toContain(' · 4강 탈락 · ');
    // the lobby reads the code at the end of a pasted line
    expect(lobbySrc).toContain("codeText.split('·').at(-1)");
    expect(parseCupInput(buildCupShareLine(run).split('·').at(-1)!, 'iron_wall')).toEqual({
      themeId: 'century_mix',
      seed: 'w20261221',
    });
    // both lines pasted: a one-line input drops the line break
    const text = buildCupShareText(run, 'https://example.com/game/?room=1#top');
    expect(text.split('\n')).toEqual([
      buildCupShareLine(run),
      'https://example.com/game/?cup=century_mix-w20261221',
    ]);
    for (const pasted of [text, text.replace('\n', ''), text.replace('\n', ' ')]) {
      expect(parseCupInput(pasted.split('·').at(-1)!, 'iron_wall')).toEqual({ themeId: 'century_mix', seed: 'w20261221' });
    }
  });

  it('draws a seed that every theme and the save accept', () => {
    for (const theme of TOURNEY_THEMES) {
      const seed = createTourneySeed();
      expect(seed).toMatch(/^[0-9a-z]{6}$/);
      expect(parseCupInput(`${theme.id}-${seed}`, 'iron_wall')).toEqual({ themeId: theme.id, seed });
    }
  });

  it('counts the days to Monday 00:00 in Korea', () => {
    const at = (iso: string) => describeWeekLeft('2026-12-21', Date.parse(iso));
    expect(at('2026-12-21T00:00:00+09:00')).toBe('7일 남음');
    expect(at('2026-12-26T12:00:00+09:00')).toBe('1일 남음');
    expect(at('2026-12-27T12:00:00+09:00')).toBe('12시간 남음');
    expect(at('2026-12-27T23:59:00+09:00')).toBe('1시간 남음');
  });
});

describe('v14.0 the tournament never writes another save', () => {
  it('plays to the title and to a defeat with every other key byte-identical', () => {
    const others = {
      [GAME_STORAGE_KEY]: JSON.stringify(career),
      rtt_story_mode_active_save_v1: '{"story":1}',
      rtt_story_mode_codex_v1: '{"stars":3}',
      rtt_dream_draft_v1: '{"draft":2}',
      pitch_manager_legacy_v1: '{"hallOfFame":[]}',
      rtt_mastery_backup_v1: '{"version":1}',
    };
    const { data, written } = stubStorage(others);
    const play = (run: TourneyRun, mine: number, theirs: number, pens?: [number, number]) => {
      const next = finishUserTie(run, fakeResult(opponentClubId(run), mine, theirs, pens));
      expect(storeTourneyRun(next)).toBe(true);
      expect(loadTourneyRun()).toEqual(JSON.parse(JSON.stringify(next)));
      return next;
    };
    const first = createTourneyRun({ setup: setup(), squad: findTourneyCareerSquad(createInitialState())!, runId: 'r1' });
    expect(toMasteryCupRun(first)).toBeNull();
    let run = play(first, 2, 0);
    run = play(run, 1, 1, [4, 3]);
    run = play(run, 3, 2);
    run = play(run, 1, 0);
    expect(run.status).toBe('champion');
    expect(run.matches).toHaveLength(15);
    expect(toMasteryCupRun(run)?.runId).toBe('r1');

    // the same draw again: same field, same places, a new count
    const retry = createTourneyRun({ setup: run.setup, squad: run.squad, runId: 'r2', attempt: run.attempt + 1 });
    expect(retry.slots).toEqual(first.slots);
    expect(retry.attempt).toBe(2);
    const lost = play(retry, 0, 1);
    expect(lost.status).toBe('eliminated');
    expect(buildCupShareLine(lost)).toContain('16강 탈락');

    expect(new Set(written)).toEqual(new Set([MIXED_TOURNEY_SAVE_KEY]));
    for (const [key, value] of Object.entries(others)) expect(data.get(key)).toBe(value);
  });

  it('imports nothing that writes the career, the story, the rankings or the dream records', () => {
    expect(Object.keys(tourneySources).length).toBeGreaterThan(6);
    for (const [file, src] of Object.entries(tourneySources)) {
      expect(src, file).not.toMatch(/localStorage\.(setItem|removeItem|clear)/);
      // the unfinished draft is the one thing a tab keeps
      expect(src.includes('sessionStorage'), file).toBe(file.endsWith('/tourneySquad.ts'));
      expect(src, file).not.toMatch(
        /\b(storeDreamDraft|recordDreamMatchOutcome|saveLegacyState|saveMasteryState|saveStoryCodex|persistGameState|commitGameSave|submitHallOfFameEntryToGlobal|recordTitleMinigameGoal|dispatch)\b/,
      );
      expect(src, file).not.toContain('Math.random');
    }
    // the arena is the only writer of its slot and hands finished runs to the context
    const writers = Object.entries(tourneySources).filter(([, src]) => /\b(storeTourneyRun|clearTourneyRun|recordMixedTourneyRun)\b/.test(src));
    expect(writers.map(([file]) => file.split('/').at(-1))).toEqual(['MixedTournamentArena.tsx']);
    expect(arenaSrc).toContain('recordMixedTourneyRun(finished)');
    expect(arenaSrc).toContain('toMasteryCupRun(replaced, true)');
    expect(lobbySrc).not.toContain('localStorage');
  });
});

describe('v14.0 the ways into the tournament', () => {
  it('has one title button and one way into the codex', () => {
    expect(titleSrc.match(/onClick=\{openMixedTourney\}/g)).toHaveLength(1);
    expect(titleSrc.match(/openLegacyModal\('mastery'\)/g)).toHaveLength(1);
    expect(titleSrc).toContain('id="title-dream-match-btn"');
    expect(titleSrc).toContain('마스터리 도감');
  });

  it('shows the mode tabs on the opponent list only', () => {
    expect(dreamSrc.match(/<DreamModeTabs active="versus" \/>/g)).toHaveLength(1);
    const list = dreamSrc.indexOf("{stage === 'select_opponent' && (");
    const tabs = dreamSrc.indexOf('<DreamModeTabs');
    expect(tabs).toBeGreaterThan(list);
    expect(tabs - list).toBeLessThan(140);
    expect(lobbySrc).toContain('<DreamModeTabs active="tourney" />');
    const html = renderToStaticMarkup(
      createElement(GameProvider, null, createElement(DreamModeTabs, { active: 'tourney' })),
    );
    expect(html).toContain('1:1 드림 매치');
    expect(html).toContain('16강 토너먼트');
  });

  it('opens in the lobby on this week’s draw', () => {
    const html = renderToStaticMarkup(createElement(GameProvider, null, createElement(MixedTournamentArena)));
    expect(html).toContain('id="tourney-weekly-card"');
    expect(html).toContain('이 대진으로 시작');
    expect(html).not.toContain('id="tourney-resume-card"');
    for (const theme of TOURNEY_THEMES) expect(html).toContain(theme.name);
  });
});
