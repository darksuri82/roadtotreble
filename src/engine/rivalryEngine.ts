import { getClubManager } from '../data/aiManagers';
import type { DynastyCareerState, DynastyPlayerCareerRecord, DynastySeasonNumber } from '../types/dynasty';
import type { SeasonState } from '../types/game';
import type { Club, Fixture, LeagueId, MatchCompetitionType, MatchEvent, MatchResult } from '../types/league';
import type { Position } from '../types/player';
import type {
  AlumniExit,
  AlumniRecord,
  DynastyRivalryState,
  RivalryClubRecord,
  RivalryDuelKind,
  RivalryLastMeeting,
  RivalryMoment,
  RivalryMomentKind,
  RivalryStage,
} from '../types/rivalry';
import type { StoryExPlayer, StoryMeeting, StoryMemory, StoryRivalry } from '../types/storyContext';
import type { UclKnockoutTie } from '../types/ucl';
import { getFixtureScore } from '../utils/fixtureScore';
import { formatManagerTitle } from '../utils/managerTitle';
import { resolveKnockoutWinnerId } from './cupEngine';
import { ALL_CLUBS_WITH_LEAGUE } from './dataLoader';
import { getAllMatchEvents } from './matchEventList';
import { USER_CLUB_ID } from './matchEngine';
import { UCL_EXTERNAL_TEAMS } from './uclEngine';

/**
 * v13.1.0 rivals are earned, never given: the user's club has no neighbours, so what makes a club more than an
 * opponent is what happened between the two. Everything here reads the match record, the transfer log and the
 * career ledger; nothing is guessed.
 */

/** Points it takes for a club to become more than an opponent, and how often the two must have met by then */
const STAGE_FLOORS: ReadonlyArray<{ stage: RivalryStage; heat: number; meetings: number }> = [
  { stage: 3, heat: 13, meetings: 4 },
  { stage: 2, heat: 7, meetings: 2 },
  { stage: 1, heat: 3, meetings: 1 },
];
export const RIVALRY_STAGE_LABEL: Readonly<Record<RivalryStage, string>> = { 0: '', 1: '신경전', 2: '라이벌', 3: '숙적' };
/** What a match between the two is called on a badge */
export const RIVALRY_MATCH_LABEL: Readonly<Record<RivalryStage, string>> = { 0: '맞대결', 1: '신경전', 2: '라이벌전', 3: '숙적전' };

const MOMENT_HEAT: Readonly<Record<RivalryMomentKind, number>> = {
  late_win: 2,
  late_loss: 2,
  comeback: 2,
  collapse: 2,
  heavy_win: 1,
  heavy_loss: 1,
  red: 1,
  ko_win: 2,
  ko_loss: 3,
  final_win: 5,
  final_loss: 5,
  hijack: 3,
  betrayal: 3,
};
/** How long a memory lasts against the others: only the strongest few are kept */
const MOMENT_WEIGHT: Readonly<Record<RivalryMomentKind, number>> = {
  final_win: 9,
  final_loss: 9,
  ko_loss: 6,
  ko_win: 5,
  late_loss: 5,
  late_win: 5,
  collapse: 4,
  comeback: 4,
  hijack: 4,
  betrayal: 4,
  heavy_loss: 3,
  heavy_win: 3,
  red: 2,
};
const DUEL_HEAT: Readonly<Record<RivalryDuelKind, number>> = { title: 3, top4: 2, relegation: 2 };
const MAX_MOMENTS_PER_CLUB = 4;
const PREV_MEETING_HEAT = 3;
const LATE_MINUTE = 85;
const HEAVY_MARGIN = 3;
/** From here on the table says something about who fights for what */
export const DUEL_FROM_ROUND = 10;
const DUEL_MAX_GAP = 5;
/** Beaten by the same club again and again (or never losing to it) is a story of its own */
const BOGEY_RUN = 3;
/** A sale only stings when he was one of the best we had */
const KEY_PLAYER_OVR = 82;

/** Nights that were close, whoever won */
const CLOSE_NIGHTS: ReadonlySet<RivalryMomentKind> = new Set<RivalryMomentKind>(['late_win', 'comeback', 'ko_win', 'final_win']);

const isTransferStory = (m: RivalryMoment): boolean => m.k === 'hijack' || m.k === 'betrayal';
/** So many wins for one defeat, and nobody speaks of a rival */
const ONE_SIDED = 5;

/** Nobody calls a side he always beats a rival: it takes something they did to us, or a title both were after */
function grudgesOf(r: RivalryClubRecord): number {
  const taken = (r.moments ?? []).filter(isTransferStory).length;
  return r.l + (r.ko?.l ?? 0) + (r.duels?.title ?? 0) + taken;
}

export function rivalryStageOf(record: RivalryClubRecord | undefined): RivalryStage {
  if (!record) return 0;
  const stage = STAGE_FLOORS.find((f) => record.heat >= f.heat && record.p >= f.meetings)?.stage ?? 0;
  const grudges = grudgesOf(record);
  const wasClose = record.d > 0 || (record.moments ?? []).some((m) => CLOSE_NIGHTS.has(m.k));
  // a side that has beaten us once in seven or eight meetings is no more than an awkward one
  const isOneSided =
    record.w >= ONE_SIDED * Math.max(1, record.l + (record.ko?.l ?? 0)) && !record.duels?.title && !(record.moments ?? []).some(isTransferStory);
  const ceiling = isOneSided ? (wasClose || grudges > 0 ? 1 : 0) : grudges >= 2 ? 3 : grudges === 1 ? 2 : wasClose ? 1 : 0;
  return Math.min(stage, ceiling) as RivalryStage;
}

/* ------------------------------------------------------------------------------------------------ clubs */

interface StaticClub {
  club: Club;
  leagueId: LeagueId | null;
}

