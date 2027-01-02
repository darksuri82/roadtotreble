import { getClubManager } from '../../data/aiManagers';
import { TOURNEY_THEME_BY_ID } from '../../data/tournamentThemes';
import { buildAiPlayerTacticsConfig } from '../../engine/aiPlayerTacticsEngine';
import type { AiPlayerTacticsPlan } from '../../engine/aiPlayerTacticsEngine';
import { getPlayerAttributes, getPrimarySubPosition } from '../../engine/attributeEngine';
import { applySlotSynergiesToStarters, calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import {
  optimizeBestLineup,
  optimizeCurrentStartersForFormation,
  remapStartersForFormation,
} from '../../engine/lineupOptimizer';
import {
  applyLiveHalfToHalftime,
  LIVE_PERIOD_END_MINUTE,
  livePeriodMetricsOf,
} from '../../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../../engine/liveResolveMerge';
import { adaptLiveRoleFamiliarity, resolveManagerCommandProfile } from '../../engine/managerCommandEngine';
import {
  resimulateRemainingExtraTime,
  resimulateRemainingFirstHalf,
  resimulateRemainingSecondHalf,
  settleExtraTimeAfterPlay,
  simulateExtraTimeAndPenalties,
  simulateExtraTimeFirstHalf,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../../engine/matchEngine';
import type { UserMatchContext } from '../../engine/matchEngine';
import { reconcileMatchCreditRatings } from '../../engine/matchEventList';
import { substitutionLine } from '../../engine/matchLineBank';
import { sortRecordEvents } from '../../engine/matchScoreLines';
import { createMatchRng } from '../../engine/matchSeed';
import {
  ERA_CORRECTION,
  getUserTie,
  HISTORICAL_CORRECTION,
  resolveTourneyTeam,
  TOURNEY_STAGE_LABEL,
  userMatchSeed,
} from '../../engine/mixedTournamentEngine';
import {
  appendTacticSegment,
  appendTouchlineSegment,
  captureLineupStaminaSnapshot,
  MAX_MATCH_SUBS,
} from '../../engine/staminaEngine';
import { buildAiTeamStyleTweaks, resolveTeamStyleStaminaMultFor } from '../../engine/teamStyleEngine';
import type {
  AiManagerProfile,
  ChemistryResult,
  FormationId,
  ManagerRouletteState,
  UserClubProfile,
} from '../../types/game';
import type {
  AiHalftimeAdjustment,
  Club,
  Fixture,
  LiveHalftimeState,
  LiveSubRecord,
  LiveTouchlineDirectives,
  MatchEvent,
  MatchResult,
  TacticId,
} from '../../types/league';
import type { TourneyLiveSave, TourneyRun, TourneyStage, TourneyTeam } from '../../types/mixedTournament';
import type { Player } from '../../types/player';
import { formatPlayerRecordName } from '../../types/player';
import type {
  PlayerRoleId,
  PlayerTacticsConfig,
  RoleFamiliarityMap,
  TeamStyleTweaks,
} from '../../types/tactics';
import type { SlotRef } from '../common/PitchBoard';

/**
 * v14.0 the user's own tournament match without React: every step takes the saved state of the match and
 * hands back the next one. All of its randomness comes from the match's seed, one stream per stage, so a
 * reload, a retry of the same click or a headless run can never roll a stage twice.
 */

// ── The tie ─────────────────────────────────────────────────────────────────

/** Marks the opponent's copy of a player who is in my squad too (the same man would share one id). */
export const MIRROR_MARK = '~opp';

export interface Lineup {
  formation: FormationId;
  starters: Player[];
  bench: Player[];
}

/** A line-up with what its men were told: the squad before the match, the saved match while it runs. */
type OrderedLineup = Lineup & { playerTactics?: PlayerTacticsConfig | null };

export interface KnockoutTie {
  stage: TourneyStage;
  /** '세기의 혼합전 8강'; only the real final says 결승 */
  label: string;
  /** fixture id, pitch seed and the root of every stage's stream */
  seed: string;
  /** the club carries its manager, and nobody shares an id with my squad */
  opponent: TourneyTeam;
  manager: AiManagerProfile;
  /** 1 for the strongest of the fifteen opponents of this draw */
  opponentRank: number;
  /** the last four and the final, as the tactics room's badge reads them */
  bigMatch: boolean;
  userClub: UserClubProfile;
  myManager: ManagerRouletteState;
  /** v14.1 set in the tactics room, and no longer changed once the match is on */
  teamStyle: TeamStyleTweaks | null;
  roleFamiliarity: RoleFamiliarityMap | null;
}

const preparedOpponents = new WeakMap<TourneyTeam, { shared: string; team: TourneyTeam }>();

/** The opponent as this match needs him. The same object again while nothing about it changes. */
export function prepareOpponent(opponent: TourneyTeam, mine: readonly Player[]): TourneyTeam {
  const myIds = new Set(mine.map((p) => p.id));
  const shared = [...opponent.starters, ...opponent.bench]
    .flatMap((p) => (myIds.has(p.id) ? [p.id] : []))
    .join(',');
  const last = preparedOpponents.get(opponent);
  if (last?.shared === shared) return last.team;
  // the attributes are read by id, so the copy carries his own
  const separate = (p: Player): Player =>
    myIds.has(p.id) ? { ...p, id: `${p.id}${MIRROR_MARK}`, attrs: getPlayerAttributes(p) } : p;
  const team: TourneyTeam = {
    ...opponent,
    club: { ...opponent.club, manager: getClubManager(opponent.club) },
    starters: opponent.starters.slice(0, 11).map(separate),
    bench: opponent.bench.map(separate),
  };
  preparedOpponents.set(opponent, { shared, team });
  return team;
}

/** Where the opponent stands among the fifteen by seeding strength (ties by id, as the draw settles them). */
export function opponentStrengthRank(run: Pick<TourneyRun, 'slots'>, opponentId: string): number {
  const field = run.slots
    .flatMap((id) => (id === USER_CLUB_ID ? [] : (resolveTourneyTeam(id) ?? [])))
    .sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));
  return field.findIndex((t) => t.id === opponentId) + 1;
}

