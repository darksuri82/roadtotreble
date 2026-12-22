import type { PlayerConditionMap } from '../types/condition';
import type {
  FormationId,
  ManagerTraitId,
  StaffCoachId,
  TacticalHistoryEntry,
  UserClubProfile,
} from '../types/game';
import type {
  Club,
  Fixture,
  LiveHalftimeState,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  MatchResult,
  TacticId,
} from '../types/league';
import type { MpH2HSpec, MpLeagueHuman } from '../types/mpLeague';
import type { MpMatchState, MpTacticSubmission } from '../types/multiplayer';
import type { Player } from '../types/player';
import type { PlayerTacticsConfig, TeamStyleTweaks } from '../types/tactics';
import { calculateChemistry, calculateTeamRatings } from './chemistryEngine';
import {
  applyConditionToPlayers,
  coverUnavailableStarters,
  isPlayerUnavailable,
  listMatchFitPlayers,
} from './conditionEngine';
import type { UserMatchContext } from './matchEngine';
import {
  simulateExtraTimeFirstHalf,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateFirstHalf,
  simulateSecondHalf,
} from './matchEngine';
import { livePeriodMetricsOf } from './liveResolveMerge';
import { playMpLiveOrder, sanitizeMpPlayerTactics, sanitizeMpTeamStyle } from './mpTacticsSync';
import { appendTouchlineSegment, sanitizeTouchlineDirectives } from './staminaEngine';

/** One side's confirmed tactics for a synced friend-vs-friend match barrier. */
export interface MpH2HSideInput {
  human: MpLeagueHuman;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
  teamMorale: number;
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  adaptationMatches?: Record<string, number>;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  /** v12.77 touchline orders (tempo · focus · mark), individual roles and team style (missing = keep) */
  touchlineDirectives?: LiveTouchlineDirectives | null;
  playerTactics?: PlayerTacticsConfig | null;
  teamStyle?: TeamStyleTweaks | null;
}

export function mpH2HMatchId(spec: MpH2HSpec, seasonKey: string): string {
  return `mpl-${seasonKey}-${spec.key}`;
}

export function mpH2HPreMatchKey(spec: MpH2HSpec, seasonKey: string): string {
  return `pre_match:${mpH2HMatchId(spec, seasonKey)}`;
}

export function mpH2HPreSkipKey(spec: MpH2HSpec, seasonKey: string): string {
  return `h2h-pre-skip:${mpH2HMatchId(spec, seasonKey)}`;
}

export function mpH2HSkipKey(matchId: string): string {
  return `h2h-skip:${matchId}`;
}

export function mpH2HDoneKey(matchId: string): string {
  return `h2h-done:${matchId}`;
}

export function sideFromSubmission(
  human: MpLeagueHuman,
  sub: MpTacticSubmission,
  teamMorale: number,
  options?: {
    staffCoachId?: StaffCoachId | null;
    ffpChemPenalty?: number;
    adaptationMatches?: Record<string, number>;
    tacticalHistory?: readonly TacticalHistoryEntry[];
  },
): MpH2HSideInput {
  return {
    human,
    formation: sub.formation,
    tactic: sub.tactic,
    starters: sub.starters,
    bench: sub.bench,
    teamMorale,
    staffCoachId: options?.staffCoachId ?? null,
    ffpChemPenalty: options?.ffpChemPenalty ?? 0,
    adaptationMatches: options?.adaptationMatches,
    tacticalHistory: options?.tacticalHistory,
    touchlineDirectives: sub.touchlineDirectives ?? undefined,
    playerTactics: sub.playerTactics,
    teamStyle: sub.teamStyle,
  };
}

/** v12.77 one side's orders, roles and style for the next part of the match (cleaned; missing = keep). */
interface SideTactics {
  directives: LiveTouchlineDirectives;
  timeline: LiveTouchlineSegment[];
  playerTactics: PlayerTacticsConfig | null;
  teamStyle: TeamStyleTweaks | null;
}

function resolveSideTactics(params: {
  side: MpH2HSideInput;
  otherStarters: Player[];
  atMinute: number;
  prevDirectives?: LiveTouchlineDirectives;
  prevTimeline?: LiveTouchlineSegment[];
  prevTactic?: TacticId;
  prevPlayerTactics?: PlayerTacticsConfig | null;
  prevTeamStyle?: TeamStyleTweaks | null;
}): SideTactics {
  const { side } = params;
  const directives = sanitizeTouchlineDirectives(
    side.touchlineDirectives ?? params.prevDirectives,
    side.starters,
    params.otherStarters,
  );
  return {
    directives,
    timeline: appendTouchlineSegment(
      params.prevTimeline,
      params.atMinute,
      directives,
      side.tactic,
      params.prevTactic ?? side.tactic,
    ),
    playerTactics: sanitizeMpPlayerTactics(
      side.playerTactics !== undefined ? side.playerTactics : params.prevPlayerTactics,
      side.starters,
      side.bench,
    ),
    teamStyle: sanitizeMpTeamStyle(
      side.teamStyle !== undefined ? side.teamStyle : params.prevTeamStyle,
    ),
  };
}