let clubIndex: Map<string, StaticClub> | null = null;
function clubsById(): Map<string, StaticClub> {
  if (!clubIndex) {
    clubIndex = new Map<string, StaticClub>();
    for (const { club, leagueId } of ALL_CLUBS_WITH_LEAGUE) clubIndex.set(club.id, { club, leagueId });
    for (const entry of UCL_EXTERNAL_TEAMS) {
      if (!clubIndex.has(entry.club.id)) clubIndex.set(entry.club.id, { club: entry.club, leagueId: null });
    }
  }
  return clubIndex;
}

/** The catalogue club behind an id: names, colours and managers never change during a run */
export function findCatalogClub(clubId: string): StaticClub | undefined {
  return clubsById().get(clubId);
}

/** Transfer records know clubs by name only */
export function findCatalogClubByName(name: string | undefined): StaticClub | undefined {
  if (!name) return undefined;
  for (const entry of clubsById().values()) {
    if (entry.club.name === name || entry.club.shortName === name) return entry;
  }
  return undefined;
}

export function resolveRivalManager(club: Club): { title: string; known: boolean } {
  const { name } = getClubManager(club);
  return { title: formatManagerTitle(name), known: !name.trim().endsWith('감독') };
}

/* ------------------------------------------------------------------------------------- one match, read once */

export interface MeetingFacts {
  opponentId: string;
  competition: MatchCompetitionType;
  isHome: boolean;
  gf: number;
  ga: number;
  /** goals in the order they fell; empty when the record no longer holds all of them */
  goals: MatchEvent[];
  goalsComplete: boolean;
  /** biggest lead / deficit during the match (0 when unknown) */
  ledBy: number;
  trailedBy: number;
  halfLead: number;
  /** the goal that put the winner ahead for good */
  decider?: MatchEvent;
  reds: MatchEvent[];
  pens?: { us: number; them: number };
}

const eventOrder = (a: MatchEvent, b: MatchEvent): number =>
  a.minute - b.minute || (a.addedMinute ?? 0) - (b.addedMinute ?? 0);

export function isOwnGoal(ev: MatchEvent): boolean {
  return ev.isOwnGoal === true || Boolean(ev.scorerName?.includes('(자책골)'));
}

/** The Champions League final carries the round number of the semi-final's second leg: the records keep it one later */
const UCL_FINAL_ROUND = 17;
export function recordedRound(match: Pick<MatchResult, 'round' | 'fixtureId'>): number {
  return match.fixtureId.startsWith('ucl-final-') ? UCL_FINAL_ROUND : match.round;
}

export function readMeeting(match: MatchResult, clubId: string = USER_CLUB_ID): MeetingFacts | null {
  const isHome = match.homeTeamId === clubId;
  if (!isHome && match.awayTeamId !== clubId) return null;
  const gf = isHome ? match.homeGoals : match.awayGoals;
  const ga = isHome ? match.awayGoals : match.homeGoals;
  const all = getAllMatchEvents(match);
  const goalEvents = all.filter((e) => e.type === 'goal').sort(eventOrder);
  const goalsComplete =
    goalEvents.filter((e) => e.teamId === clubId).length === gf && goalEvents.filter((e) => e.teamId !== clubId).length === ga;
  let lead = 0;
  let ledBy = 0;
  let trailedBy = 0;
  let decider: MatchEvent | undefined;
  if (goalsComplete) {
    for (const e of goalEvents) {
      // the last goal that broke a level score; the winner never fell back to level after it
      if (lead === 0) decider = e;
      lead += e.teamId === clubId ? 1 : -1;
      ledBy = Math.max(ledBy, lead);
      trailedBy = Math.max(trailedBy, -lead);
    }
  }
  const halfUs = (isHome ? match.halftimeHomeGoals : match.halftimeAwayGoals) ?? 0;
  const halfThem = (isHome ? match.halftimeAwayGoals : match.halftimeHomeGoals) ?? 0;
  const pens = match.extraTime?.penalties;
  return {
    opponentId: isHome ? match.awayTeamId : match.homeTeamId,
    competition: match.competition ?? 'league',
    isHome,
    gf,
    ga,
    goals: goalsComplete ? goalEvents : [],
    goalsComplete,
    ledBy,
    trailedBy,
    halfLead: halfUs - halfThem,
    ...(decider && gf !== ga ? { decider } : {}),
    reds: all.filter((e) => e.type === 'red'),
    ...(pens
      ? {
          pens: isHome
            ? { us: pens.homePenGoals, them: pens.awayPenGoals }
            : { us: pens.awayPenGoals, them: pens.homePenGoals },
        }
      : {}),
  };
}

/* --------------------------------------------------------------------------------------- the table before a match */

export interface TableRowLite {
  teamId: string;
  points: number;
  gd: number;
  gf: number;
  played: number;
}

/** The league table as it stood before `round`; null when the save no longer holds every result up to there */
export function tableBeforeRound(fixtures: readonly Fixture[], round: number): TableRowLite[] | null {
  const rows = new Map<string, TableRowLite>();
  const rowOf = (id: string): TableRowLite => {
    let row = rows.get(id);
    if (!row) {
      row = { teamId: id, points: 0, gd: 0, gf: 0, played: 0 };
      rows.set(id, row);
    }
    return row;
  };
  for (const f of fixtures) {
    const home = rowOf(f.homeTeamId);
    const away = rowOf(f.awayTeamId);
    if (f.round >= round) continue;
    const score = getFixtureScore(f);
    if (!score) return null;
    home.played += 1;
    away.played += 1;
    home.gf += score.homeGoals;
    away.gf += score.awayGoals;
    home.gd += score.homeGoals - score.awayGoals;
    away.gd += score.awayGoals - score.homeGoals;
    if (score.homeGoals === score.awayGoals) {
      home.points += 1;
      away.points += 1;
    } else if (score.homeGoals > score.awayGoals) home.points += 3;
    else away.points += 3;
  }
  // an emergency save drops the rounds already played: half a table would call anybody a relegation side
  if (rows.size < 4 || (rows.get(USER_CLUB_ID)?.played ?? -1) < round - 1) return null;
  return [...rows.values()].sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
}