/** `null` once the run is over. */
export function buildKnockoutTie(run: TourneyRun): KnockoutTie | null {
  const tie = getUserTie(run);
  if (!tie) return null;
  const opponent = prepareOpponent(tie.opponent, [...run.squad.starters, ...run.squad.bench]);
  return {
    stage: tie.stage,
    label: `${TOURNEY_THEME_BY_ID[run.setup.themeId].name} ${TOURNEY_STAGE_LABEL[tie.stage]}`,
    seed: userMatchSeed(run, tie.stage),
    opponent,
    manager: getClubManager(opponent.club),
    opponentRank: opponentStrengthRank(run, tie.opponent.id),
    bigMatch: tie.stage === 'sf' || tie.stage === 'final',
    userClub: run.squad.userClub,
    myManager: run.squad.manager,
    teamStyle: run.squad.teamStyle ?? null,
    roleFamiliarity: run.squad.roleFamiliarity ?? null,
  };
}

// ── My side ─────────────────────────────────────────────────────────────────

interface UserSide {
  club: Club;
  chemistry: ChemistryResult;
  context: UserMatchContext;
}

type ContextExtras = Omit<Partial<UserMatchContext>, 'userClubId' | 'starters' | 'bench' | 'formation' | 'tactic'>;

function userChemistry(tie: KnockoutTie, line: Lineup, tactic: TacticId): ChemistryResult {
  return calculateChemistry(line.formation, line.starters, tactic, tie.myManager.traitId, undefined, {
    userClubName: tie.userClub.name,
  });
}

export function buildUserSide(
  tie: KnockoutTie,
  line: OrderedLineup,
  tactic: TacticId,
  extras: ContextExtras = {},
): UserSide {
  const { userClub, myManager } = tie;
  const chemistry = userChemistry(tie, line, tactic);
  const ratings = calculateTeamRatings(
    line.formation,
    line.starters,
    chemistry.total,
    myManager.traitId,
    chemistry.slotSynergies,
    tactic,
  );
  const s = line.starters;
  return {
    chemistry,
    club: {
      id: USER_CLUB_ID,
      name: userClub.name,
      shortName: userClub.shortName,
      primaryColor: userClub.primaryColor,
      secondaryColor: userClub.secondaryColor,
      pattern: userClub.pattern,
      formation: line.formation,
      defaultTactic: tactic,
      att: Math.round(ratings.effectiveAtt),
      mid: Math.round(ratings.effectiveMid),
      def: Math.round(ratings.effectiveDef),
      topScorers: [s[10].name, s[9].name, s[8].name],
      isUser: true,
    },
    context: {
      userClubId: USER_CLUB_ID,
      neutralVenue: true,
      starters: s,
      bench: line.bench,
      formation: line.formation,
      tactic,
      chemistry: chemistry.total,
      ratings,
      slotSynergies: chemistry.slotSynergies,
      managerTraitId: myManager.traitId,
      competition: 'cup',
      opponentRank: tie.opponentRank,
      isBigKnockout: tie.bigMatch,
      halftimeAdjusted: false,
      halftimeSubsMade: 0,
      halftimeSubIds: [],
      liveSubs: [],
      allowAutoSubs: false,
      playerTactics: line.playerTactics ?? null,
      teamStyle: tie.teamStyle,
      roleFamiliarity: tie.roleFamiliarity,
      ...extras,
    },
  };
}

const stream = (tie: KnockoutTie, name: string) => createMatchRng(`${tie.seed}|${name}`);

const fixtureOf = (tie: KnockoutTie): Fixture => ({
  id: tie.seed,
  round: 1,
  homeTeamId: USER_CLUB_ID,
  awayTeamId: tie.opponent.club.id,
  neutralVenue: true,
  played: false,
});

/** Who plays whom, as every engine call takes it. My side is always listed first. */
const sidesOf = (tie: KnockoutTie, side: UserSide) => ({
  homeClub: side.club,
  awayClub: tie.opponent.club,
  homeRoster: side.context.starters,
  awayRoster: tie.opponent.starters,
});

/** The opponent's eleven after the break, his manager's changes included. */
const elevenAfterBreak = (tie: KnockoutTie, change: AiHalftimeAdjustment | null | undefined): Player[] =>
  change?.updatedStarters && change.updatedStarters.length >= 11
    ? change.updatedStarters.slice(0, 11)
    : tie.opponent.starters;

/** `sidesOf` once his manager has changed the shape or the plan at half-time. */
const sidesAfterBreak = (tie: KnockoutTie, side: UserSide, change: AiHalftimeAdjustment | null | undefined) => {
  const sides = sidesOf(tie, side);
  if (!change) return sides;
  return { ...sides, awayClub: { ...sides.awayClub, formation: change.newFormation, defaultTactic: change.newTactic } };
};

