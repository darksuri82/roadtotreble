/**
 * v12.55 live-resolved match: the 2D match's own outcome becomes the match record.
 *
 * In a live-resolved half nothing about the goals is scheduled - the 2D match plays the half and its
 * goals / saves / chances are whatever really happened on the pitch. These pure helpers write that
 * half back into the result: the result engine's goal / save / chance / VAR records of the half are
 * replaced by the pitch's, the score and the shot counts follow, and the player ratings are re-based
 * on the new score (the result engine's own rating formula, applied to the difference).
 *
 * A half the user skipped part of keeps the result engine's record from the minute he left it on.
 * v12.86 a half joined midway (from the match stream) keeps the record up to the minute it was joined
 * at, and the pitch decides the rest.
 * v12.87 the two halves of extra time are decided on the pitch the same way (periods 3 and 4); the
 * winner of a tie still level after 120' (the shoot-out) is settled from the pitch's score.
 */
import type {
  LiveHalftimeHintContext,
  LiveHalftimeState,
  LivePeriodMetrics,
  LivePitchTrace,
  MatchEvent,
  MatchPlayerRating,
  MatchResult,
  TacticId,
} from '../types/league';
import { mergeLivePitchTrace } from './liveTacticTrace';
import { restampExtraTimeHalftimeLine, restampScoreLines, sortRecordEvents } from './matchScoreLines';
import { buildHalftimeTacticalHint } from './tacticEngine';
import { resolveTwoLegLeader } from './twoLegTieRules';
import { isLiveResolvedEventType } from './pitchLiveResolve';

/**
 * The stretch of play a live-resolved half covers: 1 = 0'-45', 2 = 46'-90', and v12.87 the halves of
 * extra time, 3 = 91'-105', 4 = 106'-120' (their records carry half 2, so they are told apart by minute).
 */
export type LivePeriod = 1 | 2 | 3 | 4;

/** What one live-resolved half (or the part of it that was watched) produced on the pitch. */
export interface LiveHalfOutcome {
  half: LivePeriod;
  /** Last match minute the pitch decided (the half's end, or where the user skipped from). */
  upToMinute: number;
  /**
   * v12.86 the minute a half joined midway was joined at: the record's goal / save / chance / VAR /
   * booking records up to it stand (the stream showed them), the pitch decided the minutes after it.
   * Absent for a half watched from its kick-off.
   */
  fromMinute?: number;
  /** The half's live goal / save / chance records. */
  events: MatchEvent[];
  /**
   * The pitch's shot counts. Half 1: the first half's; half 2: the match's so far (the second half
   * starts from the first half's). v12.86 a half joined midway starts from the record's share of the
   * minutes before the join, so these include it. v12.87 an extra-time half: the match's so far (it
   * starts from the counts at its kick-off, `etBaseMetrics`).
   */
  metrics: {
    homeShots: number;
    awayShots: number;
    homeShotsOnTarget: number;
    awayShotsOnTarget: number;
    homeXg: number;
    awayXg: number;
    homePossession: number;
  };
  /** v12.82.0 my side's per-player counts of the half on the pitch (absent when it was skipped) */
  trace?: LivePitchTrace | null;
}

/** The minute each period's clock starts from and the minute it ends at (added time keeps the minute). */
export const LIVE_PERIOD_START_MINUTE: Readonly<Record<LivePeriod, number>> = { 1: 0, 2: 45, 3: 90, 4: 105 };
export const LIVE_PERIOD_END_MINUTE: Readonly<Record<LivePeriod, number>> = { 1: 45, 2: 90, 3: 105, 4: 120 };

/** Whether a record belongs to the period (normal-time halves by their half, extra time by minute). */
export function isInLivePeriod(ev: Pick<MatchEvent, 'half' | 'minute'>, period: LivePeriod): boolean {
  if (period === 3) return ev.minute > 90 && ev.minute <= 105;
  if (period === 4) return ev.minute > 105;
  const half = ev.half === 1 || ev.half === 2 ? ev.half : ev.minute <= 45 ? 1 : 2;
  return half === period && ev.minute <= 90;
}