/** Two clubs in the same race, close enough that one match moves both */
export function resolveDuel(params: {
  table: readonly TableRowLite[] | null;
  round: number;
  totalRounds: number;
  opponentId: string;
}): RivalryDuelKind | undefined {
  const { table, round, totalRounds, opponentId } = params;
  if (!table || round < DUEL_FROM_ROUND) return undefined;
  const ours = table.findIndex((r) => r.teamId === USER_CLUB_ID);
  const theirs = table.findIndex((r) => r.teamId === opponentId);
  if (ours < 0 || theirs < 0) return undefined;
  if (Math.abs(table[ours].points - table[theirs].points) > DUEL_MAX_GAP) return undefined;
  const upper = Math.min(ours, theirs);
  const lower = Math.max(ours, theirs);
  const pointsLeft = Math.max(0, totalRounds - round + 1) * 3;
  // the lower of the two decides whether both are still in the race
  if (lower <= 2 && table[0].points - table[lower].points <= Math.min(6, pointsLeft)) return 'title';
  if (upper <= 4 && lower >= 3 && lower <= 6 && table[3].points - table[lower].points <= pointsLeft) return 'top4';
  const firstDown = table[table.length - 3];
  if (upper >= table.length - 6 && lower >= table.length - 4 && table[upper].points - firstDown.points <= pointsLeft) return 'relegation';
  return undefined;
}

/* ------------------------------------------------------------------------------------------------ recording */

const emptyClubRecord = (): RivalryClubRecord => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, streak: 0, heat: 0 });

function rememberMoments(before: readonly RivalryMoment[] | undefined, added: readonly RivalryMoment[]): RivalryMoment[] {
  const all = [...(before ?? []), ...added];
  if (all.length <= MAX_MOMENTS_PER_CLUB) return all;
  // the weakest memory goes first, the older one of two equals
  const keep = all
    .map((m, i) => ({ m, i, weight: MOMENT_WEIGHT[m.k] + Math.max(0, Math.abs((m.gf ?? 0) - (m.ga ?? 0)) - 3) }))
    .sort((a, b) => b.weight - a.weight || b.i - a.i)
    .slice(0, MAX_MOMENTS_PER_CLUB)
    .sort((a, b) => a.i - b.i);
  return keep.map((k) => k.m);
}

type KnockoutOutcome = { won: boolean; isFinal: boolean } | null;

/** Did this match settle a knockout tie, and for whom */
function resolveKnockoutOutcome(match: MatchResult, season: SeasonState, facts: MeetingFacts): KnockoutOutcome {
  if (facts.competition === 'cup') {
    return { won: resolveKnockoutWinnerId(match) === USER_CLUB_ID, isFinal: /-final-/.test(match.fixtureId) };
  }
  if (facts.competition !== 'ucl' || !/^ucl-(playoff|r16|qf|sf|final)-/.test(match.fixtureId)) return null;
  const stage = match.fixtureId.split('-')[1] as keyof NonNullable<SeasonState['ucl']>['ties'];
  if (stage === ('final' as typeof stage)) {
    return { won: resolveKnockoutWinnerId(match) === USER_CLUB_ID, isFinal: true };
  }
  if (!match.fixtureId.endsWith('leg2')) return null;
  const tie: UclKnockoutTie | undefined = (season.ucl?.ties?.[stage] ?? []).find(
    (t) =>
      (t.teamAId === USER_CLUB_ID && t.teamBId === facts.opponentId) ||
      (t.teamBId === USER_CLUB_ID && t.teamAId === facts.opponentId),
  );
  return tie?.winnerId ? { won: tie.winnerId === USER_CLUB_ID, isFinal: false } : null;
}

const goalName = (ev: MatchEvent | undefined): { n?: string } =>
  ev && !isOwnGoal(ev) && ev.scorerName ? { n: ev.scorerName } : {};

/** What this match leaves behind between the two clubs */
function momentsOf(match: MatchResult, season: SeasonState, facts: MeetingFacts, s: DynastySeasonNumber): RivalryMoment[] {
  const base = { s, c: facts.competition, r: recordedRound(match), gf: facts.gf, ga: facts.ga };
  const out: RivalryMoment[] = [];
  const won = facts.gf > facts.ga;
  const lost = facts.gf < facts.ga;
  const ko = resolveKnockoutOutcome(match, season, facts);
  if (ko) {
    const k: RivalryMomentKind = ko.isFinal ? (ko.won ? 'final_win' : 'final_loss') : ko.won ? 'ko_win' : 'ko_loss';
    out.push({ ...base, k, ...(facts.pens ? { pf: facts.pens.us, pa: facts.pens.them } : {}) });
  }
  if ((won || lost) && facts.decider && facts.decider.minute >= LATE_MINUTE) {
    out.push({ ...base, k: won ? 'late_win' : 'late_loss', m: facts.decider.minute, ...goalName(facts.decider) });
  }
  if (won && facts.trailedBy >= 1) out.push({ ...base, k: 'comeback' });
  if (lost && facts.ledBy >= 1) out.push({ ...base, k: 'collapse' });
  if (Math.abs(facts.gf - facts.ga) >= HEAVY_MARGIN) out.push({ ...base, k: won ? 'heavy_win' : 'heavy_loss' });
  const red = facts.reds[0];
  if (red) out.push({ ...base, k: 'red', m: red.minute, ...(red.scorerName ? { n: red.scorerName } : {}) });
  return out;
}