/**
 * The same for extra time, with the eleven on the pitch. The rest of the second half is not handed them:
 * there the engine reads this list as his first-half starters.
 */
const sidesInExtraTime = (tie: KnockoutTie, side: UserSide, change: AiHalftimeAdjustment | null | undefined) => ({
  ...sidesAfterBreak(tie, side, change),
  awayRoster: elevenAfterBreak(tie, change),
});

const tagged = (tie: KnockoutTie, result: MatchResult): MatchResult => ({
  ...result,
  neutralVenue: true,
  competition: 'cup',
  competitionLabel: tie.label,
});

/** the phases without a running clock */
const BREAK_MINUTE: Partial<Record<LiveHalftimeState['phase'], number>> = {
  halftime: 45,
  extra_time_break: 90,
  extra_time_ht: 105,
  penalties: 120,
};

const isLevel = (r: MatchResult) => r.homeGoals === r.awayGoals;

const subsAt = (halftime: LiveHalftimeState, test: (minute: number) => boolean) =>
  (halftime.liveSubs ?? []).filter((r) => test(r.minute)).map((r) => r.inPlayerId);

/** My changes at the break of minute `at`, on the record of the half that follows (the engine only logs the second half's). */
function withBreakSubs(tie: KnockoutTie, live: TourneyLiveSave, result: MatchResult, at: 90 | 105): MatchResult {
  const known = new Set(result.events.flatMap((e) => (e.type === 'sub' && e.isUserTeam && e.subInName ? [e.subInName] : [])));
  const subs = (live.halftime.liveSubs ?? [])
    .filter((r) => r.minute === at && !known.has(r.inPlayerName))
    .map(
      (r): MatchEvent => ({
        minute: at + 1,
        half: 2,
        type: 'sub',
        teamId: USER_CLUB_ID,
        teamShortName: tie.userClub.shortName,
        teamColor: tie.userClub.primaryColor,
        isUserTeam: true,
        subOutName: r.outPlayerName,
        subInName: r.inPlayerName,
        description: substitutionLine(`${tie.userClub.shortName}|${at}|${r.inPlayerName}`, r.outPlayerName, r.inPlayerName),
      }),
    );
  if (subs.length === 0) return result;
  const { extraTime } = result;
  return {
    ...result,
    events: sortRecordEvents([...subs, ...result.events]),
    // the second half of extra time is worked out from this list, not from the record
    ...(extraTime ? { extraTime: { ...extraTime, etEvents: sortRecordEvents([...subs, ...extraTime.etEvents]) } } : {}),
  };
}

/**
 * The rating rows as the record has the goals. The second half of extra time needs it: the pitch has written
 * the first half's goals on the rows, and the engine then adds all of extra time to them once more. The
 * first half itself is worked out without touching the rows, and they stay as they were at 90' until the
 * pitch has played it (v14.2: what was only planned never moves a rating).
 */
const withCredits = (result: MatchResult): MatchResult => reconcileMatchCreditRatings(result, () => undefined);

/** What every stage after the break is told about the match so far. */
const playedSoFar = (tie: KnockoutTie, live: TourneyLiveSave): ContextExtras => ({
  halftimeAdjusted: true,
  halftimeSubsMade: live.halftime.halftimeSubsMade,
  halftimeSubIds: subsAt(live.halftime, (m) => m === 45),
  // from the save, not from the broadcast: after a reload it only knows the men on the pitch now
  firstHalfStarters: live.kickoff.starters,
  liveSubs: live.halftime.liveSubs ?? [],
  touchlineDirectives: live.halftime.touchlineDirectives,
  touchlineTimeline: live.halftime.touchlineTimeline,
  staminaSnapshotByPlayerId: live.halftime.staminaSnapshotByPlayerId,
  staminaSnapshotMinute: live.halftime.staminaSnapshotMinute,
  // a role handed out during the match beds in at the manager's own pace, as in the season
  roleFamiliarity: adaptLiveRoleFamiliarity(
    tie.roleFamiliarity ?? undefined,
    live.halftime.interventionLog,
    resolveManagerCommandProfile({ traitId: tie.myManager.traitId }),
  ),
});

const withHalftime = (live: TourneyLiveSave, patch: Partial<LiveHalftimeState>): TourneyLiveSave => ({
  ...live,
  halftime: { ...live.halftime, ...patch },
});

// ── The one-click result ────────────────────────────────────────────────────

/** [경기 스킵]: the whole match at once, extra time and penalties included. Always the same for the same line-up. */
export function playUserTieInstantly(run: TourneyRun): MatchResult {
  const tie = buildKnockoutTie(run);
  if (!tie) throw new Error('the tournament run is over');
  const { squad } = run;
  const side = buildUserSide(tie, squad, squad.defaultTactic, { allowAutoSubs: true });
  const { homeClub, awayClub, homeRoster, awayRoster } = sidesOf(tie, side);
  const base = tagged(
    tie,
    simulateMatch(fixtureOf(tie), homeClub, awayClub, homeRoster, awayRoster, side.context, stream(tie, 'skip')),
  );
  if (!isLevel(base)) return base;
  return tagged(
    tie,
    simulateExtraTimeAndPenalties({
      baseResult: base,
      ...sidesOf(tie, side),
      userContext: side.context,
      rng: stream(tie, 'skip-et'),
    }),
  );
}