/**
 * The half's record: the result engine's events with the half's goal / save / chance / VAR records up
 * to `upToMinute` taken out and the pitch's put in (in minute order; everything else is kept as it was).
 * v12.86 in a half joined midway the records up to `fromMinute` are kept.
 */
export function mergeLiveHalfEvents(engineEvents: MatchEvent[], outcome: LiveHalfOutcome): MatchEvent[] {
  const from = outcome.fromMinute ?? -Infinity;
  const decided = (minute: number) => minute > from && minute <= outcome.upToMinute;
  const kept = engineEvents.filter(
    (ev) => !(isLiveResolvedEventType(ev.type) && isInLivePeriod(ev, outcome.half) && decided(ev.minute)),
  );
  const live = outcome.events.filter((ev) => decided(ev.minute));
  // stable by minute: the half's earlier records keep their order, and a goal in added time is listed
  // before the half's closing line (v12.83)
  return sortRecordEvents([...kept, ...live]);
}

/** Goals on the record by side (an own goal counts for the side it was scored for, as in the engine). */
export function countRecordGoals(
  events: MatchEvent[],
  homeTeamId: string,
  awayTeamId: string,
  maxMinute = Infinity,
): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const ev of events) {
    if (ev.type !== 'goal' || ev.minute > maxMinute) continue;
    if (ev.teamId === homeTeamId) home += 1;
    else if (ev.teamId === awayTeamId) away += 1;
  }
  return { home, away };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * The half's shot counts: the pitch's for the watched part, the result engine's for the part that was
 * skipped (its share of the half by minutes).
 */
function blendHalfMetric(live: number, engineHalf: number, outcome: LiveHalfOutcome): number {
  const start = LIVE_PERIOD_START_MINUTE[outcome.half];
  const end = LIVE_PERIOD_END_MINUTE[outcome.half];
  const skippedShare = Math.max(0, Math.min(1, (end - outcome.upToMinute) / Math.max(1, end - start)));
  return live + engineHalf * skippedShare;
}

/**
 * The coach's half-time read of this record, from the side the state is seen from (`isUserHome`).
 * v12.91 in a second leg the advice follows the tie, not the night: 1-0 up after losing the first leg 0-3
 * still needs goals. The zones were read for one side: the other friend's view gets them turned round.
 */
export function readHalftimeHint(
  halftime: LiveHalftimeState,
): ReturnType<typeof buildHalftimeTacticalHint> | null {
  const home = halftime.isUserHome;
  if (
    !halftime.homeTactic ||
    !halftime.awayTactic ||
    !halftime.homeFormation ||
    !halftime.awayFormation ||
    !halftime.userTacticAtKickoff
  ) {
    return null;
  }
  const { aggHomeBeforeMatch, aggAwayBeforeMatch } = halftime;
  const secondLeg = aggHomeBeforeMatch !== undefined && aggAwayBeforeMatch !== undefined;
  const leader = secondLeg
    ? resolveTwoLegLeader({
        aggHomeBefore: aggHomeBeforeMatch,
        aggAwayBefore: aggAwayBeforeMatch,
        homeGoals: halftime.homeGoals,
        awayGoals: halftime.awayGoals,
        awayGoalsRule: halftime.awayGoalsRule,
      })
    : null;
  const read: LiveHalftimeHintContext = halftime.tacticalHintContext ?? {};
  const { zonesFor, ...context } = read;
  const turned = zonesFor !== undefined && zonesFor !== (home ? 'home' : 'away');
  return buildHalftimeTacticalHint({
    userTactic: halftime.userTacticAtKickoff,
    oppTactic: home ? halftime.awayTactic : halftime.homeTactic,
    userFormation: halftime.userFormationAtKickoff,
    oppFormation: home ? halftime.awayFormation : halftime.homeFormation,
    userGoals: home ? halftime.homeGoals : halftime.awayGoals,
    oppGoals: home ? halftime.awayGoals : halftime.homeGoals,
    userXg: home ? halftime.homeXg : halftime.awayXg,
    oppXg: home ? halftime.awayXg : halftime.homeXg,
    userShots: home ? halftime.homeShots : halftime.awayShots,
    oppShots: home ? halftime.awayShots : halftime.homeShots,
    userPossession: home ? halftime.homePossession : 100 - halftime.homePossession,
    ...(secondLeg
      ? {
          firstLeg: {
            userGoals: home ? aggHomeBeforeMatch : aggAwayBeforeMatch,
            oppGoals: home ? aggAwayBeforeMatch : aggHomeBeforeMatch,
            awayGoalEdge: leader === null ? 0 : (leader === 'home') === home ? 1 : -1,
          },
        }
      : {}),
    ...context,
    ...(turned
      ? { weakestZoneLabel: context.strongestZoneLabel, strongestZoneLabel: context.weakestZoneLabel }
      : {}),
  });
}

