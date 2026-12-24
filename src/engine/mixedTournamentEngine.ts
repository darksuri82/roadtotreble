import { getClubManager } from '../data/aiManagers';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { buildHistoricalClubForMatch, HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { MASTERY_BY_ID } from '../data/masteryCodex';
import { TOURNEY_THEME_BY_ID, TOURNEY_THEMES } from '../data/tournamentThemes';
import type { Club, MatchEvent, MatchResult } from '../types/league';
import type { MasteryId } from '../types/mastery';
import type {
  TourneyMatchRecord,
  TourneyRun,
  TourneyScorer,
  TourneySetup,
  TourneySquad,
  TourneyStage,
  TourneyTeam,
  TourneyThemeId,
} from '../types/mixedTournament';
import { buildAiClubSquad16, LEAGUES } from './dataLoader';
import { recalculateClubStrengthFromRoster } from './dynastyAgingEngine';
import type { MasteryCupRun } from './masteryEngine';
import { simulateExtraTimeAndPenalties, simulateMatch, USER_CLUB_ID } from './matchEngine';
import { getAllMatchEvents } from './matchEventList';
import { createMatchRng } from './matchSeed';

/**
 * v14.0 the 16-team tournament: a theme and a seed decide the fifteen opponents, their places and every
 * result between them. Nothing here reads or writes a career, a story or a ranking.
 */

export const TOURNEY_STAGES: readonly TourneyStage[] = ['r16', 'qf', 'sf', 'final'];
export const TOURNEY_STAGE_LABEL: Record<TourneyStage, string> = {
  r16: '16강',
  qf: '8강',
  sf: '4강',
  final: '결승',
};

/**
 * The tournament's own correction, on the opponents only: historical ratings already hold their chemistry
 * and manager, so they stand several points above any current club. The user's own numbers are untouched.
 */
export const HISTORICAL_CORRECTION = 4;
export const ERA_CORRECTION = 6;

const HISTORICAL_BY_ID = new Map(HISTORICAL_BENCHMARK_TEAMS.map((t) => [t.id, t]));
const ERA_BY_ID = new Map(ERA_BEST_XI_DREAM_TEAMS.map((t) => [t.id, t]));
const CURRENT_BY_ID = new Map(LEAGUES.flatMap((l) => l.clubs.map((club) => [club.id, { club, leagueId: l.id }])));

const strengthOf = (club: { att: number; mid: number; def: number }) => (club.att + club.mid + club.def) / 3;

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * A current club plays above its ratings: the match engine adds its manager and cohesion, which a historical
 * team's ratings already hold. This follows that lift, so both kinds are seeded on one scale.
 */
function currentClubStrength(club: Club): number {
  const rating = strengthOf(club);
  const scale = between((rating - 76.5) / 8.5, 0, 1);
  const coaching = between((getClubManager(club).ovr - 80) * 0.105, -0.15, 1.45) * (0.28 + 0.72 * scale);
  return rating + coaching + 0.35 + 1.6 * scale;
}

const teamCache = new Map<string, TourneyTeam | null>();

function buildTeam(id: string): TourneyTeam | null {
  const historical = HISTORICAL_BY_ID.get(id);
  const era = historical ? undefined : ERA_BY_ID.get(id);
  const entry = historical ?? era;
  if (entry) {
    const built = buildHistoricalClubForMatch(entry);
    const minus = era ? ERA_CORRECTION : HISTORICAL_CORRECTION;
    const club = {
      ...built.club,
      // the engine reads ratings that already hold their chemistry by this prefix; an era XI needs it too
      id: era ? `hist-${id}` : id,
      att: built.club.att - minus,
      mid: built.club.mid - minus,
      def: built.club.def - minus,
    };
    return {
      id,
      kind: era ? 'era' : 'historical',
      club,
      leagueId: entry.leagueId,
      seasonLabel: era ? `19${entry.seasonLabel}`.replace(/^19([01])/, '20$1') : entry.seasonLabel,
      managerName: entry.managerName,
      starters: built.starters,
      bench: built.bench,
      strength: strengthOf(club),
    };
  }
  const current = CURRENT_BY_ID.get(id);
  if (!current) return null;
  const squad = buildAiClubSquad16(current);
  const club = recalculateClubStrengthFromRoster(current.club, squad.all16);
  return {
    id,
    kind: 'current',
    club,
    leagueId: current.leagueId,
    seasonLabel: null,
    managerName: club.manager?.name ?? '',
    starters: squad.starters,
    bench: squad.bench,
    strength: currentClubStrength(club),
  };
}

/** An entrant from the game's own data (never from a save). `null` for the user's slot or an unknown id. */
export function resolveTourneyTeam(id: string): TourneyTeam | null {
  const cached = teamCache.get(id);
  if (cached !== undefined) return cached;
  const team = buildTeam(id);
  teamCache.set(id, team);
  return team;
}

function requireTeam(id: string): TourneyTeam {
  const team = resolveTourneyTeam(id);
  if (!team) throw new Error(`unknown tournament team: ${id}`);
  return team;
}

export function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const drawKey = (setup: Pick<TourneySetup, 'themeId' | 'seed'>) => `cup|${setup.themeId}|${setup.seed}`;

/** The fifteen opponents of a draw, always the same for the same theme and seed. */
export function pickTourneyOpponents(themeId: TourneyThemeId, seed: string): string[] {
  const theme = TOURNEY_THEME_BY_ID[themeId];
  const rng = createMatchRng(`${drawKey({ themeId, seed })}|field`);
  return [...theme.core, ...theme.draws.flatMap((d) => shuffled(d.from, rng).slice(0, d.count))];
}

/**
 * Sixteen places in bracket order. The four strongest teams get a quarter each, so they cannot meet before
 * the semi-finals, and the user's first opponent is one of the four weakest.
 */
export function drawTourneyBracket(themeId: TourneyThemeId, seed: string): string[] {
  const rng = createMatchRng(`${drawKey({ themeId, seed })}|bracket`);
  const ranked = pickTourneyOpponents(themeId, seed)
    .map(requireTeam)
    // equal strength is settled by id, so the order never depends on how the pool was written
    .sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))
    .map((t) => t.id);
  const top = shuffled(ranked.slice(0, 4), rng);
  const second = shuffled(ranked.slice(4, 8), rng);
  const third = shuffled(ranked.slice(8, 11), rng);
  const last = shuffled(ranked.slice(11), rng);
  const quarters = top.map((strong, q) => {
    // the user takes the place a third-pot team has in the other quarters
    const ties =
      q === 0
        ? [
            [USER_CLUB_ID, last[0]],
            [strong, second[0]],
          ]
        : [
            [strong, last[q]],
            [second[q], third[q - 1]],
          ];
    return shuffled(ties, rng).flatMap((tie) => shuffled(tie, rng));
  });
  return shuffled(quarters, rng).flat();
}

