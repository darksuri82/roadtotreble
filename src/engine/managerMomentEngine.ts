import { ALL_MANAGER_EVENTS, fitsManagerEventTarget } from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import {
  isDropSettled,
  isManagerEventAllowed,
  isTitleSettled,
  isUclLineSettled,
  resolveManagerEventVariantId,
} from '../data/managerEventGuards';
import type { ManagerEventTemplate, ManagerEventTriggerType, PlayerConditionMap } from '../types/condition';
import type { MatchResult } from '../types/league';
import type {
  EligibleManagerEvent,
  ManagerMomentContext,
  ManagerMomentKind,
  NextFixtureContext,
} from '../types/managerMoment';
import type { Player } from '../types/player';
import { pickSeededIndex } from '../utils/uiRandom';
import {
  getPlayerCondition,
  getPositionGroup,
  isPlayerActivelyInjured,
  isPlayerRecoveringRust,
  isPlayerUnavailable,
} from './conditionEngine';
import { getGiantKillingRankGap } from './cupTitleRaceNews';
import { getAllMatchEvents } from './matchEventList';

/**
 * v12.91 which matches stop the season with a face-to-face scene, and which ones only leave a text on the phone.
 * No random draws here: the same match always gives the same answer, so a reload cannot reroll it.
 */
export const MOMENT_POPUP_MIN_GAP = 3;
export const MOMENT_POPUP_SEASON_CAP = 10;
export const INBOX_QUESTION_GAP = 4;

/** Events that fit a tense run-in without naming a title or a big opponent: tired legs, dry spells, small doubts. */
const RUN_IN_EVENT_IDS: readonly string[] = [
  'pc_team_17_season_fatigue_mindset',
  'lr_plr_11_captain_leadership',
  'lr_team_09_midseason_team_dinner',
  'pc_team_13_tactic_predictable',
  'pc_team_12_referee_controversy',
  'pc_team_19_tv_tactics_debate',
  'pc_team_23_xg_clinical_studio',
  'pc_team_26_medical_workload_q',
  'lr_team_14_medical_recovery_talk',
  'lr_plr_08_fatigue_overwork_care',
  'lr_plr_03_goal_drought_talk',
  'lr_pos_11_df_high_line_courage',
];

/**
 * Said face to face or not at all: at the bus door, in the tunnel, over a picture that is on the screen right now.
 * They open as a scene and never arrive as a text.
 */
export const FACE_TO_FACE_EVENT_IDS: ReadonlySet<string> = new Set([
  'pc_team_10_unbeaten_pressure',
  'pc_team_14_home_atmosphere',
  'pc_team_19_tv_tactics_debate',
  'pc_team_20_rainy_away_mudfight',
  'pc_team_21_boardroom_ambition',
  'pc_team_23_xg_clinical_studio',
  'pc_team_24_away_bus_hostile',
  'pc_player_13_rainy_hero_comeback',
  'pc_group_11_df_high_line_risk',
  'lr_team_02_big_match_hype',
  'lr_team_03_cup_ucl_knockout',
  'lr_team_05_heavy_loss_recovery',
  'lr_team_08_comeback_celebration',
  'lr_team_11_away_bus_rally',
  'lr_team_12_video_room_conceded',
  'lr_team_16_boardroom_target_speech',
  'lr_team_18_heavy_loss_video_reset',
  'lr_pos_08_mf_cup_battle',
  'lr_plr_03_goal_drought_talk',
  'lr_plr_06_ace_big_match_talk',
  'lr_plr_12_ucl_revenge_fire',
  'lr_player_17_away_bus_ace_chat',
]);

/** Said after any good win: they take turns with the few scenes a rout or a comeback has of its own. */
const AFTER_WIN_SPARE_IDS: readonly string[] = [
  'pc_team_14_home_atmosphere',
  'pc_plr_09_workrate_praise',
  'pc_pos_04_mf_engine_praise',
  'pc_team_25_defensive_wall_praise',
  'lr_pos_09_df_clean_sheet_reward',
];