/** v12.55 the first half as the pitch played it, written into the half-time state. */
export function applyLiveFirstHalf(halftime: LiveHalftimeState, outcome: LiveHalfOutcome): LiveHalftimeState {
  if (outcome.half !== 1) return halftime;
  // v12.83 the half-time line reads the pitch's score, not the one the result engine wrote
  const events = restampScoreLines(
    mergeLiveHalfEvents(halftime.firstHalfEvents, outcome),
    halftime.homeTeamId,
    halftime.awayTeamId,
  );
  const goals = countRecordGoals(events, halftime.homeTeamId, halftime.awayTeamId);
  const m = outcome.metrics;
  const homeShots = Math.round(blendHalfMetric(m.homeShots, halftime.homeShots, outcome));
  const awayShots = Math.round(blendHalfMetric(m.awayShots, halftime.awayShots, outcome));
  const homeXg = round2(blendHalfMetric(m.homeXg, halftime.homeXg, outcome));
  const awayXg = round2(blendHalfMetric(m.awayXg, halftime.awayXg, outcome));
  const played: LiveHalftimeState = {
    ...halftime,
    firstHalfEvents: events,
    homeGoals: goals.home,
    awayGoals: goals.away,
    homeShots: Math.max(homeShots, goals.home),
    awayShots: Math.max(awayShots, goals.away),
    homeShotsOnTarget: Math.max(
      goals.home,
      Math.min(homeShots, Math.round(blendHalfMetric(m.homeShotsOnTarget, halftime.homeShotsOnTarget, outcome))),
    ),
    awayShotsOnTarget: Math.max(
      goals.away,
      Math.min(awayShots, Math.round(blendHalfMetric(m.awayShotsOnTarget, halftime.awayShotsOnTarget, outcome))),
    ),
    homeXg,
    awayXg,
    homePossession: Math.round(m.homePossession),
  };
  // v12.84.0 the half-time read (and its pick) speaks of the half the pitch played, not the planned one
  const hint = readHalftimeHint(played);
  if (!hint) return played;
  return {
    ...played,
    tacticalHint: hint.hint,
    recommendedTactic: hint.recommendedTactic,
    recommendedFormation: hint.recommendedFormation,
  };
}

const teamResultMod = (gf: number, ga: number): number => (gf > ga ? 0.45 : gf < ga ? -0.4 : 0.05);

function defensiveMod(r: MatchPlayerRating, gf: number, ga: number): number {
  const back = r.position === 'GK' || r.position === 'DF';
  if (ga === 0 && r.minutesPlayed >= 30 && back) return 0.55;
  if (ga === 0 && r.minutesPlayed >= 30 && r.position === 'MF') return 0.14;
  if (ga === 1 && gf > ga && r.minutesPlayed >= 30 && back) return 0.16;
  if (ga >= 3 && back) return -0.45;
  return 0;
}

/** v12.56 what a booking / a sending-off costs a man's match rating (the result engine's own terms). */
export const LIVE_YELLOW_RATING_MOD = -0.25;
export const LIVE_RED_RATING_MOD = -1.1;