// ── The match on the pitch ──────────────────────────────────────────────────

export function startLiveMatch(run: TourneyRun): TourneyLiveSave | null {
  const tie = buildKnockoutTie(run);
  if (!tie) return null;
  const { formation, starters, bench, defaultTactic: tactic, playerTactics } = run.squad;
  const side = buildUserSide(tie, run.squad, tactic, { allowAutoSubs: true });
  const halftime = simulateFirstHalf({
    fixture: fixtureOf(tie),
    ...sidesOf(tie, side),
    userContext: side.context,
    rng: stream(tie, 'h1'),
  });
  return {
    stage: tie.stage,
    formation,
    tactic,
    starters,
    bench,
    kickoff: { formation, starters, bench },
    etSubIds: [],
    ...(playerTactics ? { playerTactics } : {}),
    halftime: {
      ...halftime,
      resultSeed: tie.seed,
      neutralVenue: true,
      competition: 'cup',
      competitionLabel: tie.label,
      isKnockoutDecider: true,
      touchlineTimeline: [{ fromMinute: 0, tempo: 'balanced', markerPlayerId: null, tactic }],
      phase: 'first_half',
    },
  };
}

// one copy per man: the pitch takes a new object for a change of line-up and syncs its teams again
const pitchCopies = new WeakMap<Player, Player>();

function pitchCopy(player: Player, minus: number): Player {
  const made = pitchCopies.get(player);
  if (made) return made;
  const { gk, ...field } = getPlayerAttributes(player);
  const lower = <T extends object>(sheet: T) =>
    Object.fromEntries(Object.entries(sheet).map(([k, v]) => [k, Math.max(40, (v as number) - minus)])) as T;
  const copy: Player = { ...player, attrs: { ...lower(field), ...(gk ? { gk: lower(gk) } : {}) } };
  pitchCopies.set(player, copy);
  return copy;
}

const opponentChange = ({ halftime }: TourneyLiveSave): AiHalftimeAdjustment | null | undefined =>
  halftime.phase === 'first_half' ? null : (halftime.fullMatchResult?.aiHalftimeAdjustment ?? halftime.aiHalftimeAdjustment);

/** His men as the screens show them: the eleven on the pitch now, then the bench of the tactics room. */
export const opponentRosterNow = (tie: KnockoutTie, live: TourneyLiveSave): Player[] => [
  ...elevenAfterBreak(tie, opponentChange(live)),
  ...tie.opponent.bench,
];

/**
 * The opponent's eleven as the pitch gets it. The 2D match plays every man by his own attributes and never
 * reads the club's ratings, so the tournament's correction has to be on the men. What the screens show of
 * him (name, ratings) stays.
 */
export function pitchOpponentEleven(tie: KnockoutTie, live: TourneyLiveSave): Player[] {
  const eleven = elevenAfterBreak(tie, opponentChange(live));
  if (tie.opponent.kind === 'current') return eleven;
  const minus = tie.opponent.kind === 'era' ? ERA_CORRECTION : HISTORICAL_CORRECTION;
  return eleven.map((p) => pitchCopy(p, minus));
}

/**
 * v14.1 the roles of the opponent as the engine reads them. It looks at a historical side with its cohesion
 * already on the men, and that can hand another man the ball.
 */
export function opponentRolePlan(
  tie: KnockoutTie,
  starters: readonly Player[] = tie.opponent.starters,
  formation: FormationId = tie.opponent.club.formation,
  tactic: TacticId = tie.opponent.club.defaultTactic,
): AiPlayerTacticsPlan {
  const { traitId, ovr } = tie.manager;
  const eleven = [...starters];
  return buildAiPlayerTacticsConfig({
    starters:
      tie.opponent.kind === 'current'
        ? eleven
        : applySlotSynergiesToStarters(eleven, calculateChemistry(formation, eleven, tactic, traitId, ovr).slotSynergies),
    formation,
    tactic,
    managerOvr: ovr,
    managerTraitId: traitId,
  });
}

/** v14.1 what he told the men who are on now, for the pitch (its copies of them are weaker men). */
export function opponentPlanNow(
  tie: KnockoutTie,
  live: TourneyLiveSave,
): { playerTactics: PlayerTacticsConfig; teamStyle: TeamStyleTweaks } {
  const { halftime } = live;
  const starters = elevenAfterBreak(tie, opponentChange(live));
  const formation = halftime.fullMatchResult?.awayFormation ?? halftime.awayFormation;
  const tactic = halftime.fullMatchResult?.awayTactic ?? halftime.awayTactic;
  return {
    playerTactics: opponentRolePlan(tie, starters, formation, tactic).config,
    teamStyle: buildAiTeamStyleTweaks({ clubId: tie.opponent.club.id, tactic, manager: tie.manager, roster: starters }),
  };
}

/** The legs left at a break, kept from the first time they are read there. */
function freezeStamina(
  tie: KnockoutTie,
  live: TourneyLiveSave,
  minute: 45 | 90 | 105,
  tactic: TacticId,
): Pick<LiveHalftimeState, 'staminaSnapshotByPlayerId' | 'staminaSnapshotMinute'> {
  const { halftime } = live;
  if (halftime.staminaSnapshotMinute === minute && halftime.staminaSnapshotByPlayerId) {
    return { staminaSnapshotByPlayerId: halftime.staminaSnapshotByPlayerId, staminaSnapshotMinute: minute };
  }
  return {
    staminaSnapshotByPlayerId: captureLineupStaminaSnapshot({
      starters: live.starters,
      formation: live.formation,
      tactic,
      minute,
      enteredAtMinute: Object.fromEntries((halftime.liveSubs ?? []).map((r) => [r.inPlayerId, r.minute])),
      prevSnapshot: halftime.staminaSnapshotByPlayerId,
      prevSnapshotMinute: halftime.staminaSnapshotMinute,
      managerTraitId: tie.myManager.traitId,
      tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
      manMarkMarkerId: halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
      touchlineTimeline: halftime.touchlineTimeline,
      teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(tactic, tie.teamStyle),
    }),
    staminaSnapshotMinute: minute,
  };
}