function addMeeting(
  record: RivalryClubRecord,
  match: MatchResult,
  facts: MeetingFacts,
  season: SeasonState,
  s: DynastySeasonNumber,
): RivalryClubRecord {
  const won = facts.gf > facts.ga;
  const lost = facts.gf < facts.ga;
  const moments = momentsOf(match, season, facts, s).map((m) => ({ ...m, i: record.p + 1 }));
  const duel =
    facts.competition === 'league'
      ? resolveDuel({
          table: match.round >= DUEL_FROM_ROUND ? tableBeforeRound(season.fixtures, match.round) : null,
          round: match.round,
          totalRounds: season.totalRounds,
          opponentId: facts.opponentId,
        })
      : undefined;
  const ko = moments.find((m) => m.k === 'ko_win' || m.k === 'ko_loss' || m.k === 'final_win' || m.k === 'final_loss');
  const koWon = ko?.k === 'ko_win' || ko?.k === 'final_win';
  const streak = won ? Math.max(0, record.streak) + 1 : lost ? Math.min(0, record.streak) - 1 : 0;
  const { last } = record;
  // beating a side that never took a point off us stirs nothing up
  const isWalkover = won && record.l + record.d === 0;
  const letter = ko ? (koWon ? (won ? 'W' : 'w') : lost ? 'L' : 'l') : won ? 'W' : lost ? 'L' : 'D';
  return {
    ...record,
    p: record.p + 1,
    w: record.w + (won ? 1 : 0),
    d: record.d + (!won && !lost ? 1 : 0),
    l: record.l + (lost ? 1 : 0),
    gf: record.gf + facts.gf,
    ga: record.ga + facts.ga,
    streak,
    heat: record.heat + moments.reduce((sum, m) => sum + (isWalkover && m.k === 'heavy_win' ? 0 : MOMENT_HEAT[m.k]), 0) +
      (duel ? DUEL_HEAT[duel] : 0) + (Math.abs(streak) >= BOGEY_RUN && !isWalkover ? 1 : 0),
    ...(record.p === 0 || record.seq !== undefined ? { seq: (record.seq ?? '') + letter } : {}),
    ...(duel ? { duels: { ...record.duels, [duel]: (record.duels?.[duel] ?? 0) + 1 } } : {}),
    ...(ko ? { ko: { w: (record.ko?.w ?? 0) + (koWon ? 1 : 0), l: (record.ko?.l ?? 0) + (koWon ? 0 : 1) } } : {}),
    // the meeting before the last one is only ever told about a club that means something
    prev: last && record.heat >= PREV_MEETING_HEAT ? last : undefined,
    last: {
      s,
      c: facts.competition,
      r: recordedRound(match),
      gf: facts.gf,
      ga: facts.ga,
      ...(ko ? { ko: koWon ? ('w' as const) : ('l' as const) } : {}),
      ...(ko && facts.pens ? { pf: facts.pens.us, pa: facts.pens.them } : {}),
    },
    ...(moments.length > 0 ? { moments: rememberMoments(record.moments, moments) } : {}),
  };
}

const EXIT_BY_KIND: Readonly<Record<string, AlumniExit | undefined>> = {
  sell: 'sell',
  swap: 'sell',
  release: 'release',
  expire: 'expire',
};

/**
 * Players who left before the run kept this record: the departure list knows how, not for how much. Sales, releases
 * and expired contracts of that list belong to the summer after `departedSeason`; a trade can also have been made in
 * the winter of it, and then only the trade log of the running season knows the round.
 */
function seedAlumni(dynasty: DynastyCareerState, season: SeasonState, s: number): Record<string, AlumniRecord> {
  const out: Record<string, AlumniRecord> = {};
  for (const rec of Object.values(dynasty.formerUserPlayers ?? {})) {
    const isTrade = rec.departureType === 'trade';
    const traded =
      isTrade && rec.departedSeason === s
        ? season.transferMarket?.tradeHistory?.find((t) => t.sentPlayers.some((p) => p.id === rec.playerId))
        : undefined;
    out[rec.playerId] = {
      s: Math.min(3, isTrade ? rec.departedSeason : rec.departedSeason + 1) as DynastySeasonNumber,
      r: traded ? Math.max(0, traded.round) : 0,
      via: rec.departureType === 'released' ? 'release' : rec.departureType === 'fa_release' ? 'expire' : 'sell',
      ovr: rec.ovrAtDeparture,
      ...(rec.initialDestinationClubName ? { to: rec.initialDestinationClubName } : {}),
      ...(isTrade && !traded ? { seeded: true as const } : {}),
    };
  }
  return out;
}

export interface RecordNarrativeParams {
  dynasty: DynastyCareerState;
  season: SeasonState;
  /** the season state before the action; only transfers are compared with it */
  previousSeason?: SeasonState | null;
  squadIds: ReadonlySet<string>;
}

/**
 * Brings the run's rivalries and its old pupils up to date. Matches are counted by a cursor kept in the save, so
 * a reducer that runs twice for one match, a skipped month or a reloaded save never counts one twice.
 */