// ── Weekly draw ─────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
/** the Monday the ten themes start counting from */
const FIRST_WEEK = Date.UTC(2026, 11, 21);

/** The draw everybody shares from Monday 00:00 KST; `weekKey` is that Monday as 'YYYY-MM-DD'. */
export function getWeeklyTourney(weekKey: string): { themeId: TourneyThemeId; seed: string } {
  const at = Date.parse(`${weekKey}T00:00:00Z`);
  const week = Number.isFinite(at) ? Math.round((at - FIRST_WEEK) / (7 * DAY_MS)) : 0;
  const n = TOURNEY_THEMES.length;
  return {
    themeId: TOURNEY_THEMES[((week % n) + n) % n].id,
    seed: `w${weekKey.replaceAll('-', '')}`,
  };
}

/** A draw as the player opens it: this week's own draw is recognised however it was reached. */
export function createTourneySetup(
  code: { themeId: TourneyThemeId; seed: string },
  currentWeekKey: string,
  shared: boolean,
): TourneySetup {
  const weekly = getWeeklyTourney(currentWeekKey);
  const isWeekly = weekly.themeId === code.themeId && weekly.seed === code.seed;
  return { themeId: code.themeId, seed: code.seed, weekKey: isWeekly ? currentWeekKey : null, shared };
}

// ── Matches ─────────────────────────────────────────────────────────────────

/** Seed of one user match. A retry of the same draw plays with a new one. */
export function userMatchSeed(run: Pick<TourneyRun, 'setup' | 'attempt'>, stage: TourneyStage): string {
  return `${drawKey(run.setup)}|user|${stage}|${run.attempt}`;
}

function clockText(e: MatchEvent): string {
  return (e.addedMinute ?? 0) > 0 ? `${e.minute}+${e.addedMinute}` : String(e.minute);
}