function buildClub(
  id: string,
  profile: UserClubProfile,
  formation: FormationId,
  tactic: TacticId,
  starters: Player[],
  traitId: ManagerTraitId,
  options?: {
    staffCoachId?: StaffCoachId | null;
    ffpChemPenalty?: number;
    adaptationMatches?: Record<string, number>;
  },
): Club {
  const chem = calculateChemistry(formation, starters, tactic, traitId, undefined, {
    staffCoachId: options?.staffCoachId ?? null,
    ffpChemPenalty: options?.ffpChemPenalty ?? 0,
    adaptationMatches: options?.adaptationMatches,
  });
  const ratings = calculateTeamRatings(
    formation,
    starters,
    chem.total,
    traitId,
    chem.slotSynergies,
    tactic,
    options?.staffCoachId ?? null,
  );
  return {
    id,
    name: profile.name || 'FC 드림',
    shortName: profile.shortName || 'DRM',
    primaryColor: profile.primaryColor || '#10b981',
    secondaryColor: profile.secondaryColor || '#f8fafc',
    pattern: profile.pattern || 'solid',
    formation,
    defaultTactic: tactic,
    att: Math.round(ratings.effectiveAtt || ratings.att || 80),
    mid: Math.round(ratings.effectiveMid || ratings.mid || 80),
    def: Math.round(ratings.effectiveDef || ratings.def || 80),
    topScorers: [
      starters[10]?.name ?? starters[9]?.name ?? '에이스',
      starters[9]?.name ?? starters[8]?.name ?? '공격수',
      starters[8]?.name ?? starters[7]?.name ?? '미드필더',
    ],
    isUser: false,
  };
}

function buildCtx(params: {
  clubId: string;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
  traitId: ManagerTraitId;
  competition: 'league' | 'cup' | 'ucl';
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  adaptationMatches?: Record<string, number>;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  halftimeAdjusted?: boolean;
  halftimeSubsMade?: number;
  halftimeSubIds?: string[];
  firstHalfStarters?: Player[];
  allowAutoSubs?: boolean;
  tactics?: SideTactics;
  /** Cup semi-final / final or a UCL knockout tie (big-game manager trait stage) */
  bigKnockout?: boolean;
}): UserMatchContext {
  const chem = calculateChemistry(
    params.formation,
    params.starters,
    params.tactic,
    params.traitId,
    undefined,
    {
      staffCoachId: params.staffCoachId ?? null,
      ffpChemPenalty: params.ffpChemPenalty ?? 0,
      adaptationMatches: params.adaptationMatches,
    },
  );
  const ratings = calculateTeamRatings(
    params.formation,
    params.starters,
    chem.total,
    params.traitId,
    chem.slotSynergies,
    params.tactic,
    params.staffCoachId ?? null,
  );
  return {
    userClubId: params.clubId,
    formation: params.formation,
    tactic: params.tactic,
    starters: params.starters,
    bench: params.bench,
    chemistry: chem.total,
    ratings,
    slotSynergies: chem.slotSynergies,
    managerTraitId: params.traitId,
    staffCoachId: params.staffCoachId ?? null,
    tacticalHistory: params.tacticalHistory,
    halftimeAdjusted: params.halftimeAdjusted ?? false,
    halftimeSubsMade: params.halftimeSubsMade ?? 0,
    halftimeSubIds: params.halftimeSubIds ?? [],
    firstHalfStarters: params.firstHalfStarters,
    liveSubs: [],
    allowAutoSubs: params.allowAutoSubs ?? false,
    touchlineDirectives: params.tactics?.directives,
    touchlineTimeline: params.tactics?.timeline,
    playerTactics: params.tactics?.playerTactics ?? null,
    teamStyle: params.tactics?.teamStyle ?? null,
    opponentRank: 1,
    competition: params.competition,
    ...(params.bigKnockout ? { isBigKnockout: true } : {}),
  };
}

/** v12.77: cup rounds are numbered r16=1 · qf=2 · sf=3 · final=4 (CUP_STAGE_ORDER). */
export function isMpH2HBigKnockout(spec: MpH2HSpec): boolean {
  if (spec.ctx === 'ucl_ko') return true;
  if (spec.ctx === 'cup') return spec.isFinal === true || spec.round >= 3;
  return false;
}

