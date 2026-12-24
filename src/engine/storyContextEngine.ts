import { LEAGUES } from './dataLoader';
import type { ClubTier } from '../types/clubBusiness';
import type { CupStageId, DomesticCupState } from '../types/cup';
import type { DynastyCareerState } from '../types/dynasty';
import type { Club, Fixture, LeagueId, MatchPlayerRating, MatchResult, StandingRow } from '../types/league';
import type { Player, Position } from '../types/player';
import type { RivalStance } from '../types/rivalry';
import type { StoryContext, StoryGoal, StoryKnockout, StoryMan, StoryMeeting, StoryPreview } from '../types/storyContext';
import type { UclKnockoutStage, UclTournamentState } from '../types/ucl';
import { getFixtureScore } from '../utils/fixtureScore';
import { pressManagerTitle } from '../utils/managerTitle';
import { resolveMatchVenue } from '../utils/matchVenue';
import { getGiantKillingRankGap, leagueTitleState, reconstructPreRoundStandings } from './cupTitleRaceNews';
import { resolveKnockoutWinnerId } from './cupEngine';
import { getPlayerAge } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import {
  describeRivalry,
  exPlayersInMatch,
  exPlayersInSquad,
  findCatalogClub,
  isOwnGoal,
  meetingStageText,
  recordedRound,
  readMeeting,
  resolveDuel,
  tableBeforeRound,
} from './rivalryEngine';

/**
 * v13.1.0 turns the save into the facts a story may use (types/storyContext.ts). Every number, minute and name in
 * the news banks comes from here, so a wrong article can only be a wrong line in this file.
 */