function scorersOf(result: MatchResult, idOf: (clubId: string) => string): TourneyScorer[] {
  return getAllMatchEvents(result)
    .filter((e) => e.type === 'goal')
    .sort((a, b) => a.minute - b.minute || (a.addedMinute ?? 0) - (b.addedMinute ?? 0))
    .map((e) => ({
      teamId: idOf(e.teamId),
      name: e.isOwnGoal ? (e.ownGoalPlayerName ?? '') : (e.scorerName ?? ''),
      minute: clockText(e),
      ...(e.isOwnGoal ? { ownGoal: true } : {}),
      ...(e.isPenalty ? { penalty: true } : {}),
    }));
}

/** Any finished match as the bracket keeps it. `null` while it has no winner. */
export function toTourneyRecord(
  result: MatchResult,
  at: { stage: TourneyStage; index: number; homeId: string; awayId: string },
): TourneyMatchRecord | null {
  const idOf = (clubId: string) => (clubId === result.homeTeamId ? at.homeId : at.awayId);
  const winnerClubId =
    result.homeGoals !== result.awayGoals
      ? result.homeGoals > result.awayGoals
        ? result.homeTeamId
        : result.awayTeamId
      : (result.extraTime?.penalties?.winnerTeamId ?? result.extraTime?.winnerTeamId);
  if (!winnerClubId) return null;
  const pens = result.extraTime?.penalties;
  return {
    ...at,
    homeGoals: result.homeGoals,
    awayGoals: result.awayGoals,
    extraTime: Boolean(result.extraTime),
    penalties: pens ? { home: pens.homePenGoals, away: pens.awayPenGoals } : null,
    winnerId: idOf(winnerClubId),
    scorers: scorersOf(result, idOf),
  };
}

/** A tie between two opponents: the same two teams in the same draw always finish the same way. */
export function playOpponentTie(
  setup: Pick<TourneySetup, 'themeId' | 'seed'>,
  at: { stage: TourneyStage; index: number; homeId: string; awayId: string },
): TourneyMatchRecord {
  const home = requireTeam(at.homeId);
  const away = requireTeam(at.awayId);
  const key = `${drawKey(setup)}|${at.stage}|${at.homeId}|${at.awayId}`;
  const rng = createMatchRng(key);
  const base = simulateMatch(
    { id: key, round: 1, homeTeamId: home.club.id, awayTeamId: away.club.id, neutralVenue: true, played: false },
    home.club,
    away.club,
    home.starters,
    away.starters,
    undefined,
    rng,
  );
  const result =
    base.homeGoals === base.awayGoals
      ? simulateExtraTimeAndPenalties({
          baseResult: base,
          homeClub: home.club,
          awayClub: away.club,
          homeRoster: home.starters,
          awayRoster: away.starters,
          rng,
        })
      : base;
  const record = toTourneyRecord(result, at);
  if (!record) throw new Error(`tournament tie without a winner: ${key}`);
  return record;
}

// ── The run ─────────────────────────────────────────────────────────────────

export function createTourneyRun(params: {
  setup: TourneySetup;
  squad: TourneySquad;
  runId: string;
  attempt?: number;
}): TourneyRun {
  return {
    version: 1,
    runId: params.runId,
    setup: params.setup,
    attempt: params.attempt ?? 1,
    slots: drawTourneyBracket(params.setup.themeId, params.setup.seed),
    matches: [],
    stage: 'r16',
    status: 'playing',
    squad: params.squad,
    live: null,
  };
}

/** Who meets in a stage, upper slot first; a place nobody has reached yet is null. */
export function getStagePairs(
  run: Pick<TourneyRun, 'slots' | 'matches'>,
  stage: TourneyStage,
): [string | null, string | null][] {
  const depth = TOURNEY_STAGES.indexOf(stage);
  if (depth === 0) {
    return Array.from({ length: 8 }, (_, i) => [run.slots[i * 2], run.slots[i * 2 + 1]]);
  }
  const before = TOURNEY_STAGES[depth - 1];
  const winner = (index: number) =>
    run.matches.find((m) => m.stage === before && m.index === index)?.winnerId ?? null;
  return Array.from({ length: 8 >> depth }, (_, i) => [winner(i * 2), winner(i * 2 + 1)]);
}