export function recordDynastyNarrative(params: RecordNarrativeParams): DynastyCareerState {
  const { dynasty, season, previousSeason, squadIds } = params;
  const s = (season.seasonNumber ?? dynasty.currentSeasonNumber) as DynastySeasonNumber;
  const known = dynasty.rivalries;
  const cursor =
    known && known.cursor.s === s ? { ...known.cursor } : { s, league: 0, cup: 0, ucl: 0 };
  const lists: Array<readonly ['league' | 'cup' | 'ucl', readonly MatchResult[]]> = [
    ['league', season.userMatchHistory ?? []],
    ['cup', season.userCupMatchHistory ?? []],
    ['ucl', season.userUclMatchHistory ?? []],
  ];
  const fresh = lists.flatMap(([key, list]) => {
    const from = Math.min(cursor[key], list.length);
    const added = list.slice(from);
    cursor[key] = list.length;
    return added;
  });

  /* transfers: only what is new in this action */
  const outs = (season.transferLog ?? []).filter((e) => e.direction === 'out' && EXIT_BY_KIND[e.kind]);
  const alumniBefore = dynasty.alumni ?? seedAlumni(dynasty, season, s);
  let alumni = alumniBefore;
  const newOuts = outs.filter((e) => {
    const rec = alumniBefore[e.playerId];
    const es = e.seasonNumber as DynastySeasonNumber;
    return !rec || rec.s < es || (rec.s === es && rec.r < Math.max(0, e.round));
  });
  for (const e of newOuts) {
    const before = alumni[e.playerId];
    alumni = {
      ...alumni,
      [e.playerId]: {
        s: e.seasonNumber as DynastySeasonNumber,
        r: Math.max(0, e.round),
        // round -1: an older save does not know when in the season it was
        ...(e.round < 0 ? { seeded: true as const } : {}),
        via: EXIT_BY_KIND[e.kind]!,
        ovr: e.ovr,
        ...(e.feeM ? { feeM: e.feeM } : {}),
        ...(e.clubName ? { to: e.clubName } : {}),
        ...(before?.vs ? { vs: before.vs } : {}),
        ...(before?.open ? { open: true as const } : {}),
      },
    };
  }
  const knownCues = new Set((previousSeason?.recentMarketNewsCues ?? []).map((c) => c.id));
  const hijacks = previousSeason
    ? (season.recentMarketNewsCues ?? []).filter((c) => c.kind === 'hijack_stolen' && !knownCues.has(c.id))
    : [];

  if (fresh.length === 0 && newOuts.length === 0 && hijacks.length === 0 && known && known.cursor.s === s && dynasty.alumni) {
    return dynasty;
  }

  // a run that began before v13.1.0 has no record of its earlier seasons
  const since = known ? known.since : s > 1 ? s : undefined;
  const clubs: Record<string, RivalryClubRecord> = { ...known?.clubs };
  for (const match of fresh) {
    const facts = readMeeting(match);
    if (!facts) continue;
    clubs[facts.opponentId] = addMeeting(clubs[facts.opponentId] ?? emptyClubRecord(), match, facts, season, s);
    if (!match.playerRatings?.length) {
      // an older save keeps the line-ups of the last matches only: who had left by then may have been on the other side
      const gone = (rec: AlumniRecord): boolean =>
        rec.s < s || (rec.s === s && (facts.competition !== 'league' || match.round > rec.r));
      alumni = Object.fromEntries(
        Object.entries(alumni).map(([id, rec]) => [id, !rec.open && gone(rec) ? { ...rec, open: true as const } : rec]),
      );
    }
    for (const row of match.playerRatings ?? []) {
      const rec = alumni[row.playerId];
      if (!rec || row.teamId === USER_CLUB_ID || row.minutesPlayed <= 0 || squadIds.has(row.playerId)) continue;
      alumni = {
        ...alumni,
        [row.playerId]: {
          ...rec,
          vs: {
            p: (rec.vs?.p ?? 0) + 1,
            g: (rec.vs?.g ?? 0) + row.goals,
            a: (rec.vs?.a ?? 0) + row.assists,
            last: {
              s,
              c: facts.competition,
              r: recordedRound(match),
              g: row.goals,
              a: row.assists,
              rt: Math.round(row.rating * 10),
              ...(match.momPlayerId === row.playerId ? { mom: true as const } : {}),
              gf: facts.gf,
              ga: facts.ga,
            },
          },
        },
      };
    }
  }
  const addTransferMoment = (clubName: string | undefined, k: 'hijack' | 'betrayal', player: string): void => {
    const target = findCatalogClubByName(clubName);
    if (!target || target.club.name === season.replacedClubName) return;
    const id = target.club.id;
    const record = clubs[id] ?? emptyClubRecord();
    // a club we never play has nothing to be a rival about
    if (target.leagueId !== season.leagueId && record.p === 0) return;
    clubs[id] = {
      ...record,
      heat: record.heat + MOMENT_HEAT[k],
      moments: rememberMoments(record.moments, [{ s, k, n: player, i: record.p }]),
    };
  };
  for (const cue of hijacks) addTransferMoment(cue.clubName, 'hijack', cue.playerName);
  for (const e of newOuts) {
    if (e.kind === 'sell' && e.ovr >= KEY_PLAYER_OVR && known) addTransferMoment(e.clubName, 'betrayal', e.playerName);
  }
  return { ...dynasty, rivalries: { cursor, clubs, ...(since ? { since } : {}) }, alumni };
}

/* ------------------------------------------------------------------------------------------------ reading */

const COMP_ORDER: Readonly<Record<MatchCompetitionType, number>> = { league: 0, cup: 1, ucl: 2 };

export function seasonsAgoText(then: number, now: number): string {
  const ago = now - then;
  return ago <= 0 ? '이번 시즌' : ago === 1 ? '지난 시즌' : '두 시즌 전';
}

/**
 * '12라운드' · 'FA컵 8강' · 'UCL 16강'. Cup records hold the stage number or the round it was played after.
 * `withLeg` names the leg of a two-legged tie: for a text that quotes the score of that one match.
 */
export function meetingStageText(c: MatchCompetitionType, r: number, cupName: string, withLeg = false): string {
  if (c === 'league') return `${r}라운드`;
  if (c === 'cup') {
    const stages = ['16강', '8강', '4강', '결승'];
    const idx = r >= 1 && r <= 4 ? r - 1 : r >= 32 ? 3 : r >= 24 ? 2 : r >= 16 ? 1 : 0;
    return `${cupName} ${stages[idx]}`;
  }
  if (r <= 8) return `UCL 리그 페이즈 ${r}차전`;
  if (r >= UCL_FINAL_ROUND) return 'UCL 결승';
  const round = `UCL ${['플레이오프', '16강', '8강', '4강'][Math.min(3, Math.floor((r - 9) / 2))]}`;
  return withLeg ? `${round} ${(r - 9) % 2 === 0 ? 1 : 2}차전` : round;
}