function competitionOf(spec: MpH2HSpec): 'league' | 'cup' | 'ucl' {
  if (spec.ctx === 'league') return 'league';
  if (spec.ctx === 'cup') return 'cup';
  return 'ucl';
}

function diffSubs(
  before: Player[],
  after: Player[],
): { outPlayerName: string; inPlayerName: string; inPlayerId: string }[] {
  const beforeIds = new Set(before.map((p) => p.id));
  const afterIds = new Set(after.map((p) => p.id));
  const out = before.filter((p) => !afterIds.has(p.id));
  const inn = after.filter((p) => !beforeIds.has(p.id));
  const count = Math.min(out.length, inn.length);
  const subs: { outPlayerName: string; inPlayerName: string; inPlayerId: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    subs.push({
      outPlayerName: out[i].name,
      inPlayerName: inn[i].name,
      inPlayerId: inn[i].id,
    });
  }
  return subs;
}

interface PreparedSide {
  club: Club;
  eff: Player[];
  effBench: Player[];
}

/**
 * v12.91 the eleven a manager really kicks off with: a bench man stands in for whoever is out (this match
 * only). Both screens read the lineups off the match state, so host and guest see the same men.
 */
function withFitStarters(side: MpH2HSideInput, conditions: PlayerConditionMap): MpH2HSideInput {
  const lineup = coverUnavailableStarters({
    starters: side.starters,
    bench: side.bench,
    conditionMap: conditions,
    formation: side.formation,
    managerTraitId: side.human.managerTraitId,
  });
  if (lineup.covers.every((c) => c.inPlayer === null)) return side;
  // (a side's lists have no empty places)
  return { ...side, starters: lineup.starters as Player[], bench: lineup.bench as Player[] };
}

/** v12.91 a break's changes without the men who are out: whoever left for one of them stays on. */
function withoutUnfitSubs(
  side: MpH2HSideInput,
  onPitch: Player[],
  conditions: PlayerConditionMap,
): MpH2HSideInput {
  const onPitchIds = new Set(onPitch.map((p) => p.id));
  const starters = [...side.starters];
  const bench = [...side.bench];
  let changed = false;
  starters.forEach((p, idx) => {
    if (onPitchIds.has(p.id) || !isPlayerUnavailable(conditions[p.id])) return;
    const stayIdx = bench.findIndex((b) => onPitchIds.has(b.id));
    if (stayIdx === -1) return;
    starters[idx] = bench[stayIdx];
    bench[stayIdx] = p;
    changed = true;
  });
  return changed ? { ...side, starters, bench } : side;
}

function prepareSide(side: MpH2HSideInput, conditions: PlayerConditionMap): PreparedSide {
  const eff = applyConditionToPlayers(side.starters, conditions, side.teamMorale);
  const effBench = applyConditionToPlayers(
    listMatchFitPlayers(side.bench, conditions),
    conditions,
    side.teamMorale,
  );
  return {
    eff,
    effBench,
    club: buildClub(
      side.human.clubId,
      side.human.profile,
      side.formation,
      side.tactic,
      eff,
      side.human.managerTraitId,
      {
        staffCoachId: side.staffCoachId,
        ffpChemPenalty: side.ffpChemPenalty,
        adaptationMatches: side.adaptationMatches,
      },
    ),
  };
}