const playedTactic = (h: LiveHalftimeState): TacticId => h.fullMatchResult?.homeTactic ?? h.homeTactic;

export function enterHalftime(tie: KnockoutTie, live: TourneyLiveSave): TourneyLiveSave {
  return withHalftime(live, {
    phase: 'halftime',
    ...freezeStamina(tie, live, 45, live.halftime.userTacticAtKickoff),
  });
}

export function startSecondHalf(tie: KnockoutTie, live: TourneyLiveSave, tactic: TacticId): TourneyLiveSave {
  const { halftime } = live;
  const ready = withHalftime(live, {
    ...freezeStamina(tie, live, 45, halftime.userTacticAtKickoff),
    touchlineTimeline: appendTacticSegment(
      halftime.touchlineTimeline,
      45,
      tactic,
      halftime.userTacticAtKickoff,
      halftime.touchlineDirectives,
    ),
  });
  const side = buildUserSide(tie, live, tactic, {
    ...playedSoFar(tie, ready),
    halftimeAdjusted: tactic !== halftime.userTacticAtKickoff || halftime.halftimeSubsMade > 0,
  });
  const result = simulateSecondHalf({
    halftime: ready.halftime,
    ...sidesOf(tie, side),
    awayRoster: [...tie.opponent.starters, ...tie.opponent.bench],
    userContext: side.context,
    rng: stream(tie, 'h2'),
  });
  return {
    ...withHalftime(ready, {
      phase: 'second_half',
      homeTactic: result.homeTactic,
      awayTactic: result.awayTactic,
      homeFormation: result.homeFormation,
      awayFormation: result.awayFormation,
      aiHalftimeAdjustment: result.aiHalftimeAdjustment,
      fullMatchResult: tagged(tie, result),
    }),
    tactic,
  };
}

export interface LiveSubRequest {
  minute: number;
  subs: readonly { outPlayerId?: string; inPlayerId?: string; starterIndex?: number; benchIndex?: number }[];
  nextStarters?: readonly (Player | null)[];
  nextBench?: readonly (Player | null)[];
}

/** Changes made while the second half runs; the rest of the half is worked out again from that minute. */
export function applyLiveSub(tie: KnockoutTie, live: TourneyLiveSave, request: LiveSubRequest): TourneyLiveSave {
  const { halftime } = live;
  const { minute, subs } = request;
  if (halftime.phase !== 'second_half' || !halftime.fullMatchResult) return live;
  if (halftime.halftimeSubsMade + subs.length > MAX_MATCH_SUBS) return live;
  const starters = [...(request.nextStarters ?? live.starters)];
  const bench = [...(request.nextBench ?? live.bench)].filter((p): p is Player => p !== null);
  const squad = new Map([...live.starters, ...live.bench].map((p) => [p.id, p]));
  const records: LiveSubRecord[] = [];
  for (const s of subs) {
    const out = squad.get(s.outPlayerId ?? live.starters[s.starterIndex ?? -1]?.id ?? '');
    const into = squad.get(s.inPlayerId ?? live.bench[s.benchIndex ?? -1]?.id ?? '');
    if (!out || !into) return live;
    if (!request.nextStarters) {
      starters[starters.findIndex((p) => p?.id === out.id)] = into;
      bench[bench.findIndex((p) => p.id === into.id)] = out;
    }
    records.push({
      minute,
      outPlayerId: out.id,
      outPlayerName: out.name,
      inPlayerId: into.id,
      inPlayerName: into.name,
      slotIndex: Math.max(0, starters.findIndex((p) => p?.id === into.id)),
    });
  }
  const eleven = starters.filter((p): p is Player => p !== null);
  if (eleven.length !== 11) return live;
  const liveSubs = [...(halftime.liveSubs ?? []), ...records];
  const changed = withHalftime(
    { ...live, starters: eleven, bench },
    { liveSubs, halftimeSubsMade: halftime.halftimeSubsMade + records.length },
  );
  const side = buildUserSide(tie, changed, halftime.fullMatchResult.homeTactic, playedSoFar(tie, changed));
  const result = resimulateRemainingSecondHalf({
    halftime,
    currentResult: halftime.fullMatchResult,
    fromMinute: minute,
    newSubs: records,
    allSubsSoFar: liveSubs,
    ...sidesAfterBreak(tie, side, halftime.fullMatchResult.aiHalftimeAdjustment),
    userContext: side.context,
    rng: stream(tie, `r2-${minute}`),
  });
  return withHalftime(changed, { fullMatchResult: tagged(tie, result) });
}