interface MomentRule {
  triggers: readonly ManagerEventTriggerType[];
  ids?: readonly string[];
  /** also true after such a match; asked only instead of a scene the player has met before */
  spareIds?: readonly string[];
}

/** Heaviest first: the first moment that still has a fresh event wins. */
const MOMENT_RULES: Record<ManagerMomentKind, MomentRule> = {
  losing_streak: { triggers: ['lose_streak'], ids: ['lr_plr_03_goal_drought_talk', 'pc_team_23_xg_clinical_studio'] },
  heavy_loss: { triggers: ['heavy_loss', 'conceded_many'] },
  title_decider: { triggers: ['title_race', 'player_big_game_ace', 'big_match'], ids: RUN_IN_EVENT_IDS },
  relegation_decider: { triggers: ['big_match'], ids: RUN_IN_EVENT_IDS },
  ucl_decider: { triggers: ['big_match', 'player_big_game_ace'], ids: RUN_IN_EVENT_IDS },
  knockout_eve: { triggers: ['cup_or_ucl', 'big_match'] },
  giant_killing: {
    triggers: ['comeback_win', 'player_mom_or_hattrick', 'big_win'],
    ids: ['pc_plr_09_workrate_praise', 'pc_team_14_home_atmosphere', 'pc_pos_04_mf_engine_praise'],
  },
  comeback: { triggers: ['comeback_win'], spareIds: AFTER_WIN_SPARE_IDS },
  big_win: { triggers: ['big_win', 'player_mom_or_hattrick'], spareIds: AFTER_WIN_SPARE_IDS },
  unbeaten_milestone: { triggers: ['unbeaten_run', 'win_streak'] },
  star_benched: { triggers: ['player_bench_unhappy'] },
};

const MOMENT_ORDER: readonly ManagerMomentKind[] = [
  'losing_streak',
  'title_decider',
  'relegation_decider',
  'ucl_decider',
  'heavy_loss',
  'knockout_eve',
  'giant_killing',
  'comeback',
  'big_win',
  'unbeaten_milestone',
  'star_benched',
];

/** The match ahead in a few words, for the line under a pre-match scene: "UCL 16강 2차전 첼시전 · 원정". */
export function formatNextMatchLabel(next: NextFixtureContext | null): string | undefined {
  if (!next) return undefined;
  const name = [next.label, `${next.opponentName}전`].filter(Boolean).join(' ');
  // finals are played on neutral ground
  return next.isFinal ? name : `${name} · ${next.isHome ? '홈' : '원정'}`;
}

/** Minimum standings gap that makes a league win an upset: same yardstick as the cup news. */
export function isGiantKilling(c: ManagerMomentContext): boolean {
  return (
    c.outcome === 'W' &&
    c.opponentRankGap !== null &&
    c.opponentRankGap >= getGiantKillingRankGap(c.leagueSize)
  );
}

export function detectManagerMoments(
  c: ManagerMomentContext,
  options: { benchedStar?: boolean } = {},
): ManagerMomentKind[] {
  const found = new Set<ManagerMomentKind>();
  const diff = c.userGoals - c.oppGoals;
  const roundsLeft = c.totalRounds - c.round;
  const leagueNext = c.next?.kind === 'league';

  if (c.lossStreak === 3 || (c.lossStreak >= 5 && c.lossStreak % 2 === 1)) found.add('losing_streak');
  if (diff <= -4 || (diff === -3 && c.wasHome)) found.add('heavy_loss');
  if (c.next?.kind === 'ucl_knockout' || (c.next?.kind === 'cup' && c.next.isLateRound)) found.add('knockout_eve');
  if (leagueNext && roundsLeft >= 1 && roundsLeft <= 8) {
    const reach = roundsLeft <= 4 ? 4 : 6;
    const titleGap = c.userRank === 1 ? (c.leadOverSecond ?? 0) : c.pointsBehindLeader;
    if (c.userRank <= 3 && titleGap <= reach && !isTitleSettled(c)) found.add('title_decider');
    else if (c.pointsAboveDrop <= reach && !isDropSettled(c)) found.add('relegation_decider');
    else if (Math.abs(c.pointsAboveUclLine) <= reach && !isUclLineSettled(c)) found.add('ucl_decider');
  }
  if (isGiantKilling(c)) found.add('giant_killing');
  if (c.comeback) found.add('comeback');
  if (diff >= 4) found.add('big_win');
  if (c.unbeatenStreak === 10 || c.unbeatenStreak === 16 || c.unbeatenStreak === 24) found.add('unbeaten_milestone');
  if (options.benchedStar) found.add('star_benched');
  return MOMENT_ORDER.filter((k) => found.has(k));
}

