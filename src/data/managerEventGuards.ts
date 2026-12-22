import type { ManagerEventTemplate, ManagerEventTriggerType } from '../types/condition';
import type { ManagerMomentContext } from '../types/managerMoment';
import type { Player } from '../types/player';

/**
 * v12.91 what must be true before an event may appear.
 * The trigger rule covers every template of that trigger; the id rule covers what one text takes for granted
 * (an away trip, a late stage of the season, a win). A template with neither can appear at any time.
 */
type EventGuard = (c: ManagerMomentContext) => boolean;

const progress = (c: ManagerMomentContext) => c.round / Math.max(1, c.totalRounds);
const isDomesticNext = (c: ManagerMomentContext) => c.next?.kind === 'league' || c.next?.kind === 'cup';
const isKnockoutNext = (c: ManagerMomentContext) => c.next?.kind === 'cup' || c.next?.kind === 'ucl_knockout';
const isStrongNext = (c: ManagerMomentContext) =>
  c.next !== null && c.next.opponentRank !== null && c.next.opponentRank <= 5;
const notBeaten = (c: ManagerMomentContext) => c.outcome !== 'L';

/** Points still to be won in the league. */
const pointsLeft = (c: ManagerMomentContext) => Math.max(0, c.totalRounds - c.round) * 3;

/** Won or out of reach: nobody asks whether the title can still be won. */
export function isTitleSettled(c: ManagerMomentContext): boolean {
  if (c.round >= c.totalRounds) return true;
  return (c.userRank === 1 ? (c.leadOverSecond ?? 0) : c.pointsBehindLeader) > pointsLeft(c);
}

export function isUclLineSettled(c: ManagerMomentContext): boolean {
  return Math.abs(c.pointsAboveUclLine) > pointsLeft(c);
}

export function isDropSettled(c: ManagerMomentContext): boolean {
  return Math.abs(c.pointsAboveDrop) > pointsLeft(c);
}

const inTitleRace = (c: ManagerMomentContext) =>
  c.competition === 'league' &&
  progress(c) >= 0.6 &&
  c.userRank <= 4 &&
  (c.userRank === 1 ? (c.leadOverSecond ?? 0) : c.pointsBehindLeader) <= 9 &&
  !isTitleSettled(c);

/** The club goes out if it loses the next match: a single match, or a second leg it does not lead. */
const isOutIfBeaten = (c: ManagerMomentContext) => {
  if (!isKnockoutNext(c) || !c.next) return false;
  if (c.next.leg === 'first') return false;
  return c.next.leg === 'second' ? (c.next.aggregateLead ?? 0) <= 0 : true;
};

export const MANAGER_EVENT_TRIGGER_GUARDS: Partial<Record<ManagerEventTriggerType, EventGuard>> = {
  cup_or_ucl: isKnockoutNext,
  title_race: (c) => inTitleRace(c) && isDomesticNext(c) && isStrongNext(c),
  big_match: isStrongNext,
  player_big_game_ace: isStrongNext,
  // after a win nobody asks about the goals let in or the chances missed
  conceded_many: (c) => c.oppGoals >= 3 && c.outcome !== 'W',
  xg_underperform: (c) => c.userXg >= 1.9 && c.userGoals <= 1 && c.outcome !== 'W',
  clean_sheet_streak: (c) => c.cleanSheetStreak >= 2 && notBeaten(c),
  player_mom_or_hattrick: notBeaten,
  player_poor_rating: (c) => c.outcome !== 'W' || c.userGoals - c.oppGoals <= 1,
  player_goal_drought: (c) => c.userGoals - c.oppGoals < 3,
  player_bench_unhappy: (c) => c.lossStreak < 3,
  lose_streak: (c) => c.lossStreak >= 2,
  heavy_loss: (c) => c.userGoals - c.oppGoals <= -3,
  big_win: (c) => c.userGoals - c.oppGoals >= 3,
  comeback_win: (c) => c.comeback,
  win_streak: (c) => c.winStreak >= 3,
  unbeaten_run: (c) => c.unbeatenStreak >= 5,
  transfer_rumor: (c) => c.lossStreak < 3,
  // a deal pays out in the offseason settlement, and the last season has none
  commercial_opportunity: (c) => !c.isLastSeason && c.lossStreak < 3 && c.userGoals - c.oppGoals > -3,
};