/** Both friends locked their tactics: simulate the shared first half (home side = match "host" fields). */
export function kickoffMpH2H(params: {
  spec: MpH2HSpec;
  seasonKey: string;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  rng?: () => number;
}): MpMatchState {
  const { spec, seasonKey, conditions } = params;
  const home = withFitStarters(params.home, conditions);
  const away = withFitStarters(params.away, conditions);
  const competition = competitionOf(spec);
  const bigKnockout = isMpH2HBigKnockout(spec);
  const matchId = mpH2HMatchId(spec, seasonKey);
  const h = prepareSide(home, conditions);
  const a = prepareSide(away, conditions);
  const homeT = resolveSideTactics({ side: home, otherStarters: away.starters, atMinute: 0 });
  const awayT = resolveSideTactics({ side: away, otherStarters: home.starters, atMinute: 0 });

  const fixture: Fixture = {
    id: matchId,
    round: spec.round,
    homeTeamId: home.human.clubId,
    awayTeamId: away.human.clubId,
    ...(spec.isFinal ? { neutralVenue: true } : {}),
    played: false,
  };

  const ht = simulateFirstHalf({
    fixture,
    homeClub: h.club,
    awayClub: a.club,
    homeRoster: h.eff,
    awayRoster: a.eff,
    userContext: buildCtx({
      clubId: home.human.clubId,
      formation: home.formation,
      tactic: home.tactic,
      starters: h.eff,
      bench: h.effBench,
      traitId: home.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: home.staffCoachId,
      ffpChemPenalty: home.ffpChemPenalty,
      adaptationMatches: home.adaptationMatches,
      tacticalHistory: home.tacticalHistory,
      tactics: homeT,
    }),
    opponentUserContext: buildCtx({
      clubId: away.human.clubId,
      formation: away.formation,
      tactic: away.tactic,
      starters: a.eff,
      bench: a.effBench,
      traitId: away.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: away.staffCoachId,
      ffpChemPenalty: away.ffpChemPenalty,
      adaptationMatches: away.adaptationMatches,
      tacticalHistory: away.tacticalHistory,
      tactics: awayT,
    }),
    rng: params.rng,
  });

  const liveHalftime: LiveHalftimeState = {
    ...ht,
    competition,
    competitionLabel: spec.label,
    isKnockoutDecider: spec.knockout,
    aggHomeBeforeMatch: spec.aggHomeBefore,
    aggAwayBeforeMatch: spec.aggAwayBefore,
    phase: 'first_half',
  };

  return {
    matchId,
    matchNumber: spec.round,
    phase: 'first_half',
    hostTeamId: home.human.clubId,
    guestTeamId: away.human.clubId,
    hostFormation: home.formation,
    guestFormation: away.formation,
    hostTactic: home.tactic,
    guestTactic: away.tactic,
    hostManagerTraitId: home.human.managerTraitId,
    guestManagerTraitId: away.human.managerTraitId,
    hostStarters: home.starters,
    hostBench: home.bench,
    guestStarters: away.starters,
    guestBench: away.bench,
    hostFirstHalfStarters: home.starters,
    guestFirstHalfStarters: away.starters,
    hostHalftimeSubIds: [],
    guestHalftimeSubIds: [],
    hostEtSubIds: [],
    guestEtSubIds: [],
    hostTouchlineDirectives: homeT.directives,
    guestTouchlineDirectives: awayT.directives,
    hostTouchlineTimeline: homeT.timeline,
    guestTouchlineTimeline: awayT.timeline,
    hostPlayerTactics: homeT.playerTactics,
    guestPlayerTactics: awayT.playerTactics,
    hostTeamStyle: homeT.teamStyle,
    guestTeamStyle: awayT.teamStyle,
    appliedLiveOrderKeys: [],
    liveOrderLastSeq: {},
    liveOrderLog: [],
    liveHalftime,
    finalResult: null,
    updatedAt: new Date().toISOString(),
  };
}