export function routeManagerEvent(params: {
  moments: readonly ManagerMomentKind[];
  matchesSincePopup: number;
  popupsThisSeason: number;
  matchesSinceQuestion: number;
  isFinalRound: boolean;
  phoneAvailable: boolean;
}): 'popup' | 'inbox' | 'none' {
  // the last round leads straight into the season review: a question there would never be seen in time
  if (params.isFinalRound) return 'none';
  if (
    params.moments.length > 0 &&
    params.matchesSincePopup >= MOMENT_POPUP_MIN_GAP &&
    params.popupsThisSeason < MOMENT_POPUP_SEASON_CAP
  ) {
    return 'popup';
  }
  if (params.phoneAvailable && params.matchesSinceQuestion >= INBOX_QUESTION_GAP) return 'inbox';
  return 'none';
}

export interface ManagerEventSquadView {
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  conditions: PlayerConditionMap;
  /** ratings of the match just played */
  ratings: Record<string, number>;
  momPlayerId: string | null;
  lastMatch: MatchResult | null;
  userClubId: string;
}

function squadOf(view: ManagerEventSquadView): Player[] {
  return [...view.starters, ...view.bench].filter((p): p is Player => p !== null);
}

/** The eleventh best rating in the squad: below it, a place on the bench is no scandal. */
function starterCaliberOvr(squad: readonly Player[]): number {
  const ovrs = squad.map((p) => p.ovr).sort((a, b) => b - a);
  return ovrs[Math.min(10, ovrs.length - 1)] ?? 78;
}

export function findBenchedStar(view: ManagerEventSquadView, minMatches: number): Player | undefined {
  const line = starterCaliberOvr(squadOf(view));
  return view.bench
    .filter((p): p is Player => {
      if (!p || p.ovr < line) return false;
      const cond = getPlayerCondition(view.conditions, p.id);
      return cond.consecutiveBenchMatches >= minMatches && !isPlayerUnavailable(cond);
    })
    .sort((a, b) => b.ovr - a.ovr)[0];
}

function findInjuryCover(view: ManagerEventSquadView): Player | undefined {
  const injured = view.starters.find((p) => p && isPlayerActivelyInjured(getPlayerCondition(view.conditions, p.id)));
  if (!injured) return undefined;
  const group = getPositionGroup(injured.position);
  return view.bench
    .filter(
      (p): p is Player =>
        p !== null &&
        getPositionGroup(p.position) === group &&
        !isPlayerUnavailable(getPlayerCondition(view.conditions, p.id)),
    )
    .sort((a, b) => b.ovr - a.ovr)[0];
}

function lowestRatedStarters(view: ManagerEventSquadView, below: number): Player[] {
  return view.starters
    .filter((p): p is Player => p !== null && typeof view.ratings[p.id] === 'number' && view.ratings[p.id] <= below)
    .sort((a, b) => view.ratings[a.id] - view.ratings[b.id]);
}

/** Scorer of the goal that decided a win: the one that put the club ahead for good. */
export function findDecisiveScorerId(match: MatchResult | null, userClubId: string): string | null {
  if (!match) return null;
  const isHome = match.homeTeamId === userClubId;
  const against = isHome ? match.awayGoals : match.homeGoals;
  let own = 0;
  for (const ev of getAllMatchEvents(match)) {
    if (ev.type !== 'goal' || ev.teamId !== userClubId) continue;
    own += 1;
    if (own === against + 1) return ev.scorerId ?? null;
  }
  return null;
}

