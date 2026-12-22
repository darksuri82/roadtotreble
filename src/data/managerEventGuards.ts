import type { ManagerEventTemplate, ManagerEventTriggerType } from '../types/condition';
import type { ManagerMomentContext } from '../types/managerMoment';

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
const inTitleRace = (c: ManagerMomentContext) =>
  c.competition === 'league' && progress(c) >= 0.6 && c.userRank <= 4 && c.pointsBehindLeader <= 9;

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
  commercial_opportunity: (c) => c.lossStreak < 3 && c.userGoals - c.oppGoals > -3,
};

export const MANAGER_EVENT_ID_GUARDS: Record<string, EventGuard> = {
  // away trips
  pc_team_16_away_curse: (c) => c.next?.isHome === false,
  pc_team_24_away_bus_hostile: (c) => c.next?.isHome === false,
  lr_team_11_away_bus_rally: (c) => c.next?.isHome === false,
  lr_player_17_away_bus_ace_chat: (c) => c.next?.isHome === false,
  pc_team_06_heavy_loss_aftermath: (c) => !c.wasHome,
  pc_team_14_home_atmosphere: notBeaten,
  // "is a draw enough?" is a league question
  pc_team_09_title_race_six_pointer: (c) => c.next?.kind === 'league',
  // a clear underdog, on its own ground
  lr_team_10_underdog_trap_warning: (c) =>
    c.next?.isHome === false &&
    c.next.opponentRank !== null &&
    c.next.opponentRank > c.leagueSize * 0.7 &&
    c.userRank <= c.leagueSize / 2 &&
    c.round >= 6,
  // season stage
  pc_team_17_season_fatigue_mindset: (c) => progress(c) >= 0.45,
  lr_team_09_midseason_team_dinner: (c) => progress(c) >= 0.4,
  pc_team_22_winter_market_budget: (c) => progress(c) >= 0.32 && progress(c) <= 0.55,
  // title talk needs a place near the top
  pc_team_03_win_streak_hype: (c) => c.round >= 8 && c.userRank <= 4,
  pc_team_18_media_mindgames: (c) => c.round >= 8 && c.userRank <= 4 && notBeaten(c),
  // praise never follows a defeat
  pc_pos_04_mf_engine_praise: (c) => c.outcome === 'W',
  pc_plr_09_workrate_praise: notBeaten,
  pc_plr_10_media_comparison: notBeaten,
  lr_plr_14_hidden_gem_praise: notBeaten,
  // the blame ones only after dropped points
  pc_team_12_referee_controversy: (c) => c.outcome !== 'W',
  pc_team_13_tactic_predictable: (c) => c.outcome !== 'W',
  pc_team_15_style_criticism: (c) => c.outcome === 'W' && c.userGoals - c.oppGoals === 1,
  pc_team_19_tv_tactics_debate: (c) => c.outcome !== 'W',
  pc_group_09_fw_pressing_role: (c) => c.outcome !== 'W',
  lr_pos_02_fw_selfish_play: (c) => c.userGoals <= 1,
  lr_plr_10_clutch_mistake_console: (c) => c.outcome === 'L',
  // the biggest stage: a European tie, or the last two rounds of the cup
  lr_plr_12_ucl_revenge_fire: (c) => c.next?.kind === 'ucl_knockout' || c.next?.isLateRound === true,
};

export function isManagerEventAllowed(
  template: Pick<ManagerEventTemplate, 'id' | 'trigger'>,
  context: ManagerMomentContext,
): boolean {
  const byTrigger = MANAGER_EVENT_TRIGGER_GUARDS[template.trigger];
  if (byTrigger && !byTrigger(context)) return false;
  const byId = MANAGER_EVENT_ID_GUARDS[template.id];
  return byId ? byId(context) : true;
}