function meetingOf(m: RivalryLastMeeting, now: number, cupName: string): StoryMeeting {
  return {
    when: seasonsAgoText(m.s, now),
    stage: meetingStageText(m.c, m.r, cupName, true),
    score: `${m.gf} - ${m.ga}`,
    result: m.gf > m.ga ? 'W' : m.gf < m.ga ? 'L' : 'D',
    comp: m.c,
    ...(m.ko ? { settled: m.ko === 'w' ? ('won' as const) : ('lost' as const) } : {}),
    ...(m.pf !== undefined && m.pa !== undefined ? { pens: `${m.pf} - ${m.pa}` } : {}),
  };
}

/** The first leg of the tie this second leg belongs to: no old story, half of the same one */
const isSameTie = (a: { s: number; c?: MatchCompetitionType; r?: number }, about: { s: number; c: MatchCompetitionType; r: number }): boolean =>
  a.s === about.s && a.c === 'ucl' && about.c === 'ucl' && about.r >= 10 && about.r < UCL_FINAL_ROUND && about.r % 2 === 0 &&
  a.r === about.r - 1;
const KO_MOMENTS: ReadonlySet<RivalryMomentKind> = new Set<RivalryMomentKind>(['ko_win', 'ko_loss', 'final_win', 'final_loss']);
const OUR_NIGHTS: ReadonlySet<RivalryMomentKind> = new Set<RivalryMomentKind>(['final_win', 'ko_win', 'late_win', 'comeback', 'heavy_win']);
const THEIR_NIGHTS: ReadonlySet<RivalryMomentKind> = new Set<RivalryMomentKind>(['final_loss', 'ko_loss', 'late_loss', 'collapse', 'heavy_loss']);
/** An old score that has been settled since is told only when there is nothing better */
const SETTLED_LOSS = 3;
/** The tie that was settled the last time the two met is what everybody talks about */
const FRESH_TIE_BONUS = 20;

export interface RivalryQuery {
  dynasty: DynastyCareerState | null | undefined;
  clubId: string;
  seasonNumber: number;
  cupName?: string;
  /** the match the text is about: `prev` and `memory` then speak of what came before it */
  about?: { c: MatchCompetitionType; r: number };
  /** the cups we have lifted this season */
  wonNow?: { cup?: boolean; ucl?: boolean };
}

export function describeRivalry(query: RivalryQuery): StoryRivalry | undefined {
  const { dynasty, clubId, seasonNumber, cupName = '컵대회', about, wonNow } = query;
  const record = dynasty?.rivalries?.clubs[clubId];
  const entry = findCatalogClub(clubId);
  if (!record || !entry || record.p + (record.moments?.length ?? 0) === 0) return undefined;
  const stage = rivalryStageOf(record);
  const manager = resolveRivalManager(entry.club);
  const isAbout = (m: { s: number; c?: MatchCompetitionType; r?: number }): boolean =>
    about !== undefined && m.s === seasonNumber && m.c === about.c && m.r === about.r;
  // a cup night against the same club may have been played before the league match gets its report
  const { last } = record;
  const cameBefore = last && about && (last.s < seasonNumber || (last.c === about.c && last.r < about.r));
  const cameLater = last && about && !isAbout(last) && !cameBefore ? last : undefined;
  const isLater = (m: RivalryMoment): boolean =>
    cameLater !== undefined && m.s === cameLater.s && m.c === cameLater.c && m.r === cameLater.r;
  const beforeIt = cameLater ? undefined : last && isAbout(last) ? record.prev : last;
  const ofThisTie = (m: { s: number; c?: MatchCompetitionType; r?: number }): boolean =>
    about !== undefined && isSameTie(m, { ...about, s: seasonNumber });
  const previous = beforeIt && !ofThisTie(beforeIt) ? beforeIt : undefined;
  const between = cameLater ? record.seq?.slice(0, -2) : beforeIt === record.last ? record.seq : record.seq?.slice(0, -1);
  const since = (m: RivalryMoment): { w: number; l: number; met: number } | undefined => {
    if (m.i === undefined || between === undefined) return undefined;
    const later = between.slice(m.i);
    return { w: later.replace(/[^Ww]/g, '').length, l: later.replace(/[^Ll]/g, '').length, met: later.length };
  };
  const weightNow = (m: RivalryMoment): number => {
    const later = since(m);
    const settled = later && ((THEIR_NIGHTS.has(m.k) && later.w > 0) || (OUR_NIGHTS.has(m.k) && later.l > 0));
    const isLastNight =
      previous?.ko !== undefined && previous.s === seasonNumber && KO_MOMENTS.has(m.k) &&
      m.s === previous.s && m.c === previous.c && m.r === previous.r;
    return MOMENT_WEIGHT[m.k] - (settled ? SETTLED_LOSS : 0) + (isLastNight ? FRESH_TIE_BONUS : 0);
  };
  const best = [...(record.moments ?? [])]
    .filter((m) => !isAbout(m) && !ofThisTie(m) && !isLater(m))
    .sort((a, b) => weightNow(b) - weightNow(a) || b.s - a.s || COMP_ORDER[b.c ?? 'league'] - COMP_ORDER[a.c ?? 'league'])[0];
  const bestSince = best && since(best);
  const isCupHome =
    best?.k === 'final_loss' &&
    (best.s < seasonNumber && Boolean(best.c === 'ucl' ? wonNow?.ucl : wonNow?.cup) ||
      (dynasty?.seasonSnapshots ?? []).some((snap) => snap.seasonNumber > best.s && (best.c === 'ucl' ? snap.uclWon : snap.cupWon)));
  const memory: StoryMemory | undefined = best
    ? {
        kind: best.k,
        when: seasonsAgoText(best.s, seasonNumber),
        ...(best.c && best.r !== undefined ? { stage: meetingStageText(best.c, best.r, cupName, !KO_MOMENTS.has(best.k)) } : {}),
        ...(best.gf !== undefined && best.ga !== undefined ? { score: `${best.gf} - ${best.ga}` } : {}),
        ...(best.m !== undefined ? { minute: best.m } : {}),
        ...(best.n ? { player: best.n } : {}),
        ...(bestSince ? { sinceW: bestSince.w, sinceL: bestSince.l, met: bestSince.met } : {}),
        ...(isCupHome ? { cupHome: true as const } : {}),
      }
    : undefined;
  return {
    clubId,
    name: entry.club.name,
    manager: manager.title,
    managerKnown: manager.known,
    stage,
    label: RIVALRY_STAGE_LABEL[stage],
    p: record.p,
    w: record.w,
    d: record.d,
    l: record.l,
    gf: record.gf,
    ga: record.ga,
    streak: record.streak,
    duels: { title: record.duels?.title ?? 0, top4: record.duels?.top4 ?? 0, relegation: record.duels?.relegation ?? 0 },
    koWon: record.ko?.w ?? 0,
    koLost: record.ko?.l ?? 0,
    ...(dynasty?.rivalries?.since ? { since: dynasty.rivalries.since } : {}),
    ...(previous ? { prev: meetingOf(previous, seasonNumber, cupName) } : {}),
    ...(memory ? { memory } : {}),
  };
}