export const MANAGER_EVENT_ID_GUARDS: Record<string, EventGuard> = {
  // away trips
  pc_team_16_away_curse: (c) => c.next?.isHome === false && !c.next.isFinal,
  pc_team_24_away_bus_hostile: (c) => c.next?.isHome === false && !c.next.isFinal,
  lr_team_11_away_bus_rally: (c) => c.next?.isHome === false && !c.next.isFinal,
  lr_player_17_away_bus_ace_chat: (c) => c.next?.isHome === false && !c.next.isFinal,
  pc_team_06_heavy_loss_aftermath: (c) => !c.wasHome,
  pc_team_14_home_atmosphere: notBeaten,
  // the trip back from an away match
  lr_team_09_midseason_team_dinner: (c) => !c.wasHome && !c.wasNeutral && progress(c) >= 0.4,
  // "there is no next week", "we are out if we lose"
  pc_team_08_ucl_or_cup_pressure: isOutIfBeaten,
  lr_team_03_cup_ucl_knockout: isOutIfBeaten,
  // the biggest stage, and one that can end in penalties
  lr_plr_12_ucl_revenge_fire: (c) =>
    c.next?.leg !== 'first' && (c.next?.kind === 'ucl_knockout' || c.next?.isLateRound === true),
  // "is a draw enough?" is a league question
  pc_team_09_title_race_six_pointer: (c) => c.next?.kind === 'league',
  // a clear underdog, on its own ground
  lr_team_10_underdog_trap_warning: (c) =>
    c.next?.isHome === false &&
    c.next.opponentRank !== null &&
    c.next.opponentRank > c.leagueSize * 0.7 &&
    c.userRank <= c.leagueSize / 2 &&
    c.round >= 6,
  // "the next transfer window": in the last season the winter one is the last
  pc_team_05_transfer_rumor: (c) => !c.isLastSeason || progress(c) <= 0.45,
  // season stage
  pc_team_17_season_fatigue_mindset: (c) => progress(c) >= 0.45 && c.round < c.totalRounds,
  pc_team_22_winter_market_budget: (c) => progress(c) >= 0.32 && progress(c) <= 0.55,
  // title talk needs a place near the top and a title still to be won
  pc_team_03_win_streak_hype: (c) => c.round >= 8 && c.userRank <= 4 && c.round < c.totalRounds,
  pc_team_18_media_mindgames: (c) => c.round >= 8 && c.userRank <= 4 && notBeaten(c) && !isTitleSettled(c),
  // praise never follows a defeat
  pc_pos_04_mf_engine_praise: (c) => c.outcome === 'W',
  pc_plr_09_workrate_praise: notBeaten,
  pc_plr_10_media_comparison: notBeaten,
  lr_plr_14_hidden_gem_praise: notBeaten,
  // the blame ones only after dropped points
  pc_team_12_referee_controversy: (c) => c.outcome !== 'W' && c.competition !== 'ucl',
  pc_team_13_tactic_predictable: (c) => c.outcome !== 'W',
  // "is this football fun?" follows a narrow, low-scoring win
  pc_team_15_style_criticism: (c) => c.outcome === 'W' && c.userGoals - c.oppGoals === 1 && c.userGoals <= 2,
  pc_team_19_tv_tactics_debate: (c) => c.outcome !== 'W',
  pc_group_09_fw_pressing_role: (c) => c.outcome !== 'W',
  lr_pos_02_fw_selfish_play: (c) => c.userGoals <= 1,
  // one goal decided it, so one mistake can have decided it
  lr_plr_10_clutch_mistake_console: (c) =>
    c.outcome === 'L' && c.oppGoals - c.userGoals === 1 && !c.decidedOnPenalties,
};

/** Texts with a gadget or a habit younger than the oldest story season (2003-04). */
const MODERN_ONLY_EVENT_IDS: ReadonlySet<string> = new Set([
  'pc_team_02_rotation_overwork',
  'pc_team_23_xg_clinical_studio',
  'pc_plr_06_injury_return',
  'pc_plr_07_injury_cover_spotlight',
  'pc_plr_08_big_club_interest',
  'pc_plr_10_media_comparison',
  'pc_player_11_star_contract_noise',
]);

type GuardedTemplate = Pick<ManagerEventTemplate, 'id' | 'trigger'> &
  Partial<Pick<ManagerEventTemplate, 'title' | 'speakerLabel' | 'prompt' | 'choices'>>;

const OPPONENT_NAME = '{opponentName}';

/** Some text of the event (the question or one of the answers) names the next opponent. */
export function mentionsNextOpponent(template: GuardedTemplate): boolean {
  return (
    [template.title, template.speakerLabel, template.prompt].some((t) => t?.includes(OPPONENT_NAME)) ||
    (template.choices ?? []).some((c) =>
      [c.label, c.quote, c.successEffect.reactionText, c.failEffect?.reactionText].some((t) => t?.includes(OPPONENT_NAME)),
    )
  );
}

export function isManagerEventAllowed(template: GuardedTemplate, context: ManagerMomentContext): boolean {
  if (context.isStoryMode && MODERN_ONLY_EVENT_IDS.has(template.id)) return false;
  if (context.next === null && mentionsNextOpponent(template)) return false;
  const byTrigger = MANAGER_EVENT_TRIGGER_GUARDS[template.trigger];
  if (byTrigger && !byTrigger(context)) return false;
  const byId = MANAGER_EVENT_ID_GUARDS[template.id];
  return byId ? byId(context) : true;
}

type VariantRule = (c: ManagerMomentContext, target?: Pick<Player, 'position'>) => string | undefined;

/** Which wording fits: the same question to a leader and to a club in fourth place is not the same sentence. */
const MANAGER_EVENT_VARIANT_RULES: Record<string, VariantRule> = {
  // long odds are for the chasers, short odds for the leader
  pc_team_18_media_mindgames: (c) => (c.userRank === 1 ? 'leader' : undefined),
  // the next manager's name is only in the papers after four defeats, or when the table says so too
  pc_team_04_lose_streak_crisis: (c) => {
    if (c.lossStreak >= 4 || c.userRank > c.leagueSize * 0.7) return undefined;
    return c.competition !== 'ucl' && c.round < c.totalRounds && c.userRank <= Math.max(4, Math.round(c.leagueSize * 0.3))
      ? 'top'
      : 'mid';
  },
  // a final has no next round to pack for
  lr_team_03_cup_ucl_knockout: (c) => (c.next?.isFinal ? 'final' : undefined),
  // a striker does not blame himself for a ball that got past him
  lr_plr_10_clutch_mistake_console: (_c, target) => (target?.position === 'FW' ? 'striker' : undefined),
};

export function resolveManagerEventVariantId(
  template: Pick<ManagerEventTemplate, 'id'>,
  context: ManagerMomentContext,
  target?: Pick<Player, 'position'>,
): string | undefined {
  return MANAGER_EVENT_VARIANT_RULES[template.id]?.(context, target);
}