/** Who a player-scoped event is about. `undefined` means nobody fits, so the event stays away. */
function findEventTarget(
  template: ManagerEventTemplate,
  view: ManagerEventSquadView,
  seed: string,
): Player | undefined {
  // a text written for a role on the pitch never reaches a player of another one
  const inRole = (p: Player) => !template.targetPositions || template.targetPositions.includes(p.position);
  const squad = squadOf(view).filter(inRole);
  const available = squad.filter((p) => !isPlayerUnavailable(getPlayerCondition(view.conditions, p.id)));
  const starters = view.starters.filter((p): p is Player => p !== null && inRole(p));
  const pickFrom = (list: readonly Player[]) =>
    list.length > 0 ? list[pickSeededIndex(list.length, `${seed}|${template.id}|who`)] : undefined;
  const byOvr = [...available].sort((a, b) => b.ovr - a.ovr);

  if (template.id === 'lr_plr_10_clutch_mistake_console') {
    // the last man in front of the goal first: a lost ball there is the goal that decided it
    const worst = lowestRatedStarters(view, 6.2);
    return worst.find((p) => p.position === 'DF' || p.position === 'GK') ?? worst[0];
  }
  if (template.id === 'pc_player_13_rainy_hero_comeback') {
    const id = findDecisiveScorerId(view.lastMatch, view.userClubId);
    return squad.find((p) => p.id === id);
  }
  if (template.id === 'lr_plr_11_captain_leadership') {
    return findSquadCaptain(view.starters) ?? undefined;
  }
  if (template.id === 'lr_plr_14_hidden_gem_praise') {
    return pickFrom(view.bench.filter((p): p is Player => p !== null && (p.age ?? 99) <= 24 && inRole(p)));
  }
  if (template.id === 'pc_plr_09_workrate_praise') {
    // the ones who really cover the ground: the best engines among those who played well
    return pickFrom(
      starters
        .filter((p) => p.id !== view.momPlayerId && (view.ratings[p.id] ?? 0) >= 6.8)
        .sort((a, b) => b.stamina - a.stamina)
        .slice(0, 3),
    );
  }
  switch (template.trigger) {
    case 'player_poor_rating':
      return lowestRatedStarters(view, 5.9).find(inRole);
    case 'player_mom_or_hattrick':
      return squad.find((p) => p.id === view.momPlayerId);
    case 'player_injury_cover':
      return findInjuryCover(view);
    case 'player_returning_injury':
      return squad.find((p) => isPlayerRecoveringRust(getPlayerCondition(view.conditions, p.id)));
    case 'player_bench_unhappy': {
      const star = findBenchedStar(view, 3);
      return star && inRole(star) ? star : undefined;
    }
    case 'player_goal_drought':
      return starters
        .filter((p) => p.position === 'FW' && getPlayerCondition(view.conditions, p.id).recentGoalDrought >= 3)
        .sort(
          (a, b) =>
            getPlayerCondition(view.conditions, b.id).recentGoalDrought -
            getPlayerCondition(view.conditions, a.id).recentGoalDrought,
        )[0];
    case 'fatigue_overload':
      return starters
        .filter((p) => getPlayerCondition(view.conditions, p.id).consecutiveMatchesPlayed >= 4)
        .sort(
          (a, b) =>
            getPlayerCondition(view.conditions, b.id).consecutiveMatchesPlayed -
            getPlayerCondition(view.conditions, a.id).consecutiveMatchesPlayed,
        )[0];
    case 'player_big_game_ace':
    case 'cup_or_ucl':
      return byOvr.find((p) => starters.some((s) => s.id === p.id));
    default:
      // rumours and media comparisons are about the best few players, training talk about anyone who plays
      return template.trigger === 'transfer_rumor' || template.category === 'press_conference'
        ? pickFrom(byOvr.slice(0, 4))
        : pickFrom(available.filter((p) => p.id !== view.momPlayerId));
  }
}