export function findTourneyMatch(
  run: Pick<TourneyRun, 'matches'>,
  stage: TourneyStage,
  index: number,
): TourneyMatchRecord | null {
  return run.matches.find((m) => m.stage === stage && m.index === index) ?? null;
}

/** The user's next match, or null once the run is over. */
export function getUserTie(run: TourneyRun): { stage: TourneyStage; index: number; opponent: TourneyTeam } | null {
  if (run.status !== 'playing') return null;
  const pairs = getStagePairs(run, run.stage);
  const index = pairs.findIndex((p) => p.includes(USER_CLUB_ID));
  const opponentId = pairs[index]?.find((id) => id !== USER_CLUB_ID);
  const opponent = opponentId ? resolveTourneyTeam(opponentId) : null;
  return opponent ? { stage: run.stage, index, opponent } : null;
}

function playRestOfStage(run: TourneyRun, stage: TourneyStage): TourneyRun {
  const added = getStagePairs(run, stage).flatMap(([homeId, awayId], index) =>
    homeId && awayId && !findTourneyMatch(run, stage, index)
      ? [playOpponentTie(run.setup, { stage, index, homeId, awayId })]
      : [],
  );
  return added.length > 0 ? { ...run, matches: [...run.matches, ...added] } : run;
}

/**
 * Writes the user's result, plays the other ties of the stage and moves on. When the user is out, the rest
 * of the bracket is played to the end so the screen can show who won it.
 */
export function finishUserTie(run: TourneyRun, result: MatchResult): TourneyRun {
  const tie = getUserTie(run);
  if (!tie) return run;
  const record = toTourneyRecord(result, {
    stage: tie.stage,
    index: tie.index,
    homeId: USER_CLUB_ID,
    awayId: tie.opponent.id,
  });
  if (!record) return run;
  let next = playRestOfStage({ ...run, live: null, matches: [...run.matches, record] }, tie.stage);
  if (record.winnerId === USER_CLUB_ID) {
    if (tie.stage === 'final') return { ...next, status: 'champion' };
    return { ...next, stage: TOURNEY_STAGES[TOURNEY_STAGES.indexOf(tie.stage) + 1] };
  }
  for (const stage of TOURNEY_STAGES.slice(TOURNEY_STAGES.indexOf(tie.stage) + 1)) {
    next = playRestOfStage(next, stage);
  }
  return { ...next, status: 'eliminated' };
}

export function getUserRecords(run: Pick<TourneyRun, 'matches'>): TourneyMatchRecord[] {
  return TOURNEY_STAGES.flatMap(
    (stage) => run.matches.find((m) => m.stage === stage && m.homeId === USER_CLUB_ID) ?? [],
  );
}

export function getChampionId(run: Pick<TourneyRun, 'matches'>): string | null {
  return findTourneyMatch(run, 'final', 0)?.winnerId ?? null;
}

/** '우승' or the stage the run ended in, e.g. '4강 탈락'; '준우승' for a lost final. */
export function tourneyFinishLabel(run: Pick<TourneyRun, 'status' | 'stage'>): string {
  if (run.status === 'champion') return '우승';
  if (run.status === 'playing') return `${TOURNEY_STAGE_LABEL[run.stage]} 진행 중`;
  return run.stage === 'final' ? '준우승' : `${TOURNEY_STAGE_LABEL[run.stage]} 탈락`;
}

/** A goal of the codex as it is now (a saved run may name one that is gone). */
export const isMasteryId = (v: unknown): v is MasteryId => typeof v === 'string' && Object.hasOwn(MASTERY_BY_ID, v);

/**
 * What a run adds to the mastery codex. `null` while it is still being played; `abandoned` is a run that a
 * new draw replaces, whose wins count but which was never finished.
 */
export function toMasteryCupRun(run: TourneyRun, abandoned = false): MasteryCupRun | null {
  if (run.status === 'playing' && !abandoned) return null;
  const wins = getUserRecords(run).filter((m) => m.winnerId === USER_CLUB_ID);
  const final = wins.find((m) => m.stage === 'final');
  return {
    runId: run.runId,
    themeId: run.setup.themeId,
    weekKey: run.setup.weekKey,
    shared: run.setup.shared && run.status !== 'playing',
    champion: run.status === 'champion',
    finalDrama: Boolean(final && (final.awayGoals === 0 || final.penalties)),
    legendsBeaten: wins.map((m) => m.awayId).filter((id) => resolveTourneyTeam(id)?.kind !== 'current'),
  };
}