/** Both friends confirmed halftime changes: simulate the second half with both real choices. */
export function secondHalfMpH2H(params: {
  spec: MpH2HSpec;
  match: MpMatchState;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  allowAutoSubs?: boolean;
  rng?: () => number;
}): MpMatchState {
  const { spec, match, conditions } = params;
  const home = withoutUnfitSubs(params.home, match.hostFirstHalfStarters, conditions);
  const away = withoutUnfitSubs(params.away, match.guestFirstHalfStarters, conditions);
  const competition = competitionOf(spec);
  const bigKnockout = isMpH2HBigKnockout(spec);
  const h = prepareSide(home, conditions);
  const a = prepareSide(away, conditions);
  const homeSubs = diffSubs(match.hostFirstHalfStarters, home.starters);
  const awaySubs = diffSubs(match.guestFirstHalfStarters, away.starters);
  const homeT = resolveSideTactics({
    side: home,
    otherStarters: away.starters,
    atMinute: 45,
    prevDirectives: match.hostTouchlineDirectives,
    prevTimeline: match.hostTouchlineTimeline,
    prevTactic: match.hostTactic,
    prevPlayerTactics: match.hostPlayerTactics,
    prevTeamStyle: match.hostTeamStyle,
  });
  const awayT = resolveSideTactics({
    side: away,
    otherStarters: home.starters,
    atMinute: 45,
    prevDirectives: match.guestTouchlineDirectives,
    prevTimeline: match.guestTouchlineTimeline,
    prevTactic: match.guestTactic,
    prevPlayerTactics: match.guestPlayerTactics,
    prevTeamStyle: match.guestTeamStyle,
  });
  const homeAdjusted =
    home.tactic !== match.hostTactic || home.formation !== match.hostFormation || homeSubs.length > 0;
  const awayAdjusted =
    away.tactic !== match.guestTactic || away.formation !== match.guestFormation || awaySubs.length > 0;

  const full = simulateSecondHalf({
    halftime: { ...match.liveHalftime, halftimeSubsMade: homeSubs.length },
    homeClub: h.club,
    awayClub: a.club,
    homeRoster: h.eff,
    awayRoster: a.eff,
    userContext: buildCtx({
      clubId: home.human.clubId,
      formation: home.formation,
      tactic: home.tactic,
      starters: h.eff,
      bench: h.effBench,
      traitId: home.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: home.staffCoachId,
      ffpChemPenalty: home.ffpChemPenalty,
      adaptationMatches: home.adaptationMatches,
      tacticalHistory: home.tacticalHistory,
      halftimeAdjusted: homeAdjusted,
      halftimeSubsMade: homeSubs.length,
      halftimeSubIds: homeSubs.map((s) => s.inPlayerId),
      firstHalfStarters: match.hostFirstHalfStarters,
      allowAutoSubs: params.allowAutoSubs ?? false,
      tactics: homeT,
    }),
    opponentUserContext: buildCtx({
      clubId: away.human.clubId,
      formation: away.formation,
      tactic: away.tactic,
      starters: a.eff,
      bench: a.effBench,
      traitId: away.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: away.staffCoachId,
      ffpChemPenalty: away.ffpChemPenalty,
      adaptationMatches: away.adaptationMatches,
      tacticalHistory: away.tacticalHistory,
      halftimeAdjusted: awayAdjusted,
      halftimeSubsMade: awaySubs.length,
      halftimeSubIds: awaySubs.map((s) => s.inPlayerId),
      firstHalfStarters: match.guestFirstHalfStarters,
      allowAutoSubs: params.allowAutoSubs ?? false,
      tactics: awayT,
    }),
    opponentHalftimeSubs: awaySubs.map((s) => ({
      outPlayerName: s.outPlayerName,
      inPlayerName: s.inPlayerName,
    })),
    rng: params.rng,
  });

  const labeled: MatchResult = {
    ...full,
    competition,
    competitionLabel: spec.label,
  };

  return {
    ...match,
    phase: 'second_half',
    hostFormation: home.formation,
    guestFormation: away.formation,
    hostTactic: home.tactic,
    guestTactic: away.tactic,
    hostStarters: home.starters,
    hostBench: home.bench,
    guestStarters: away.starters,
    guestBench: away.bench,
    hostHalftimeSubIds: homeSubs.map((s) => s.inPlayerId),
    guestHalftimeSubIds: awaySubs.map((s) => s.inPlayerId),
    hostTouchlineDirectives: homeT.directives,
    guestTouchlineDirectives: awayT.directives,
    hostTouchlineTimeline: homeT.timeline,
    guestTouchlineTimeline: awayT.timeline,
    hostPlayerTactics: homeT.playerTactics,
    guestPlayerTactics: awayT.playerTactics,
    hostTeamStyle: homeT.teamStyle,
    guestTeamStyle: awayT.teamStyle,
    hostHalftimeAdjusted: homeAdjusted,
    guestHalftimeAdjusted: awayAdjusted,
    liveHalftime: {
      ...match.liveHalftime,
      phase: 'second_half',
      halftimeSubsMade: homeSubs.length,
      homeTactic: labeled.homeTactic,
      awayTactic: labeled.awayTactic,
      homeFormation: labeled.homeFormation,
      awayFormation: labeled.awayFormation,
      fullMatchResult: labeled,
    },
    finalResult: labeled,
    updatedAt: new Date().toISOString(),
  };
}

/** True when a knockout decider is level after 90 minutes (aggregate included) and must go to extra time. */
export function mpH2HNeedsExtraTime(spec: MpH2HSpec, match: MpMatchState): boolean {
  const res = match.liveHalftime.fullMatchResult;
  if (!spec.knockout || !res) return false;
  return (
    (spec.aggHomeBefore ?? 0) + (res.homeGoals90 ?? res.homeGoals) ===
    (spec.aggAwayBefore ?? 0) + (res.awayGoals90 ?? res.awayGoals)
  );
}