/** The senior voice of the dressing room: the best starter of 28 or older. */
export function findSquadCaptain(starters: readonly (Player | null)[]): Player | null {
  return (
    starters
      .filter((p): p is Player => p !== null && (p.age ?? 0) >= 28)
      .sort((a, b) => b.ovr - a.ovr || (b.age ?? 0) - (a.age ?? 0))[0] ?? null
  );
}

function hasTiredCore(view: ManagerEventSquadView): boolean {
  return (
    view.starters.filter((p) => p && getPlayerCondition(view.conditions, p.id).consecutiveMatchesPlayed >= 4).length >= 3
  );
}

function streakFor(trigger: ManagerEventTriggerType, c: ManagerMomentContext): number {
  switch (trigger) {
    case 'lose_streak':
      return c.lossStreak;
    case 'win_streak':
      return c.winStreak;
    case 'clean_sheet_streak':
      return c.cleanSheetStreak;
    case 'unbeaten_run':
      return c.unbeatenStreak;
    default:
      return Math.max(2, c.winStreak, c.lossStreak, c.cleanSheetStreak, c.unbeatenStreak);
  }
}

/** Every event whose text is true right now, with the player it is about. */
export function collectEligibleManagerEvents(params: {
  context: ManagerMomentContext;
  view: ManagerEventSquadView;
  usedEventIds: readonly string[];
  templates?: readonly ManagerEventTemplate[];
  seed: string;
}): (EligibleManagerEvent & { template: ManagerEventTemplate })[] {
  const { context, view, usedEventIds, templates = ALL_MANAGER_EVENTS, seed } = params;
  const used = new Set(usedEventIds);
  const out: (EligibleManagerEvent & { template: ManagerEventTemplate })[] = [];
  for (const template of templates) {
    if (used.has(template.id) || !isManagerEventAllowed(template, context)) continue;
    if (template.trigger === 'fatigue_overload' && !hasTiredCore(view)) continue;
    let target: Player | undefined;
    if (template.targetScope === 'player') {
      target = findEventTarget(template, view, seed);
      if (!target) continue;
      if (!fitsManagerEventTarget(template, target)) continue;
    }
    const variantId = resolveManagerEventVariantId(template, context, target);
    out.push({
      templateId: template.id,
      template,
      ...(variantId ? { variantId } : {}),
      target,
      streak: streakFor(template.trigger, context),
    });
  }
  return out;
}

const TRIGGER_BY_ID = new Map<string, ManagerEventTriggerType>(ALL_MANAGER_EVENTS.map((e) => [e.id, e.trigger]));

/** Subjects of the last few conversations: the same talk twice in a month reads like a stuck record. */
function recentTopics(usedEventIds: readonly string[], count: number): ReadonlySet<ManagerEventTriggerType> {
  return new Set(
    usedEventIds
      .slice(-count)
      .map((id) => TRIGGER_BY_ID.get(id))
      .filter((t): t is ManagerEventTriggerType => t !== undefined && t !== 'any'),
  );
}

/** The run-in and a losing streak are worth a second talk; a benched star or another easy win is not. */
const REPEATABLE_MOMENTS: ReadonlySet<ManagerMomentKind> = new Set([
  'losing_streak',
  'title_decider',
  'relegation_decider',
  'ucl_decider',
  'knockout_eve',
]);

/** Events the player has not met before come first; when all of them are old, the old ones are fine. */
function preferUnseen<T extends EligibleManagerEvent>(list: T[], seenBeforeIds: readonly string[] | undefined): T[] {
  if (!seenBeforeIds || seenBeforeIds.length === 0) return list;
  const seen = new Set(seenBeforeIds);
  const fresh = list.filter((e) => !seen.has(e.templateId));
  return fresh.length > 0 ? fresh : list;
}