/** A touchline order: written down at a break, or the rest of the running period worked out again. */
export function applyTouchlineOrder(
  tie: KnockoutTie,
  live: TourneyLiveSave,
  order: {
    minute: number;
    directives: LiveTouchlineDirectives;
    liveMoraleAverage?: number;
    /** v14.1 the role that was handed out with it, and its line for the log */
    roleChange?: { playerId: string; roleId: PlayerRoleId | null };
    roleChangeNote?: string;
  },
): TourneyLiveSave {
  const { halftime } = live;
  const { minute, directives, roleChange, roleChangeNote } = order;
  const { phase, fullMatchResult: full } = halftime;
  const breakMinute = BREAK_MINUTE[phase];
  const tactic = playedTactic(halftime);
  const ordered = withHalftime(live, {
    touchlineDirectives: directives,
    touchlineTimeline: appendTouchlineSegment(
      halftime.touchlineTimeline,
      breakMinute ?? minute,
      directives,
      tactic,
      halftime.userTacticAtKickoff,
    ),
    ...(roleChange && roleChangeNote
      ? {
          interventionLog: [
            ...(halftime.interventionLog ?? []),
            { minute: breakMinute ?? minute, kind: 'role' as const, label: roleChangeNote, ...roleChange },
          ],
        }
      : {}),
  });
  if (breakMinute !== undefined) return ordered;
  const side = buildUserSide(tie, live, tactic, {
    ...playedSoFar(tie, ordered),
    halftimeAdjusted: phase !== 'first_half',
    liveMoraleAverage: order.liveMoraleAverage,
    liveFromMinute: minute,
  });
  if (phase === 'first_half') {
    const next = resimulateRemainingFirstHalf({
      halftime,
      fromMinute: minute,
      ...sidesOf(tie, side),
      userContext: side.context,
      rng: stream(tie, `r1-${minute}`),
    });
    return {
      ...live,
      halftime: {
        ...next,
        touchlineDirectives: directives,
        touchlineTimeline: ordered.halftime.touchlineTimeline,
        interventionLog: ordered.halftime.interventionLog,
      },
    };
  }
  if (!full) return ordered;
  if (phase === 'second_half') {
    const result = resimulateRemainingSecondHalf({
      halftime: ordered.halftime,
      currentResult: full,
      fromMinute: minute,
      newSubs: [],
      allSubsSoFar: halftime.liveSubs ?? [],
      ...sidesAfterBreak(tie, side, full.aiHalftimeAdjustment),
      userContext: side.context,
      rng: stream(tie, `r2-${minute}`),
    });
    return withHalftime(ordered, { fullMatchResult: tagged(tie, result) });
  }
  const played = resimulateRemainingExtraTime({
    halftime: ordered.halftime,
    currentResult: full,
    fromMinute: minute,
    endMinute: phase === 'extra_time' ? 105 : 120,
    ...sidesInExtraTime(tie, side, full.aiHalftimeAdjustment),
    userContext: side.context,
    rng: stream(tie, `ret-${minute}`),
  });
  const result = tagged(tie, phase === 'extra_time' ? played : withCredits(played));
  return withHalftime(ordered, {
    fullMatchResult: result,
    ...(phase === 'extra_time' ? { etFirstHalfResult: result } : {}),
  });
}

export function enterExtraTimeBreak(tie: KnockoutTie, live: TourneyLiveSave): TourneyLiveSave {
  return withHalftime(live, {
    phase: 'extra_time_break',
    ...freezeStamina(tie, live, 90, playedTactic(live.halftime)),
  });
}

/** Both halves of extra time start alike: the legs frozen, the tactic on the timeline, the late subs named. */
function readyForExtraTime(tie: KnockoutTie, live: TourneyLiveSave, minute: 90 | 105, tactic: TacticId) {
  const { halftime } = live;
  const etSubIds = subsAt(halftime, (m) => m >= 90);
  const ready: TourneyLiveSave = {
    ...withHalftime(live, {
      homeTactic: tactic,
      ...freezeStamina(tie, live, minute, playedTactic(halftime)),
      touchlineTimeline: appendTacticSegment(
        halftime.touchlineTimeline,
        minute,
        tactic,
        halftime.userTacticAtKickoff,
        halftime.touchlineDirectives,
      ),
    }),
    tactic,
    etSubIds,
  };
  return { ready, side: buildUserSide(tie, live, tactic, playedSoFar(tie, ready)) };
}

export function startExtraTime(tie: KnockoutTie, live: TourneyLiveSave, tactic: TacticId): TourneyLiveSave {
  const at90 = live.halftime.fullMatchResult;
  if (!at90) return live;
  const { ready, side } = readyForExtraTime(tie, live, 90, tactic);
  const played = simulateExtraTimeFirstHalf({
    baseResult: at90,
    ...sidesInExtraTime(tie, side, at90.aiHalftimeAdjustment),
    userContext: side.context,
    extraTimeSubIds: ready.etSubIds,
    rng: stream(tie, 'et1'),
  });
  const result = tagged(tie, withBreakSubs(tie, live, played, 90));
  return withHalftime(ready, {
    phase: 'extra_time',
    etFirstHalfResult: result,
    fullMatchResult: result,
    // without these counts the pitch would only replay the record
    etBaseMetrics: { at90: livePeriodMetricsOf(at90) },
  });
}

export function enterEtHalftime(tie: KnockoutTie, live: TourneyLiveSave): TourneyLiveSave {
  return withHalftime(live, {
    phase: 'extra_time_ht',
    ...freezeStamina(tie, live, 105, playedTactic(live.halftime)),
  });
}