/** Clubs that are more than opponents by now, the fiercest first */
export function listRivals(state: DynastyRivalryState | undefined, minStage: RivalryStage = 1): Array<{ clubId: string; stage: RivalryStage; record: RivalryClubRecord }> {
  return Object.entries(state?.clubs ?? {})
    .map(([clubId, record]) => ({ clubId, record, stage: rivalryStageOf(record) }))
    .filter((r) => r.stage >= minStage)
    .sort((a, b) => b.stage - a.stage || b.record.heat - a.record.heat || b.record.p - a.record.p || a.clubId.localeCompare(b.clubId));
}

const POSITION_WORD: Readonly<Record<Position, string>> = { GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' };

/** Matches it takes to be remembered as one of ours */
const EX_PLAYER_MIN_APPS = 5;

export function leftWhenText(rec: Pick<AlumniRecord, 's' | 'r' | 'seeded'>, seasonNumber: number): string {
  const ago = seasonNumber - rec.s;
  if (rec.seeded || ago >= 2) return seasonsAgoText(rec.s, seasonNumber);
  if (rec.r === 0) return ago <= 0 ? '지난여름' : '지난 시즌을 앞두고';
  return ago <= 0 ? '이번 시즌 도중' : '지난 시즌 도중';
}

/** Raised here, or a winner here: he does not rub it in. Shown the door: he does. A talk on the phone settles it. */
function attitudeOf(
  rec: AlumniRecord,
  career: DynastyPlayerCareerRecord,
  wonWithUs: boolean,
  mood: 'warm' | 'edgy' | undefined,
): 'respect' | 'provoke' {
  if (mood) return mood === 'warm' ? 'respect' : 'provoke';
  if (career.isHomegrownYouth || wonWithUs) return 'respect';
  if (rec.via !== 'sell') return 'provoke';
  return career.apps >= 20 ? 'respect' : 'provoke';
}

/**
 * One old pupil in the form the texts need, or undefined when he hardly played for us (or never did): his matches
 * and goals come from the career ledger, so nobody is called a former player who was not one.
 */
export function describeExPlayer(params: {
  playerId: string;
  dynasty: DynastyCareerState | null | undefined;
  seasonNumber: number;
  match?: MatchResult | null;
  mood?: 'warm' | 'edgy';
}): StoryExPlayer | undefined {
  const { playerId, dynasty, seasonNumber, match, mood } = params;
  const rec = dynasty?.alumni?.[playerId];
  const career: DynastyPlayerCareerRecord | undefined = dynasty?.dynastyPlayerLedger?.[playerId];
  if (!rec || !career || career.apps < EX_PLAYER_MIN_APPS) return undefined;
  const row = match?.playerRatings?.find((r) => r.playerId === playerId && r.teamId !== USER_CLUB_ID);
  const seasons = Object.values(career.bySeason).filter((b) => b && b.apps > 0).length;
  const wonWithUs = (dynasty?.seasonSnapshots ?? []).some(
    (snap) =>
      (snap.isLeagueChampion || snap.cupWon || snap.uclWon) &&
      snap.seasonNumber < rec.s &&
      (career.bySeason[snap.seasonNumber]?.apps ?? 0) > 0,
  );
  return {
    playerId,
    name: career.name,
    positionWord: POSITION_WORD[career.position],
    isGk: career.position === 'GK',
    apps: career.apps,
    goals: career.goals,
    assists: career.assists,
    seasons: Math.max(1, seasons),
    via: rec.via,
    ...(rec.feeM ? { feeM: rec.feeM } : {}),
    leftWhen: leftWhenText(rec, seasonNumber),
    homegrown: career.isHomegrownYouth,
    wonWithUs,
    vsApps: rec.vs?.p ?? 0,
    vsGoals: rec.vs?.g ?? 0,
    // he may have met us in a season, or in a match, that was not recorded
    ...(rec.open || rec.seeded || rec.s < (dynasty?.rivalries?.since ?? 1) ? { vsUnknown: true as const } : {}),
    ...(row && match
      ? {
          match: {
            goals: row.goals,
            assists: row.assists,
            rating: row.rating,
            minutes: row.minutesPlayed,
            isMom: match.momPlayerId === playerId,
          },
        }
      : {}),
    ...(mood ? { mood } : {}),
    attitude: attitudeOf(rec, career, wonWithUs, mood),
  };
}

const exWeight = (e: StoryExPlayer): number =>
  (e.match ? e.match.goals * 40 + e.match.assists * 20 + (e.match.isMom ? 25 : 0) : 0) + e.apps + e.goals * 2 + (e.homegrown ? 15 : 0);

/** Old pupils who played against us in `match` */
export function exPlayersInMatch(params: {
  match: MatchResult;
  dynasty: DynastyCareerState | null | undefined;
  seasonNumber: number;
  squadIds: ReadonlySet<string>;
  moods?: Readonly<Record<string, 'warm' | 'edgy'>>;
}): StoryExPlayer[] {
  const { match, dynasty, seasonNumber, squadIds, moods } = params;
  if (!dynasty?.alumni) return [];
  return (match.playerRatings ?? [])
    .filter((r) => r.teamId !== USER_CLUB_ID && r.minutesPlayed > 0 && dynasty.alumni?.[r.playerId] && !squadIds.has(r.playerId))
    .map((r) => describeExPlayer({ playerId: r.playerId, dynasty, seasonNumber, match, mood: moods?.[r.playerId] }))
    .filter((e): e is StoryExPlayer => e !== undefined)
    .sort((a, b) => exWeight(b) - exWeight(a));
}

/** Old pupils in the squad we meet next */
export function exPlayersInSquad(params: {
  roster: readonly { id: string }[] | undefined;
  dynasty: DynastyCareerState | null | undefined;
  seasonNumber: number;
  squadIds: ReadonlySet<string>;
  moods?: Readonly<Record<string, 'warm' | 'edgy'>>;
}): StoryExPlayer[] {
  const { roster, dynasty, seasonNumber, squadIds, moods } = params;
  if (!dynasty?.alumni) return [];
  return (roster ?? [])
    .filter((p) => dynasty.alumni?.[p.id] && !squadIds.has(p.id))
    .map((p) => describeExPlayer({ playerId: p.id, dynasty, seasonNumber, mood: moods?.[p.id] }))
    .filter((e): e is StoryExPlayer => e !== undefined)
    .sort((a, b) => exWeight(b) - exWeight(a));
}

/* ------------------------------------------------------------------------------------------------- loading */

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const COMPETITIONS: ReadonlySet<unknown> = new Set<unknown>(['league', 'cup', 'ucl']);

const isMeeting = (m: unknown): m is RivalryLastMeeting =>
  isObject(m) && [m.s, m.r, m.gf, m.ga].every(isCount) && COMPETITIONS.has(m.c);

/** A transfer story carries a name only; everything else a match with its score */
const isMoment = (m: unknown): m is RivalryMoment => {
  if (!isObject(m) || !isCount(m.s) || typeof m.k !== 'string' || !(m.k in MOMENT_WEIGHT)) return false;
  if (m.n !== undefined && typeof m.n !== 'string') return false;
  if (m.k === 'hijack' || m.k === 'betrayal') return typeof m.n === 'string' && m.c === undefined;
  return isMeeting(m) && [m.m, m.pf, m.pa, m.i].every((v) => v === undefined || isCount(v));
};

function sanitizeClubRecord(c: RivalryClubRecord): RivalryClubRecord {
  const { last, prev, moments, duels, ko, seq, ...counts } = c;
  const told = Array.isArray(moments) ? moments.filter(isMoment) : [];
  return {
    ...counts,
    ...(isObject(duels) ? { duels: Object.fromEntries(Object.entries(duels).filter(([k, n]) => k in DUEL_HEAT && isCount(n))) } : {}),
    ...(isObject(ko) && isCount(ko.w) && isCount(ko.l) ? { ko } : {}),
    ...(isMeeting(last) ? { last } : {}),
    ...(isMeeting(prev) ? { prev } : {}),
    ...(told.length > 0 ? { moments: told } : {}),
    ...(typeof seq === 'string' && /^[WDLwl]*$/.test(seq) && seq.length === c.p ? { seq } : {}),
  };
}

/** A save from anywhere: whatever does not look like a record of ours is dropped, never thrown at */
export function sanitizeRivalryState(raw: unknown): DynastyRivalryState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { cursor, clubs, since } = raw as Partial<DynastyRivalryState>;
  if (!cursor || !isCount(cursor.s) || !isCount(cursor.league) || !isCount(cursor.cup) || !isCount(cursor.ucl)) return undefined;
  if (!isObject(clubs)) return undefined;
  const kept = Object.entries(clubs)
    .filter(([, c]) => isObject(c) && [c.p, c.w, c.d, c.l, c.gf, c.ga, c.heat].every(isCount) && typeof c.streak === 'number')
    .map(([id, c]) => [id, sanitizeClubRecord(c)] as const);
  return { cursor, clubs: Object.fromEntries(kept), ...(since === 2 || since === 3 ? { since } : {}) };
}