const LATE_MINUTE = 85;
const KEEPER_SHOW_SAVES = 5;
/** Average squad strength between two clubs that makes the weaker one an outsider */
const UPSET_STRENGTH_GAP = 3;
/** Losing to a weaker side happens every month; a shock needs a real gap in class */
const SHOCK_STRENGTH_GAP = 8;
/** The table says little about who is an outsider before this round, or this night of the league phase */
const UPSET_FROM_ROUND = 8;
const UPSET_FROM_UCL_NIGHT = 4;
const POSITION_WORD: Readonly<Record<Position, string>> = { GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' };
const CUP_STAGES: readonly CupStageId[] = ['r16', 'qf', 'sf', 'final'];
const KO_NAME: Readonly<Record<UclKnockoutStage, string>> = { playoff: '플레이오프', r16: '16강', qf: '8강', sf: '4강', final: '결승' };
const KO_NEXT: Readonly<Record<UclKnockoutStage, string>> = { playoff: '16강', r16: '8강', qf: '4강', sf: '결승', final: '' };

export interface StoryContextParams {
  match: MatchResult;
  clubName: string;
  managerName: string;
  leagueId: LeagueId;
  tier?: ClubTier;
  seasonNumber: number;
  totalRounds: number;
  /** league table, or the league-phase table for a Champions League match */
  standings: readonly StandingRow[];
  /** league fixtures; missing during the Champions League */
  fixtures?: readonly Fixture[];
  clubs: readonly Club[];
  squad: readonly Player[];
  ucl?: UclTournamentState | null;
  dynasty?: DynastyCareerState | null;
  cupName?: string;
  /** the domestic cup and our matches in it: league rounds and cup nights take turns */
  cup?: DomesticCupState | null;
  cupHistory?: readonly MatchResult[];
  pledge?: RivalStance;
  pressWord?: string;
  exMoods?: Readonly<Record<string, 'warm' | 'edgy'>>;
}

const strengthOf = (c: Club): number => (c.att + c.mid + c.def) / 3;

function leagueNameOf(leagueId: LeagueId): string {
  return LEAGUES.find((l) => l.id === leagueId)?.koreanName ?? '리그';
}

/** Our league results in order, up to and including `round`; none at all when the save no longer holds every one */
function ourResults(fixtures: readonly Fixture[], round: number): Array<'W' | 'D' | 'L'> {
  const results = fixtures
    .filter((f) => f.round <= round && (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID))
    .sort((a, b) => a.round - b.round)
    .flatMap((f) => {
      const score = getFixtureScore(f);
      if (!score) return [];
      const diff = f.homeTeamId === USER_CLUB_ID ? score.homeGoals - score.awayGoals : score.awayGoals - score.homeGoals;
      return [diff > 0 ? ('W' as const) : diff < 0 ? ('L' as const) : ('D' as const)];
    });
  return results.length < round ? [] : results;
}

function runsOf(results: ReadonlyArray<'W' | 'D' | 'L'>): Runs {
  const tail = (ok: (r: 'W' | 'D' | 'L') => boolean): number => {
    let n = 0;
    for (let i = results.length - 1; i >= 0 && ok(results[i]); i -= 1) n += 1;
    return n >= 2 ? n : 0;
  };
  return {
    winRun: tail((r) => r === 'W'),
    unbeatenRun: tail((r) => r !== 'L'),
    lossRun: tail((r) => r === 'L'),
    winlessRun: tail((r) => r !== 'W'),
  };
}

/** What tonight's result put an end to */
function endedRuns(before: Runs, result: 'W' | 'D' | 'L'): StoryContext['ended'] {
  const ended = {
    ...(result !== 'W' && before.winRun ? { wins: before.winRun } : {}),
    ...(result === 'L' && before.unbeatenRun ? { unbeaten: before.unbeatenRun } : {}),
    ...(result !== 'L' && before.lossRun ? { losses: before.lossRun } : {}),
    ...(result === 'W' && before.winlessRun ? { winless: before.winlessRun } : {}),
  };
  return Object.keys(ended).length > 0 ? ended : undefined;
}

/** The league meeting of the same two clubs earlier this season */
function earlierMeeting(fixtures: readonly Fixture[] | undefined, opponentId: string, round: number): StoryMeeting | undefined {
  const f = (fixtures ?? []).find(
    (x) =>
      x.round < round &&
      ((x.homeTeamId === USER_CLUB_ID && x.awayTeamId === opponentId) ||
        (x.awayTeamId === USER_CLUB_ID && x.homeTeamId === opponentId)),
  );
  const score = f ? getFixtureScore(f) : null;
  if (!f || !score) return undefined;
  const home = f.homeTeamId === USER_CLUB_ID;
  const us = home ? score.homeGoals : score.awayGoals;
  const them = home ? score.awayGoals : score.homeGoals;
  return {
    when: '이번 시즌',
    stage: meetingStageText('league', f.round, ''),
    score: `${us} - ${them}`,
    result: us > them ? 'W' : us < them ? 'L' : 'D',
    comp: 'league',
  };
}

type Runs = Pick<StoryContext, 'winRun' | 'unbeatenRun' | 'lossRun' | 'winlessRun'>;

/** Our cup nights of this season and the league round each was played after ('W' is the side that went through) */
function cupNights(cup: DomesticCupState | null | undefined, history: readonly MatchResult[] | undefined): Array<{ after: number; result: 'W' | 'D' | 'L' }> {
  return (history ?? []).flatMap((m) => {
    const after = cup?.triggerRounds[m.round - 1];
    if (after === undefined) return [];
    const ours = m.homeTeamId === USER_CLUB_ID ? m.homeGoals - m.awayGoals : m.awayGoals - m.homeGoals;
    const through = resolveKnockoutWinnerId(m) === USER_CLUB_ID;
    return [{ after, result: ours === 0 && through ? ('D' as const) : through ? ('W' as const) : ('L' as const) }];
  });
}

/**
 * A run that ends with league round `last` is a story only when no cup night inside it went the other way.
 * `until` is the last round whose cup night counts: the round before `last` in a report, `last` itself in a preview.
 */
function runsBetweenCups(runs: Runs, last: number, until: number, nights: ReturnType<typeof cupNights>): Runs {
  const holds = (n: number, ok: (r: 'W' | 'D' | 'L') => boolean): number =>
    n > 0 && nights.every((x) => x.after <= last - n || x.after > until || ok(x.result)) ? n : 0;
  return {
    winRun: holds(runs.winRun, (r) => r === 'W'),
    unbeatenRun: holds(runs.unbeatenRun, (r) => r !== 'L'),
    lossRun: holds(runs.lossRun, (r) => r === 'L'),
    winlessRun: holds(runs.winlessRun, (r) => r !== 'W'),
  };
}

/** Our cup tie that is played after this league round and before the next one */
function hasCupTieAfter(cup: DomesticCupState | null | undefined, round: number): boolean {
  if (!cup) return false;
  return CUP_STAGES.some(
    (stage, i) =>
      cup.triggerRounds[i] === round &&
      (cup.rounds[stage] ?? []).some((m) => m.homeTeamId === USER_CLUB_ID || m.awayTeamId === USER_CLUB_ID),
  );
}

function knockoutOf(match: MatchResult, ucl: UclTournamentState | null | undefined, us: number, them: number): StoryKnockout | undefined {
  const stage = /^ucl-(playoff|r16|qf|sf|final)-/.exec(match.fixtureId)?.[1] as UclKnockoutStage | undefined;
  if (match.competition !== 'ucl' || !stage) return undefined;
  const pensRaw = match.extraTime?.penalties;
  const home = match.homeTeamId === USER_CLUB_ID;
  const pens = pensRaw
    ? home
      ? `${pensRaw.homePenGoals} - ${pensRaw.awayPenGoals}`
      : `${pensRaw.awayPenGoals} - ${pensRaw.homePenGoals}`
    : undefined;
  const base = { round: `UCL ${KO_NAME[stage]}`, stage, extraTime: Boolean(match.extraTime), next: KO_NEXT[stage], ...(pens ? { pens } : {}) };
  if (stage === 'final') {
    const won = match.extraTime ? match.extraTime.winnerTeamId === USER_CLUB_ID : us > them;
    return { ...base, leg: 0, state: won ? 'adv' : 'out' };
  }
  const tie = (ucl?.ties?.[stage] ?? []).find((t) => t.teamAId === USER_CLUB_ID || t.teamBId === USER_CLUB_ID);
  if (match.fixtureId.endsWith('leg2') && tie?.winnerId) {
    const weAreA = tie.teamAId === USER_CLUB_ID;
    return {
      ...base,
      leg: 2,
      state: tie.winnerId === USER_CLUB_ID ? 'adv' : 'out',
      agg: weAreA ? `${tie.aggTeamA} - ${tie.aggTeamB}` : `${tie.aggTeamB} - ${tie.aggTeamA}`,
    };
  }
  return { ...base, leg: 1, state: us > them ? 'won1' : us < them ? 'lost1' : 'draw1' };
}

const cleanName = (name: string | undefined): string | undefined => name?.replace(/\s*\(자책골\)/, '');

export function buildStoryContext(params: StoryContextParams): StoryContext | null {
  const { match, clubName, managerName, leagueId, tier, seasonNumber, totalRounds, standings, fixtures, clubs, squad, ucl, dynasty } = params;
  const facts = readMeeting(match);
  if (!facts) return null;
  const comp = facts.competition;
  const { gf: us, ga: them, opponentId } = facts;
  const cupName = params.cupName ?? '컵대회';
  const oppClub = clubs.find((c) => c.id === opponentId);
  if (!oppClub) return null;
  const isLeague = comp === 'league';
  const result = us > them ? 'W' : us < them ? 'L' : 'D';
  const ko = comp === 'ucl' ? knockoutOf(match, ucl, us, them) : undefined;
  const squadIds = new Set(squad.map((p) => p.id));
  const ledger = dynasty?.dynastyPlayerLedger ?? {};

  /* the table: only where a table exists for this match */
  const withTable = !ko && comp !== 'cup';
  const index = standings.findIndex((r) => r.teamId === USER_CLUB_ID);
  const mine = standings[index];
  const oppIndex = standings.findIndex((r) => r.teamId === opponentId);
  const table: Partial<StoryContext> = {};
  const size = standings.length;
  if (withTable && mine) {
    table.rank = index + 1;
    table.points = mine.points;
    if (oppIndex >= 0) table.oppRank = oppIndex + 1;
    if (comp === 'ucl' && standings[23]) table.playoffGap = mine.points - standings[23].points;
    if (isLeague) {
      table.topGap = standings[0].points - mine.points;
      if (index === 0 && standings[1]) table.leadBy = mine.points - standings[1].points;
      if (size > 5) table.top4Gap = index < 4 ? mine.points - standings[4].points : mine.points - standings[3].points;
      if (size > 6) {
        table.dropGap = index < size - 3 ? mine.points - standings[size - 3].points : mine.points - standings[size - 4].points;
      }
      const before = reconstructPreRoundStandings(standings, fixtures as Fixture[] | undefined, match.round);
      const was = before.findIndex((r) => r.teamId === USER_CLUB_ID);
      if (match.round > 1 && was >= 0) table.climbed = was - index;
      const left = totalRounds - match.round;
      table.title = left <= 0 ? (index === 0 ? 'won' : 'gone') : leagueTitleState(standings, totalRounds);
    }
  }
  const tableBefore = isLeague && fixtures ? tableBeforeRound(fixtures, match.round) : null;
  const duel = resolveDuel({ table: tableBefore, round: match.round, totalRounds, opponentId });
  const pointsBefore = (teamId: string): number | undefined => tableBefore?.find((r) => r.teamId === teamId)?.points;
  const [ourPointsBefore, theirPointsBefore] = [pointsBefore(USER_CLUB_ID), pointsBefore(opponentId)];

  /* the goals */
  const toGoal = (e: (typeof facts.goals)[number]): StoryGoal => {
    const own = isOwnGoal(e);
    return {
      name: cleanName(own ? (e.ownGoalPlayerName ?? e.scorerName) : e.scorerName) ?? '',
      minute: e.minute,
      ...(e.isPenalty ? { penalty: true as const } : {}),
      ...(own ? { ownGoal: true as const } : {}),
    };
  };
  const goals = facts.goals.filter((e) => e.teamId === USER_CLUB_ID).map(toGoal);
  const oppGoals = facts.goals.filter((e) => e.teamId !== USER_CLUB_ID).map(toGoal);
  const story: Partial<StoryContext> = {};
  const decider = facts.decider ? toGoal(facts.decider) : undefined;
  if (decider && decider.minute >= LATE_MINUTE) {
    if (result === 'W' && !decider.ownGoal && decider.name) story.late = { name: decider.name, minute: decider.minute };
    if (result === 'L') story.lateLoss = { minute: decider.minute, ...(decider.ownGoal ? {} : { name: decider.name }) };
  }
  const lastEvent = facts.goals[facts.goals.length - 1];
  if (result === 'D' && lastEvent && lastEvent.minute >= LATE_MINUTE) {
    const g = toGoal(lastEvent);
    if (lastEvent.teamId === USER_CLUB_ID) {
      if (!g.ownGoal && g.name) story.lateLevel = { name: g.name, minute: g.minute };
    } else story.lateLevelled = { minute: g.minute, ...(g.ownGoal ? {} : { name: g.name }) };
  }
  const byScorer = new Map<string, { id?: string; minutes: number[] }>();
  for (const e of facts.goals) {
    if (e.teamId !== USER_CLUB_ID || isOwnGoal(e) || !e.scorerName) continue;
    const entry = byScorer.get(e.scorerName) ?? { id: e.scorerId, minutes: [] };
    entry.minutes.push(e.minute);
    byScorer.set(e.scorerName, entry);
  }
  for (const [name, { id, minutes }] of byScorer) {
    if (minutes.length >= 3) story.hat = { name, goals: minutes.length, minutes };
    else if (minutes.length === 2 && !story.brace) story.brace = { name, minutes };
    const career = id ? ledger[id] : undefined;
    if (id && career && career.goals === minutes.length && !story.firstGoal && career.apps > 0) {
      const p = squad.find((x) => x.id === id);
      if (p) story.firstGoal = { name, minute: minutes[0], age: getPlayerAge(p), homegrown: career.isHomegrownYouth };
    }
  }
  for (let i = 1; i < goals.length && !story.quick; i += 1) {
    if (goals[i].minute - goals[i - 1].minute <= 3) story.quick = [goals[i - 1].minute, goals[i].minute];
  }

  /* cards, keeper, shots */
  const toMan = (e: (typeof facts.reds)[number]): StoryMan[] => (e.scorerName ? [{ name: e.scorerName, minute: e.minute }] : []);
  const redUs = facts.reds.filter((e) => e.teamId === USER_CLUB_ID).flatMap(toMan);
  const redThem = facts.reds.filter((e) => e.teamId !== USER_CLUB_ID).flatMap(toMan);
  const home = facts.isHome;
  const oppOnTarget = home ? match.awayShotsOnTarget : match.homeShotsOnTarget;
  const ownRows: MatchPlayerRating[] = (match.playerRatings ?? []).filter((r) => r.teamId === USER_CLUB_ID && r.minutesPlayed > 0);
  const keepers = ownRows.filter((r) => r.position === 'GK');
  const saves = Math.max(0, oppOnTarget - (them - oppGoals.filter((g) => g.ownGoal).length));
  if (keepers.length === 1 && saves >= KEEPER_SHOW_SAVES) {
    story.keeper = { name: keepers[0].playerName, saves, rating: keepers[0].rating };
  }
  const best = [...ownRows].sort((a, b) => b.rating - a.rating || b.goals - a.goals)[0];
  const heroRow = ownRows.find((r) => r.playerId === match.momPlayerId) ?? best;
  if (heroRow) {
    const p = squad.find((x) => x.id === heroRow.playerId);
    story.hero = {
      name: heroRow.playerName,
      rating: heroRow.rating,
      goals: heroRow.goals,
      assists: heroRow.assists,
      isGk: heroRow.position === 'GK',
      positionWord: POSITION_WORD[heroRow.position],
      age: p ? getPlayerAge(p) : 0,
      homegrown: ledger[heroRow.playerId]?.isHomegrownYouth ?? false,
      isMom: heroRow.playerId === match.momPlayerId,
    };
  }
  const debutRow = ownRows.find((r) => ledger[r.playerId]?.isHomegrownYouth && ledger[r.playerId].apps === 1);
  if (debutRow) {
    const p = squad.find((x) => x.id === debutRow.playerId);
    if (p) story.debut = { name: debutRow.playerName, age: getPlayerAge(p), rating: debutRow.rating };
  }

  /* outsider or favourite: squad strength everywhere, the table once it means something */
  const topEleven = [...squad].sort((a, b) => b.ovr - a.ovr).slice(0, 11);
  const ourStrength = topEleven.length > 0 ? topEleven.reduce((sum, p) => sum + p.ovr, 0) / topEleven.length : 0;
  const strengthGap = ourStrength > 0 ? strengthOf(oppClub) - ourStrength : 0;
  const rankGap =
    isLeague && match.round >= UPSET_FROM_ROUND && index >= 0 && oppIndex >= 0 ? index - oppIndex : 0;
  const bigRankGap = getGiantKillingRankGap(size);
  if (result === 'W' && (strengthGap >= UPSET_STRENGTH_GAP || rankGap >= bigRankGap) && strengthGap > -1) story.upset = 'for';
  // nobody calls it a shock to lose to a side that had as many points
  const hadMorePoints = isLeague
    ? match.round < UPSET_FROM_ROUND || (ourPointsBefore ?? 0) > (theirPointsBefore ?? 0)
    : !withTable || match.round < UPSET_FROM_UCL_NIGHT || (mine?.points ?? 0) > (standings[oppIndex]?.points ?? 0) - 3;
  if (result === 'L' && hadMorePoints && (strengthGap <= -SHOCK_STRENGTH_GAP || (rankGap <= -bigRankGap && strengthGap <= -UPSET_STRENGTH_GAP))) {
    story.upset = 'against';
  }

  const next = isLeague && !hasCupTieAfter(params.cup, match.round)
    ? (fixtures ?? [])
        .filter((f) => f.round === match.round + 1 && (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID))
        .map((f) => {
          const atHome = f.homeTeamId === USER_CLUB_ID;
          const otherId = atHome ? f.awayTeamId : f.homeTeamId;
          const at = standings.findIndex((r) => r.teamId === otherId);
          const other = clubs.find((c) => c.id === otherId);
          return other ? { opp: other.name, venue: atHome ? ('home' as const) : ('away' as const), ...(at >= 0 ? { rank: at + 1 } : {}) } : null;
        })[0]
    : undefined;
  const before = isLeague ? earlierMeeting(fixtures, opponentId, match.round) : undefined;
  const rivalry = describeRivalry({
    dynasty,
    clubId: opponentId,
    seasonNumber,
    cupName,
    about: { c: comp, r: recordedRound(match) },
    wonNow: { cup: params.cup?.championTeamId === USER_CLUB_ID, ucl: ucl?.championTeamId === USER_CLUB_ID },
  });

  const ended = isLeague && fixtures ? endedRuns(runsOf(ourResults(fixtures, match.round - 1)), result) : undefined;

  return {
    club: clubName,
    manager: pressManagerTitle(managerName, clubName, seasonNumber),
    leagueId,
    leagueName: leagueNameOf(leagueId),
    ...(tier ? { tier } : {}),
    season: Math.min(3, Math.max(1, seasonNumber)) as 1 | 2 | 3,
    comp,
    stage: ko
      ? `${ko.round}${ko.leg === 0 ? '' : ` ${ko.leg}차전`}`
      : meetingStageText(comp, match.round, cupName),
    round: match.round,
    left: isLeague ? Math.max(0, totalRounds - match.round) : ko || comp === 'cup' ? 0 : Math.max(0, 8 - match.round),
    opp: oppClub.name,
    score: `${us} - ${them}`,
    us,
    them,
    result,
    venue: resolveMatchVenue(match, USER_CLUB_ID),
    ...(!isLeague && findCatalogClub(opponentId)?.leagueId === leagueId ? { sameLeague: true as const } : {}),
    size,
    ...table,
    ...(ourPointsBefore !== undefined && theirPointsBefore !== undefined ? { gapBefore: ourPointsBefore - theirPointsBefore } : {}),
    ...(duel ? { duel } : {}),
    ...(ko ? { ko } : {}),
    ...(isLeague && fixtures
      ? runsBetweenCups(runsOf(ourResults(fixtures, match.round)), match.round, match.round - 1, cupNights(params.cup, params.cupHistory))
      : { winRun: 0, unbeatenRun: 0, lossRun: 0, winlessRun: 0 }),
    ...(ended ? { ended } : {}),
    goals,
    oppGoals,
    halfLead: facts.halfLead,
    ledBy: facts.ledBy,
    trailedBy: facts.trailedBy,
    redUs,
    redThem,
    ball: home ? Math.round(match.homePossession) : 100 - Math.round(match.homePossession),
    shots: home ? match.homeShots : match.awayShots,
    oppShots: home ? match.awayShots : match.homeShots,
    onTarget: home ? match.homeShotsOnTarget : match.awayShotsOnTarget,
    oppOnTarget,
    ...story,
    ...(before ? { before } : {}),
    ...(next ? { nextUp: next } : {}),
    ...(rivalry ? { rivalry } : {}),
    exPlayers: exPlayersInMatch({ match, dynasty, seasonNumber, squadIds, moods: params.exMoods }),
    ...(params.pledge ? { pledge: params.pledge } : {}),
    ...(params.pressWord ? { pressWord: params.pressWord } : {}),
  };
}

export interface StoryPreviewParams {
  clubName: string;
  managerName: string;
  leagueId: LeagueId;
  tier?: ClubTier;
  seasonNumber: number;
  /** the round just finished */
  round: number;
  totalRounds: number;
  standings: readonly StandingRow[];
  fixtures: readonly Fixture[];
  clubs: readonly Club[];
  aiRosters: Readonly<Record<string, readonly Player[]>>;
  squad: readonly Player[];
  dynasty?: DynastyCareerState | null;
  cupName?: string;
  cup?: DomesticCupState | null;
  cupHistory?: readonly MatchResult[];
  exMoods?: Readonly<Record<string, 'warm' | 'edgy'>>;
}

/** The league match of the coming round, or null when there is none */
export function buildStoryPreview(params: StoryPreviewParams): (StoryPreview & { opponentId: string }) | null {
  const { clubName, managerName, leagueId, tier, seasonNumber, round, totalRounds, standings, fixtures, clubs, aiRosters, squad, dynasty } = params;
  const next = fixtures.find(
    (f) => f.round === round + 1 && (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID) && !getFixtureScore(f),
  );
  if (!next) return null;
  const home = next.homeTeamId === USER_CLUB_ID;
  const opponentId = home ? next.awayTeamId : next.homeTeamId;
  const opp = clubs.find((c) => c.id === opponentId);
  const mine = standings.findIndex((r) => r.teamId === USER_CLUB_ID);
  const theirs = standings.findIndex((r) => r.teamId === opponentId);
  if (!opp || mine < 0 || theirs < 0) return null;
  const runs = runsBetweenCups(runsOf(ourResults(fixtures, round)), round, round, cupNights(params.cup, params.cupHistory));
  const before = earlierMeeting(fixtures, opponentId, round + 1);
  const duel = resolveDuel({ table: tableBeforeRound(fixtures, round + 1), round: round + 1, totalRounds, opponentId });
  const rivalry = describeRivalry({
    dynasty,
    clubId: opponentId,
    seasonNumber,
    cupName: params.cupName,
    wonNow: { cup: params.cup?.championTeamId === USER_CLUB_ID },
  });
  return {
    opponentId,
    club: clubName,
    manager: pressManagerTitle(managerName, clubName, seasonNumber),
    leagueName: leagueNameOf(leagueId),
    ...(tier ? { tier } : {}),
    season: Math.min(3, Math.max(1, seasonNumber)) as 1 | 2 | 3,
    round: round + 1,
    left: Math.max(0, totalRounds - round - 1),
    opp: opp.name,
    venue: home ? 'home' : 'away',
    rank: mine + 1,
    points: standings[mine].points,
    oppRank: theirs + 1,
    oppPoints: standings[theirs].points,
    size: standings.length,
    ...(duel ? { duel } : {}),
    winRun: runs.winRun,
    lossRun: runs.lossRun,
    ...(before ? { before } : {}),
    ...(rivalry ? { rivalry } : {}),
    exPlayers: exPlayersInSquad({
      roster: aiRosters[opponentId],
      dynasty,
      seasonNumber,
      squadIds: new Set(squad.map((p) => p.id)),
      moods: params.exMoods,
    }),
  };
}