function etContexts(params: {
  spec: MpH2HSpec;
  match: MpMatchState;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  h: PreparedSide;
  a: PreparedSide;
  homeEtSubCount: number;
  awayEtSubCount: number;
  atMinute: number;
}): {
  homeCtx: UserMatchContext;
  awayCtx: UserMatchContext;
  homeT: SideTactics;
  awayT: SideTactics;
} {
  const { spec, match, home, away, h, a } = params;
  const competition = competitionOf(spec);
  const bigKnockout = isMpH2HBigKnockout(spec);
  const homeT = resolveSideTactics({
    side: home,
    otherStarters: away.starters,
    atMinute: params.atMinute,
    prevDirectives: match.hostTouchlineDirectives,
    prevTimeline: match.hostTouchlineTimeline,
    prevTactic: match.hostTactic,
    prevPlayerTactics: match.hostPlayerTactics,
    prevTeamStyle: match.hostTeamStyle,
  });
  const awayT = resolveSideTactics({
    side: away,
    otherStarters: home.starters,
    atMinute: params.atMinute,
    prevDirectives: match.guestTouchlineDirectives,
    prevTimeline: match.guestTouchlineTimeline,
    prevTactic: match.guestTactic,
    prevPlayerTactics: match.guestPlayerTactics,
    prevTeamStyle: match.guestTeamStyle,
  });
  return {
    homeT,
    awayT,
    homeCtx: buildCtx({
      clubId: home.human.clubId,
      formation: home.formation,
      tactic: home.tactic,
      starters: h.eff,
      bench: h.effBench,
      traitId: home.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: home.staffCoachId,
      ffpChemPenalty: home.ffpChemPenalty,
      adaptationMatches: home.adaptationMatches,
      tacticalHistory: home.tacticalHistory,
      halftimeAdjusted: true,
      halftimeSubsMade: match.hostHalftimeSubIds.length + params.homeEtSubCount,
      halftimeSubIds: match.hostHalftimeSubIds,
      firstHalfStarters: match.hostFirstHalfStarters,
      tactics: homeT,
    }),
    awayCtx: buildCtx({
      clubId: away.human.clubId,
      formation: away.formation,
      tactic: away.tactic,
      starters: a.eff,
      bench: a.effBench,
      traitId: away.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: away.staffCoachId,
      ffpChemPenalty: away.ffpChemPenalty,
      adaptationMatches: away.adaptationMatches,
      tacticalHistory: away.tacticalHistory,
      halftimeAdjusted: true,
      halftimeSubsMade: match.guestHalftimeSubIds.length + params.awayEtSubCount,
      halftimeSubIds: match.guestHalftimeSubIds,
      firstHalfStarters: match.guestFirstHalfStarters,
      tactics: awayT,
    }),
  };
}

/** Extra time first half (both friends confirmed their 90' break tactics). */
export function extraTimeFirstHalfMpH2H(params: {
  spec: MpH2HSpec;
  match: MpMatchState;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  rng?: () => number;
}): MpMatchState {
  const { spec, match, conditions } = params;
  const home = withoutUnfitSubs(params.home, match.hostStarters, conditions);
  const away = withoutUnfitSubs(params.away, match.guestStarters, conditions);
  const base = match.liveHalftime.fullMatchResult;
  if (!base) return match;
  const h = prepareSide(home, conditions);
  const a = prepareSide(away, conditions);
  const homeEt = diffSubs(match.hostStarters, home.starters).map((s) => s.inPlayerId);
  const awayEt = diffSubs(match.guestStarters, away.starters).map((s) => s.inPlayerId);
  const { homeCtx, awayCtx, homeT, awayT } = etContexts({
    spec,
    match,
    home,
    away,
    h,
    a,
    homeEtSubCount: homeEt.length,
    awayEtSubCount: awayEt.length,
    atMinute: 90,
  });

  const et1 = simulateExtraTimeFirstHalf({
    baseResult: base,
    homeClub: h.club,
    awayClub: a.club,
    homeRoster: h.eff,
    awayRoster: a.eff,
    userContext: homeCtx,
    opponentUserContext: awayCtx,
    extraTimeSubIds: homeEt,
    opponentExtraTimeSubIds: awayEt,
    rng: params.rng,
  });

  return {
    ...match,
    phase: 'extra_time',
    hostFormation: home.formation,
    guestFormation: away.formation,
    hostTactic: home.tactic,
    guestTactic: away.tactic,
    hostStarters: home.starters,
    hostBench: home.bench,
    guestStarters: away.starters,
    guestBench: away.bench,
    hostEtSubIds: [...match.hostEtSubIds, ...homeEt],
    guestEtSubIds: [...match.guestEtSubIds, ...awayEt],
    hostTouchlineDirectives: homeT.directives,
    guestTouchlineDirectives: awayT.directives,
    hostTouchlineTimeline: homeT.timeline,
    guestTouchlineTimeline: awayT.timeline,
    hostPlayerTactics: homeT.playerTactics,
    guestPlayerTactics: awayT.playerTactics,
    hostTeamStyle: homeT.teamStyle,
    guestTeamStyle: awayT.teamStyle,
    liveHalftime: {
      ...match.liveHalftime,
      phase: 'extra_time',
      homeTactic: et1.homeTactic,
      awayTactic: et1.awayTactic,
      homeFormation: et1.homeFormation,
      awayFormation: et1.awayFormation,
      fullMatchResult: et1,
      // v12.91 extra time counts on from the board at 90'
      etBaseMetrics: { at90: livePeriodMetricsOf(base) },
    },
    finalResult: et1,
    updatedAt: new Date().toISOString(),
  };
}