/** The face-to-face scene for the heaviest moment that still has a fresh event. */
export function pickMomentEvent(params: {
  moments: readonly ManagerMomentKind[];
  context: ManagerMomentContext;
  view: ManagerEventSquadView;
  usedEventIds: readonly string[];
  /** events of earlier seasons, or of other story scenarios */
  seenBeforeIds?: readonly string[];
  seed: string;
}): (EligibleManagerEvent & { template: ManagerEventTemplate; moment: ManagerMomentKind }) | null {
  const eligible = collectEligibleManagerEvents(params);
  const recent = recentTopics(params.usedEventIds, 4);
  for (const moment of params.moments) {
    const rule = MOMENT_RULES[moment];
    const repeatable = REPEATABLE_MOMENTS.has(moment);
    const byTrigger = eligible.filter(
      (e) => rule.triggers.includes(e.template.trigger) && (repeatable || !recent.has(e.template.trigger)),
    );
    const byId = eligible.filter((e) => rule.ids?.includes(e.templateId));
    const seen = new Set(params.seenBeforeIds ?? []);
    const unseen = (list: typeof eligible) => list.filter((e) => !seen.has(e.templateId));
    // a spare never adds a scene of its own: something of this moment must still be open
    const spare = byTrigger.length > 0 ? eligible.filter((e) => rule.spareIds?.includes(e.templateId)) : [];
    const pool = [unseen(byTrigger), unseen(byId), unseen(spare), byTrigger, byId].find((list) => list.length > 0);
    if (pool) return { ...pool[pickSeededIndex(pool.length, `${params.seed}|${moment}`)], moment };
  }
  return null;
}

export const COMMERCIAL_TEXT_MIN_GAP = 7;

/**
 * A question for the phone. Triggers take turns before templates do, so the few texts about ratings and
 * benches no longer crowd out the other ninety.
 */
export function pickInboxEvent(params: {
  context: ManagerMomentContext;
  view: ManagerEventSquadView;
  usedEventIds: readonly string[];
  /** events of earlier seasons */
  seenBeforeIds?: readonly string[];
  seed: string;
  commercial?: {
    sentThisSeason: number;
    maxPerSeason: number;
    matchesSinceLast: number;
    excludedIds: readonly string[];
    dynastyUsedIds: readonly string[];
    matchesPlayed: number;
  };
}): (EligibleManagerEvent & { template: ManagerEventTemplate }) | null {
  const { commercial, context, seed, usedEventIds } = params;
  if (
    commercial &&
    commercial.matchesPlayed >= 3 &&
    commercial.sentThisSeason < commercial.maxPerSeason &&
    commercial.matchesSinceLast >= COMMERCIAL_TEXT_MIN_GAP &&
    pickSeededIndex(5, `${seed}|deal`) < 2
  ) {
    const offered = COMMERCIAL_MANAGER_EVENTS.filter(
      (e) =>
        !commercial.excludedIds.includes(e.id) && !usedEventIds.includes(e.id) && isManagerEventAllowed(e, context),
    );
    const fresh = offered.filter((e) => !commercial.dynastyUsedIds.includes(e.id));
    const pool = fresh.length > 0 ? fresh : offered;
    if (pool.length > 0) {
      const template = pool[pickSeededIndex(pool.length, `${seed}|deal-which`)];
      return { templateId: template.id, template, streak: 2 };
    }
  }
  const all = collectEligibleManagerEvents(params).filter((e) => !FACE_TO_FACE_EVENT_IDS.has(e.templateId));
  const recent = recentTopics(usedEventIds, 5);
  const newTopics = all.filter((e) => !recent.has(e.template.trigger));
  const eligible = preferUnseen(newTopics.length > 0 ? newTopics : all, params.seenBeforeIds);
  if (eligible.length === 0) return null;
  // something that just happened comes before small talk
  const specific = eligible.filter((e) => e.template.trigger !== 'any' && e.template.trigger !== 'transfer_rumor');
  const useSpecific = specific.length > 0 && pickSeededIndex(3, `${seed}|topic`) < 2;
  const pool = useSpecific ? specific : eligible;
  const triggers = [...new Set(pool.map((e) => e.template.trigger))];
  const trigger = triggers[pickSeededIndex(triggers.length, `${seed}|trigger`)];
  const matching = pool.filter((e) => e.template.trigger === trigger);
  return matching[pickSeededIndex(matching.length, `${seed}|which`)];
}