function goalContribution(events: MatchEvent[]): {
  goals: Map<string, number>;
  assists: Map<string, number>;
  ownGoals: Map<string, number>;
  cards: Map<string, number>;
} {
  const goals = new Map<string, number>();
  const assists = new Map<string, number>();
  const ownGoals = new Map<string, number>();
  const cards = new Map<string, number>();
  for (const ev of events) {
    if ((ev.type === 'yellow' || ev.type === 'red') && ev.scorerId) {
      const d = ev.type === 'red' ? LIVE_RED_RATING_MOD : LIVE_YELLOW_RATING_MOD;
      cards.set(ev.scorerId, (cards.get(ev.scorerId) ?? 0) + d);
      continue;
    }
    if (ev.type !== 'goal') continue;
    if (ev.scorerId) goals.set(`${ev.teamId}:${ev.scorerId}`, (goals.get(`${ev.teamId}:${ev.scorerId}`) ?? 0) + 1);
    if (ev.assistId) assists.set(`${ev.teamId}:${ev.assistId}`, (assists.get(`${ev.teamId}:${ev.assistId}`) ?? 0) + 1);
    if (ev.ownGoalPlayerId) ownGoals.set(ev.ownGoalPlayerId, (ownGoals.get(ev.ownGoalPlayerId) ?? 0) + 1);
  }
  return { goals, assists, ownGoals, cards };
}

/**
 * v12.55 the player ratings re-based on the record as it now stands: the same terms the result engine
 * rates a match with (goals 1.15, assists 0.72, the result, a clean sheet, an own goal), applied to
 * what changed - everything else in a man's rating (his form, his minutes) is kept.
 * v12.56 the bookings / sending-offs the pitch gave (or took back) are rated the same way.
 */
export function rebaseLiveRatings(params: {
  ratings: MatchPlayerRating[];
  oldEvents: MatchEvent[];
  newEvents: MatchEvent[];
  homeTeamId: string;
  awayTeamId: string;
  oldScore: { home: number; away: number };
  newScore: { home: number; away: number };
  oldXg: { home: number; away: number };
  newXg: { home: number; away: number };
  /** v14.2 what the rows already hold is what counts as given, not what `oldEvents` name (extra time) */
  creditsFromRows?: boolean;
}): { playerRatings: MatchPlayerRating[]; momPlayerId: string; momPlayerName: string; momRating: number } {
  const before = goalContribution(params.oldEvents);
  const after = goalContribution(params.newEvents);
  const rated = params.ratings.map((r) => {
    const isHome = r.teamId === params.homeTeamId;
    const gf0 = isHome ? params.oldScore.home : params.oldScore.away;
    const ga0 = isHome ? params.oldScore.away : params.oldScore.home;
    const gf1 = isHome ? params.newScore.home : params.newScore.away;
    const ga1 = isHome ? params.newScore.away : params.newScore.home;
    const key = `${r.teamId}:${r.playerId}`;
    const g0 = params.creditsFromRows ? r.goals : (before.goals.get(key) ?? 0);
    const a0 = params.creditsFromRows ? r.assists : (before.assists.get(key) ?? 0);
    const g1 = after.goals.get(key) ?? 0;
    const a1 = after.assists.get(key) ?? 0;
    const og0 = before.ownGoals.get(r.playerId) ?? 0;
    const og1 = after.ownGoals.get(r.playerId) ?? 0;
    const joker = (g: number, a: number) => (r.isSub && g + a > 0 ? 0.25 : 0);
    const delta =
      (g1 - g0) * 1.15 +
      (a1 - a0) * 0.72 +
      (teamResultMod(gf1, ga1) - teamResultMod(gf0, ga0)) +
      (defensiveMod(r, gf1, ga1) - defensiveMod(r, gf0, ga0)) +
      (joker(g1, a1) - joker(g0, a0)) -
      (og1 - og0) * 0.5 +
      ((after.cards.get(r.playerId) ?? 0) - (before.cards.get(r.playerId) ?? 0));
    const teamXg0 = isHome ? params.oldXg.home : params.oldXg.away;
    const teamXg1 = isHome ? params.newXg.home : params.newXg.away;
    const xg = r.position === 'GK' ? 0 : round2(r.xg * (teamXg0 > 0.01 ? teamXg1 / teamXg0 : 1));
    return {
      ...r,
      rating: Math.round(Math.max(4.2, Math.min(10, r.rating + delta)) * 10) / 10,
      goals: g1,
      assists: a1,
      xg,
    };
  });
  let mom = rated[0];
  for (const r of rated) {
    if (!mom || r.rating > mom.rating || (r.rating === mom.rating && r.goals + r.assists > mom.goals + mom.assists)) {
      mom = r;
    }
  }
  return {
    playerRatings: rated,
    momPlayerId: mom?.playerId ?? '',
    momPlayerName: mom?.playerName ?? '',
    momRating: mom?.rating ?? 7.0,
  };
}