/** Extra time second half + penalties (both friends confirmed their 105' tactics). */
export function extraTimeSecondHalfMpH2H(params: {
  spec: MpH2HSpec;
  match: MpMatchState;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  rng?: () => number;
}): MpMatchState {
  const { spec, match, conditions } = params;
  const home = withoutUnfitSubs(params.home, match.hostStarters, conditions);
  const away = withoutUnfitSubs(params.away, match.guestStarters, conditions);
  const et1 = match.liveHalftime.fullMatchResult;
  if (!et1) return match;
  const h = prepareSide(home, conditions);
  const a = prepareSide(away, conditions);
  const homeEt2 = diffSubs(match.hostStarters, home.starters).map((s) => s.inPlayerId);
  const awayEt2 = diffSubs(match.guestStarters, away.starters).map((s) => s.inPlayerId);
  const allHome = [...match.hostEtSubIds, ...homeEt2];
  const allAway = [...match.guestEtSubIds, ...awayEt2];
  const { homeCtx, awayCtx, homeT, awayT } = etContexts({
    spec,
    match,
    home,
    away,
    h,
    a,
    homeEtSubCount: allHome.length,
    awayEtSubCount: allAway.length,
    atMinute: 105,
  });

  const et2 = simulateExtraTimeSecondHalfAndPenalties({
    et1Result: et1,
    homeClub: h.club,
    awayClub: a.club,
    homeRoster: h.eff,
    awayRoster: a.eff,
    userContext: homeCtx,
    opponentUserContext: awayCtx,
    aggHomeBeforeMatch: spec.aggHomeBefore,
    aggAwayBeforeMatch: spec.aggAwayBefore,
    extraTimeSubIds: allHome,
    opponentExtraTimeSubIds: allAway,
    rng: params.rng,
  });

  return {
    ...match,
    phase: 'extra_time_2',
    hostFormation: home.formation,
    guestFormation: away.formation,
    hostTactic: home.tactic,
    guestTactic: away.tactic,
    hostStarters: home.starters,
    hostBench: home.bench,
    guestStarters: away.starters,
    guestBench: away.bench,
    hostEtSubIds: allHome,
    guestEtSubIds: allAway,
    hostTouchlineDirectives: homeT.directives,
    guestTouchlineDirectives: awayT.directives,
    hostTouchlineTimeline: homeT.timeline,
    guestTouchlineTimeline: awayT.timeline,
    hostPlayerTactics: homeT.playerTactics,
    guestPlayerTactics: awayT.playerTactics,
    hostTeamStyle: homeT.teamStyle,
    guestTeamStyle: awayT.teamStyle,
    liveHalftime: {
      ...match.liveHalftime,
      phase: 'extra_time_2',
      homeTactic: et2.homeTactic,
      awayTactic: et2.awayTactic,
      homeFormation: et2.homeFormation,
      awayFormation: et2.awayFormation,
      fullMatchResult: et2,
      etBaseMetrics: { ...match.liveHalftime.etBaseMetrics, at105: livePeriodMetricsOf(et1) },
    },
    finalResult: et2,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * v12.77 one friend's mid-half touchline order in a synced league match: the rest of the current half
 * is played again from `atMinute` with both sides rebuilt exactly as that half started (conditions,
 * half-time changes, the other side's orders untouched). Null when it cannot be played now.
 */
export function playMpH2HLiveOrder(params: {
  spec: MpH2HSpec;
  match: MpMatchState;
  /** Both sides as they stand in the match (formation · tactic · XI · bench of the half in play) */
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  side: 'host' | 'guest';
  orderKey: string;
  atMinute: number;
  directives: LiveTouchlineDirectives;
  playerTactics?: PlayerTacticsConfig | null;
  rng: () => number;
}): MpMatchState | null {
  const { spec, match, home, away, conditions } = params;
  const competition = competitionOf(spec);
  const bigKnockout = isMpH2HBigKnockout(spec);
  const h = prepareSide(home, conditions);
  const a = prepareSide(away, conditions);
  const secondHalf = match.phase === 'second_half';
  const ctxFor = (
    which: 'host' | 'guest',
    extra: {
      touchlineDirectives: LiveTouchlineDirectives;
      touchlineTimeline: LiveTouchlineSegment[];
      playerTactics: PlayerTacticsConfig | null;
    },
  ): UserMatchContext => {
    const isHome = which === 'host';
    const side = isHome ? home : away;
    const prepared = isHome ? h : a;
    const subIds = isHome ? match.hostHalftimeSubIds : match.guestHalftimeSubIds;
    return buildCtx({
      clubId: side.human.clubId,
      formation: side.formation,
      tactic: side.tactic,
      starters: prepared.eff,
      bench: prepared.effBench,
      traitId: side.human.managerTraitId,
      competition,
      bigKnockout,
      staffCoachId: side.staffCoachId,
      ffpChemPenalty: side.ffpChemPenalty,
      adaptationMatches: side.adaptationMatches,
      tacticalHistory: side.tacticalHistory,
      ...(secondHalf
        ? {
            halftimeAdjusted: Boolean(
              isHome ? match.hostHalftimeAdjusted : match.guestHalftimeAdjusted,
            ),
            halftimeSubsMade: subIds.length,
            halftimeSubIds: subIds,
            firstHalfStarters: isHome ? match.hostFirstHalfStarters : match.guestFirstHalfStarters,
          }
        : {}),
      tactics: {
        directives: extra.touchlineDirectives,
        timeline: extra.touchlineTimeline,
        playerTactics: extra.playerTactics,
        teamStyle: (isHome ? match.hostTeamStyle : match.guestTeamStyle) ?? null,
      },
    });
  };
  return playMpLiveOrder({
    match,
    side: params.side,
    orderKey: params.orderKey,
    atMinute: params.atMinute,
    directives: params.directives,
    playerTactics: params.playerTactics,
    homeClub: h.club,
    awayClub: a.club,
    buildCtx: ctxFor,
    rng: params.rng,
  });
}

/** The clubs map both the broadcast and the report need for a friend-vs-friend match. */
export function buildMpH2HClubs(
  humans: MpLeagueHuman[],
  match: MpMatchState,
  byClub?: Record<
    string,
    {
      staffCoach?: { hiredCoachId?: StaffCoachId | null } | null;
      budget?: { chemPenalty?: number } | null;
      playerAdaptationMatches?: Record<string, number>;
    }
  >,
): Record<string, Club> {
  const map: Record<string, Club> = {};
  const home = humans.find((x) => x.clubId === match.hostTeamId);
  const away = humans.find((x) => x.clubId === match.guestTeamId);
  if (home) {
    const hClub = byClub?.[home.clubId];
    map[home.clubId] = buildClub(
      home.clubId,
      home.profile,
      match.hostFormation,
      match.hostTactic,
      match.hostStarters,
      match.hostManagerTraitId,
      {
        staffCoachId: hClub?.staffCoach?.hiredCoachId ?? null,
        ffpChemPenalty: hClub?.budget?.chemPenalty ?? 0,
        adaptationMatches: hClub?.playerAdaptationMatches,
      },
    );
  }
  if (away) {
    const aClub = byClub?.[away.clubId];
    map[away.clubId] = buildClub(
      away.clubId,
      away.profile,
      match.guestFormation,
      match.guestTactic,
      match.guestStarters,
      match.guestManagerTraitId,
      {
        staffCoachId: aClub?.staffCoach?.hiredCoachId ?? null,
        ffpChemPenalty: aClub?.budget?.chemPenalty ?? 0,
        adaptationMatches: aClub?.playerAdaptationMatches,
      },
    );
  }
  return map;
}

/**
 * Resolves a friend-vs-friend match immediately to a `finished` MpMatchState (with `finalResult`).
 * Works both from preview (no existingMatch) and from mid-match consensus skip.
 */
export function resolveMpH2HFullInstant(params: {
  spec: MpH2HSpec;
  seasonKey: string;
  home: MpH2HSideInput;
  away: MpH2HSideInput;
  conditions: PlayerConditionMap;
  existingMatch?: MpMatchState | null;
  rng?: () => number;
}): MpMatchState {
  const { spec, seasonKey, conditions, rng } = params;
  // (from the preview the whole match is played by the men who kick off, so the second half reads no change)
  const home = params.existingMatch ? params.home : withFitStarters(params.home, conditions);
  const away = params.existingMatch ? params.away : withFitStarters(params.away, conditions);
  let m: MpMatchState =
    params.existingMatch ??
    kickoffMpH2H({
      spec,
      seasonKey,
      home,
      away,
      conditions,
      rng,
    });
  const base = { spec, home, away, conditions, rng };
  if (m.phase === 'first_half' || m.phase === 'halftime') {
    m = secondHalfMpH2H({ ...base, match: m, allowAutoSubs: true });
  }
  if (
    (m.phase === 'second_half' || m.phase === 'extra_time_break') &&
    mpH2HNeedsExtraTime(spec, m)
  ) {
    m = extraTimeFirstHalfMpH2H({ ...base, match: m });
  }
  if (m.phase === 'extra_time' || m.phase === 'extra_time_ht') {
    m = extraTimeSecondHalfMpH2H({ ...base, match: m });
  }
  return {
    ...m,
    phase: 'finished',
    updatedAt: new Date().toISOString(),
  };
}