export function startEtSecondHalf(tie: KnockoutTie, live: TourneyLiveSave, tactic: TacticId): TourneyLiveSave {
  const at105 = live.halftime.etFirstHalfResult ?? live.halftime.fullMatchResult;
  if (!at105) return live;
  const { ready, side } = readyForExtraTime(tie, live, 105, tactic);
  const result = simulateExtraTimeSecondHalfAndPenalties({
    et1Result: withBreakSubs(tie, live, at105, 105),
    ...sidesInExtraTime(tie, side, at105.aiHalftimeAdjustment),
    userContext: side.context,
    extraTimeSubIds: ready.etSubIds,
    rng: stream(tie, 'et2'),
  });
  return withHalftime(ready, {
    phase: 'extra_time_2',
    etBaseMetrics: { ...live.halftime.etBaseMetrics, at105: livePeriodMetricsOf(at105) },
    fullMatchResult: tagged(tie, withCredits(result)),
  });
}

export function enterPenalties(live: TourneyLiveSave): TourneyLiveSave {
  return withHalftime(live, { phase: 'penalties' });
}

/**
 * The part of a period the pitch played becomes the record. The same object comes back when it does not
 * apply. Extra time is settled from the pitch's 120' score; the shoot-out has a stream of its own.
 */
export function applyPitchPeriod(tie: KnockoutTie, live: TourneyLiveSave, outcome: LiveHalfOutcome): TourneyLiveSave {
  const settle = (result: MatchResult) =>
    settleExtraTimeAfterPlay({
      result,
      ...sidesOf(tie, buildUserSide(tie, live, playedTactic(live.halftime))),
      homePenaltyTakerId: live.playerTactics?.setPieceTakers.penaltyPlayerId ?? null,
      rng: stream(tie, 'pens-live'),
    });
  const halftime = applyLiveHalfToHalftime(live.halftime, outcome, settle);
  return halftime === live.halftime ? live : { ...live, halftime };
}

// ── The save ────────────────────────────────────────────────────────────────

/**
 * What to keep once the pitch has played a period to its end: already the next thing to do, so a reload in
 * the moment before the screen moves on cannot play that period again. A match that is decided is marked
 * by the minute it ended (`isDecided`). `null` while the period is not over.
 */
export function savePlayedPeriod(tie: KnockoutTie, live: TourneyLiveSave, outcome: LiveHalfOutcome): TourneyLiveSave | null {
  if (outcome.upToMinute < LIVE_PERIOD_END_MINUTE[outcome.half]) return null;
  if (outcome.half === 1) return enterHalftime(tie, live);
  if (outcome.half === 3) return enterEtHalftime(tie, live);
  const result = live.halftime.fullMatchResult;
  if (!result) return null;
  if (outcome.half === 2) {
    return isLevel(result) ? enterExtraTimeBreak(tie, live) : withHalftime(live, { resumeFromMinute: 90 });
  }
  return result.extraTime?.penalties ? enterPenalties(live) : withHalftime(live, { resumeFromMinute: 120 });
}

/** A saved match whose last whistle has gone: only the result is left to hand over. */
export function isDecided(live: TourneyLiveSave): boolean {
  const { phase, resumeFromMinute } = live.halftime;
  return (phase === 'second_half' && resumeFromMinute === 90) || (phase === 'extra_time_2' && resumeFromMinute === 120);
}

// ── The result ──────────────────────────────────────────────────────────────

/** The final record, from wherever the match stands; what has not been played yet is worked out here. */
export function finishLiveMatch(tie: KnockoutTie, live: TourneyLiveSave, chosenTactic?: TacticId): MatchResult {
  const mine = [...live.kickoff.starters, ...live.starters, ...live.bench];
  const theirs = [...tie.opponent.starters, ...tie.opponent.bench];
  const played = withEtLeavers(live, playToTheEnd(tie, live, chosenTactic), mine);
  const result = reconcileMatchCreditRatings(played, (teamId, playerId) => {
    const p = (teamId === USER_CLUB_ID ? mine : theirs).find((q) => q.id === playerId);
    return p && { playerName: p.name, position: p.position, subPosition: getPrimarySubPosition(p) };
  });
  return tagged(tie, result);
}

/**
 * The rating row of a man who came on before extra time and went off at its break. The engine looks for
 * extra-time substitutes among the men on the pitch at the end, and he is not one of them.
 */
function withEtLeavers(live: TourneyLiveSave, result: MatchResult, squad: readonly Player[]): MatchResult {
  const subs = live.halftime.liveSubs ?? [];
  const rated = new Set(result.playerRatings.filter((r) => r.teamId === USER_CLUB_ID).map((r) => r.playerId));
  const rows = subs
    .filter((on) => on.minute === 90 && subs.some((off) => off.minute === 105 && off.outPlayerId === on.inPlayerId))
    .flatMap((on) => squad.find((p) => p.id === on.inPlayerId && !rated.has(p.id)) ?? [])
    .map((p) => ({
      playerId: p.id,
      playerName: formatPlayerRecordName(p),
      teamId: USER_CLUB_ID,
      position: p.position,
      subPosition: getPrimarySubPosition(p),
      rating: 6.8,
      goals: 0,
      assists: 0,
      xg: 0.12,
      minutesPlayed: 15,
      isSub: true,
      isLegend: p.isLegend,
      ...(p.classicEra ? { classicEra: p.classicEra } : {}),
    }));
  return rows.length > 0 ? { ...result, playerRatings: [...result.playerRatings, ...rows] } : result;
}