/** The first half's counts the second half started from (the half-time state, when it is at hand). */
export interface LiveFirstHalfCounts {
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
}

/**
 * v12.55 the second half as the pitch played it, written into the 90-minute result (whose first half
 * already is the pitch's). Any extra time the result carried is dropped: it is decided from this score.
 * `firstHalf` is what the second half started from; without it the result engine's counts are taken
 * as half and half.
 */
export function applyLiveSecondHalf(
  result: MatchResult,
  outcome: LiveHalfOutcome,
  firstHalf?: LiveFirstHalfCounts,
): MatchResult {
  if (outcome.half !== 2) return result;
  const base90 = result.events.filter((ev) => ev.minute <= 90);
  // v12.83 the half-time and full-time lines read the record's goals (the scoreboard's)
  const events = restampScoreLines(mergeLiveHalfEvents(base90, outcome), result.homeTeamId, result.awayTeamId);
  const oldScore = countRecordGoals(base90, result.homeTeamId, result.awayTeamId);
  const newScore = countRecordGoals(events, result.homeTeamId, result.awayTeamId);
  const ht: LiveFirstHalfCounts = firstHalf ?? {
    homeShots: result.homeShots / 2,
    awayShots: result.awayShots / 2,
    homeShotsOnTarget: result.homeShotsOnTarget / 2,
    awayShotsOnTarget: result.awayShotsOnTarget / 2,
    homeXg: result.homeXg / 2,
    awayXg: result.awayXg / 2,
  };
  const m = outcome.metrics;
  // half 2's live counts are the match's so far: the skipped share of the engine's second half goes on top
  const skippedShare = Math.max(0, Math.min(1, (90 - outcome.upToMinute) / 45));
  const skipped = (v90: number, vHt: number) => Math.max(0, v90 - vHt) * skippedShare;
  const homeShots = Math.round(m.homeShots + skipped(result.homeShots, ht.homeShots));
  const awayShots = Math.round(m.awayShots + skipped(result.awayShots, ht.awayShots));
  const homeXg = round2(m.homeXg + skipped(result.homeXg, ht.homeXg));
  const awayXg = round2(m.awayXg + skipped(result.awayXg, ht.awayXg));
  const homeSot = Math.round(m.homeShotsOnTarget + skipped(result.homeShotsOnTarget, ht.homeShotsOnTarget));
  const awaySot = Math.round(m.awayShotsOnTarget + skipped(result.awayShotsOnTarget, ht.awayShotsOnTarget));
  const rebased = rebaseLiveRatings({
    ratings: result.playerRatings,
    oldEvents: base90,
    newEvents: events,
    homeTeamId: result.homeTeamId,
    awayTeamId: result.awayTeamId,
    oldScore,
    newScore,
    oldXg: { home: result.homeXg, away: result.awayXg },
    newXg: { home: homeXg, away: awayXg },
  });
  const ht1 = countRecordGoals(events, result.homeTeamId, result.awayTeamId, 45);
  return {
    ...result,
    events,
    homeGoals: newScore.home,
    awayGoals: newScore.away,
    homeGoals90: newScore.home,
    awayGoals90: newScore.away,
    halftimeHomeGoals: ht1.home,
    halftimeAwayGoals: ht1.away,
    extraTime: undefined,
    homeShots: Math.max(homeShots, newScore.home),
    awayShots: Math.max(awayShots, newScore.away),
    homeShotsOnTarget: Math.max(newScore.home, Math.min(homeShots, homeSot)),
    awayShotsOnTarget: Math.max(newScore.away, Math.min(awayShots, awaySot)),
    homeXg,
    awayXg,
    homePossession: Math.round(m.homePossession),
    ...rebased,
  };
}

/** The rating rows as they stood in `before`; a man who only came on since keeps his own. */
function rowsAsBefore(rows: MatchPlayerRating[], before: MatchPlayerRating[]): MatchPlayerRating[] {
  const known = new Map(before.map((r) => [`${r.teamId}:${r.playerId}`, r]));
  return rows.map((r) => {
    const b = known.get(`${r.teamId}:${r.playerId}`);
    return b ? { ...r, rating: b.rating, goals: b.goals, assists: b.assists } : r;
  });
}