/** The same for the old pupils: a record without a season or a way out is dropped */
export function sanitizeAlumni(raw: unknown): Record<string, AlumniRecord> | undefined {
  if (!isObject(raw)) return undefined;
  return Object.fromEntries(
    Object.entries(raw as Record<string, AlumniRecord>)
      .filter(([, rec]) => isObject(rec) && isCount(rec.s) && isCount(rec.r) && typeof rec.via === 'string' && isCount(rec.ovr))
      .map(([id, rec]) => {
        const { vs, feeM, to, ...rest } = rec;
        const kept = isObject(vs) && [vs.p, vs.g, vs.a].every(isCount) ? vs : undefined;
        const last = kept?.last;
        const lastOk = isMeeting(last) && [last.g, last.a, last.rt].every(isCount);
        return [
          id,
          {
            ...rest,
            ...(isCount(feeM) ? { feeM } : {}),
            ...(typeof to === 'string' ? { to } : {}),
            ...(kept ? { vs: { p: kept.p, g: kept.g, a: kept.a, ...(lastOk ? { last } : {}) } } : {}),
          },
        ];
      }),
  );
}

/** Which lines were printed: text of our own bank codes only */
export function sanitizeNewsDeck(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string' && /^[0-9a-z]*$/.test(e[1]),
    ),
  );
}