function playToTheEnd(tie: KnockoutTie, live: TourneyLiveSave, chosenTactic?: TacticId): MatchResult {
  const { halftime } = live;
  const tactic = chosenTactic ?? live.tactic;
  // the bench then holds the men I took off, and the engine would send them back on
  const extras = { ...playedSoFar(tie, live), allowAutoSubs: !halftime.liveSubs?.length };
  const side = buildUserSide(tie, live, tactic, extras);
  const extraTimeSubIds = subsAt(halftime, (m) => m >= 90);
  const { etFirstHalfResult: at105 } = halftime;
  if ((halftime.phase === 'extra_time' || halftime.phase === 'extra_time_ht') && at105) {
    return simulateExtraTimeSecondHalfAndPenalties({
      et1Result: withBreakSubs(tie, live, at105, 105),
      ...sidesInExtraTime(tie, side, at105.aiHalftimeAdjustment),
      userContext: side.context,
      extraTimeSubIds,
      rng: stream(tie, 'et2'),
    });
  }
  const at90 = tagged(
    tie,
    halftime.fullMatchResult ??
      simulateSecondHalf({
        halftime,
        ...sidesOf(tie, side),
        userContext: {
          ...side.context,
          halftimeAdjusted: tactic !== halftime.userTacticAtKickoff || halftime.halftimeSubsMade > 0,
        },
        rng: stream(tie, 'h2'),
      }),
  );
  if (!isLevel(at90) || at90.extraTime?.penalties) return at90;
  return simulateExtraTimeAndPenalties({
    baseResult: withBreakSubs(tie, live, at90, 90),
    ...sidesInExtraTime(tie, side, at90.aiHalftimeAdjustment),
    userContext: side.context,
    extraTimeSubIds,
    rng: stream(tie, 'et'),
  });
}

// ── Line-ups ────────────────────────────────────────────────────────────────

/** Two places changed over. `null` when one of them is empty. */
export function swapPlaces(line: Lineup, from: SlotRef, to: SlotRef): Lineup | null {
  const starters = [...line.starters];
  const bench = [...line.bench];
  const listOf = (ref: SlotRef) => (ref.area === 'starter' ? starters : bench);
  const a = listOf(from)[from.index];
  const b = listOf(to)[to.index];
  if (!a || !b || a === b) return null;
  listOf(from)[from.index] = b;
  listOf(to)[to.index] = a;
  return { formation: line.formation, starters, bench };
}

/** The same in the dressing room, where a man from the bench is one of the match's substitutions. */
export function swapPlacesLive(live: TourneyLiveSave, from: SlotRef, to: SlotRef): TourneyLiveSave {
  const { halftime } = live;
  const minute = BREAK_MINUTE[halftime.phase];
  const line = swapPlaces(live, from, to);
  if (!line || minute === undefined || halftime.phase === 'penalties') return live;
  const next = { ...live, ...line };
  if (from.area === to.area) return next;
  const slotIndex = from.area === 'starter' ? from.index : to.index;
  const out = live.starters[slotIndex];
  const into = line.starters[slotIndex];
  const liveSubs = halftime.liveSubs ?? [];
  const limit = minute === 45 ? MAX_MATCH_SUBS : MAX_MATCH_SUBS + 1;
  if (halftime.halftimeSubsMade >= limit || liveSubs.some((r) => r.outPlayerId === into.id)) return live;
  return withHalftime(next, {
    halftimeSubsMade: halftime.halftimeSubsMade + 1,
    liveSubs: [
      ...liveSubs,
      {
        minute,
        outPlayerId: out.id,
        outPlayerName: out.name,
        inPlayerId: into.id,
        inPlayerName: into.name,
        slotIndex,
      },
    ],
  });
}

const asEleven = (starters: readonly (Player | null)[]): Player[] | null => {
  const filled = starters.filter((p): p is Player => p !== null);
  return filled.length === 11 ? filled : null;
};

// the men with a role stay where they can play it
const rolesOf = (line: OrderedLineup) => ({ individualRoles: line.playerTactics?.individualRoles ?? null });

export function changeShape(tie: KnockoutTie, line: OrderedLineup, formation: FormationId): Lineup | null {
  if (formation === line.formation) return null;
  const starters = asEleven(
    remapStartersForFormation(line.starters, line.formation, formation, tie.myManager.traitId, rolesOf(line)),
  );
  return starters && { formation, starters, bench: line.bench };
}

/** The best eleven of the whole squad (before kick-off only). */
export function pickBestLineup(tie: KnockoutTie, line: OrderedLineup, tactic: TacticId): Lineup | null {
  const best = optimizeBestLineup(
    line.starters,
    line.bench,
    line.formation,
    tactic,
    tie.myManager.traitId,
    tie.userClub.name,
    rolesOf(line),
  );
  const starters = asEleven(best.starters);
  return (
    starters && {
      formation: line.formation,
      starters,
      bench: best.bench.filter((p): p is Player => p !== null),
    }
  );
}

/** The same eleven men in the places that suit them best. */
export function rearrangeStarters(tie: KnockoutTie, line: OrderedLineup, tactic: TacticId): Lineup | null {
  const starters = asEleven(
    optimizeCurrentStartersForFormation(
      line.starters,
      line.formation,
      tactic,
      tie.myManager.traitId,
      tie.userClub.name,
      rolesOf(line),
    ),
  );
  return starters && { formation: line.formation, starters, bench: line.bench };
}