/**
 * v12.87 an extra-time half as the pitch played it, written into the result it was played against
 * (period 3 into the extra-time first-half result, period 4 into the full extra-time result). The goals
 * of the period up to `upToMinute` are the pitch's, the score and the extra-time goals follow, the 105'
 * line reads the new score and the ratings are re-based. `base` is the match's counts at the period's
 * kick-off (the pitch started from them). Period 4 leaves the winner as it was: the caller settles it
 * from the new score (`settleExtraTimeAfterPlay`), because a shoot-out needs the men on the pitch.
 * v14.2 extra time adds goals, assists and cards to a rating, never the result or a clean sheet, so none
 * of that is taken off or given here. `before` is the match as it stood at the period's kick-off: the
 * second half's result has all of extra time on its rows once more, so the ratings start from there.
 */
export function applyLiveExtraTimeHalf(
  result: MatchResult,
  outcome: LiveHalfOutcome,
  base: LivePeriodMetrics,
  before: MatchResult = result,
): MatchResult {
  if (outcome.half !== 3 && outcome.half !== 4) return result;
  const events = restampExtraTimeHalftimeLine(
    restampScoreLines(mergeLiveHalfEvents(result.events, outcome), result.homeTeamId, result.awayTeamId),
    result.homeTeamId,
    result.awayTeamId,
  );
  const newScore = countRecordGoals(events, result.homeTeamId, result.awayTeamId);
  const goals90 = countRecordGoals(events, result.homeTeamId, result.awayTeamId, 90);
  const m = outcome.metrics;
  const start = LIVE_PERIOD_START_MINUTE[outcome.half];
  const end = LIVE_PERIOD_END_MINUTE[outcome.half];
  // the pitch's counts are the match's so far; a skipped share of the period is the engine's
  const skippedShare = Math.max(0, Math.min(1, (end - outcome.upToMinute) / Math.max(1, end - start)));
  const skipped = (vEnd: number, vStart: number) => Math.max(0, vEnd - vStart) * skippedShare;
  const homeShots = Math.round(m.homeShots + skipped(result.homeShots, base.homeShots));
  const awayShots = Math.round(m.awayShots + skipped(result.awayShots, base.awayShots));
  const homeSot = Math.round(m.homeShotsOnTarget + skipped(result.homeShotsOnTarget, base.homeShotsOnTarget));
  const awaySot = Math.round(m.awayShotsOnTarget + skipped(result.awayShotsOnTarget, base.awayShotsOnTarget));
  const homeXg = round2(m.homeXg + skipped(result.homeXg, base.homeXg));
  const awayXg = round2(m.awayXg + skipped(result.awayXg, base.awayXg));
  const rebased = rebaseLiveRatings({
    ratings: rowsAsBefore(result.playerRatings, before.playerRatings),
    creditsFromRows: true,
    oldEvents: before.events.filter((ev) => ev.minute <= start),
    newEvents: events,
    homeTeamId: result.homeTeamId,
    awayTeamId: result.awayTeamId,
    oldScore: newScore,
    newScore,
    oldXg: { home: result.homeXg, away: result.awayXg },
    newXg: { home: homeXg, away: awayXg },
  });
  return {
    ...result,
    events,
    homeGoals: newScore.home,
    awayGoals: newScore.away,
    homeShots: Math.max(homeShots, newScore.home),
    awayShots: Math.max(awayShots, newScore.away),
    homeShotsOnTarget: Math.max(newScore.home, Math.min(homeShots, homeSot)),
    awayShotsOnTarget: Math.max(newScore.away, Math.min(awayShots, awaySot)),
    homeXg,
    awayXg,
    homePossession: Math.round(m.homePossession),
    extraTime: {
      ...(result.extraTime ?? { winnerTeamId: result.homeTeamId }),
      homeEtGoals: Math.max(0, newScore.home - goals90.home),
      awayEtGoals: Math.max(0, newScore.away - goals90.away),
      etEvents: events.filter((ev) => ev.minute > 90),
      winnerTeamId: result.extraTime?.winnerTeamId ?? result.homeTeamId,
    },
    ...rebased,
  };
}

/** v12.87 the counts a result holds, as an extra-time half's starting point. */
export function livePeriodMetricsOf(result: MatchResult): LivePeriodMetrics {
  return {
    homeShots: result.homeShots,
    awayShots: result.awayShots,
    homeShotsOnTarget: result.homeShotsOnTarget,
    awayShotsOnTarget: result.awayShotsOnTarget,
    homeXg: result.homeXg,
    awayXg: result.awayXg,
    homePossession: result.homePossession,
  };
}

/**
 * v12.86 a live-decided half written into the half-time state, as the solo match does it (the dream
 * match uses it too). The state comes back as it was when the half does not apply to it.
 * v12.87 the extra-time halves too: period 3 also becomes the extra-time first-half result the second
 * half is played from, and period 4 is settled by `settle` (the winner / the shoot-out from the new score).
 */
export function applyLiveHalfToHalftime(
  halftime: LiveHalftimeState,
  outcome: LiveHalfOutcome,
  settle?: (result: MatchResult) => MatchResult,
): LiveHalftimeState {
  const next = applyPeriodToHalftime(halftime, outcome, settle);
  if (next === halftime) return halftime;
  // v12.82.0 what the men did on the pitch, for the post-match line; v15.7 kept in every mode that plays on it
  const tactic = halftime.isUserHome
    ? (halftime.fullMatchResult?.homeTactic ?? halftime.homeTactic)
    : (halftime.fullMatchResult?.awayTactic ?? halftime.awayTactic);
  const liveTrace = mergeLivePitchTrace(tacticTraceFrom(halftime.liveTrace, outcome, tactic), outcome.trace);
  const livePlayedTo = { half: outcome.half, minute: outcome.upToMinute };
  if (!liveTrace) return { ...next, livePlayedTo };
  // v15.7 a first half left early ([하프타임으로]) has no count: the line must not read as the whole match
  const firstCounted = outcome.half !== 1 && outcome.trace?.marks && !halftime.liveTrace?.marks ? outcome.half : undefined;
  const marksSince = firstCounted ?? liveTrace.marksSince;
  return { ...next, livePlayedTo, liveTrace: { ...liveTrace, marksTactic: tactic, ...(marksSince ? { marksSince } : {}) } };
}

/** v15.7 a tactic switched at the break is counted from there: what was done under the old one is not its work. */
function tacticTraceFrom(trace: LivePitchTrace | null | undefined, outcome: LiveHalfOutcome, tactic: TacticId): LivePitchTrace | null {
  if (!trace) return null;
  if (outcome.half === 1 || !trace.marksTactic || trace.marksTactic === tactic) return trace;
  return { ...trace, marks: undefined, oppMarks: undefined, marksSince: outcome.half };
}

function applyPeriodToHalftime(
  halftime: LiveHalftimeState,
  outcome: LiveHalfOutcome,
  settle?: (result: MatchResult) => MatchResult,
): LiveHalftimeState {
  if (outcome.half === 1) return halftime.phase === 'first_half' ? applyLiveFirstHalf(halftime, outcome) : halftime;
  if (!halftime.fullMatchResult) return halftime;
  if (outcome.half === 2) {
    if (halftime.phase !== 'second_half') return halftime;
    return { ...halftime, fullMatchResult: applyLiveSecondHalf(halftime.fullMatchResult, outcome, halftime) };
  }
  if (outcome.half === 3) {
    const base = halftime.etBaseMetrics?.at90;
    if (halftime.phase !== 'extra_time' || !base) return halftime;
    const et1 = applyLiveExtraTimeHalf(halftime.fullMatchResult, outcome, base);
    return { ...halftime, fullMatchResult: et1, etFirstHalfResult: et1 };
  }
  const base = halftime.etBaseMetrics?.at105;
  if (halftime.phase !== 'extra_time_2' || !base) return halftime;
  const merged = applyLiveExtraTimeHalf(
    halftime.fullMatchResult,
    outcome,
    base,
    halftime.etFirstHalfResult ?? undefined,
  );
  return { ...halftime, fullMatchResult: settle ? settle(merged) : merged };
}
